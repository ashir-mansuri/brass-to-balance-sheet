// Customers, suppliers and rivals behave like real business partners.
//  · Messages: price rises, competitor offers, payment requests,
//    deductions, delay warnings and order changes arrive in the
//    Messages inbox with 2–3 replies. No reply by the deadline = the
//    default outcome (silence is an answer too).
//  · Supplier relationship (0–100): paying on time builds it; late
//    payment, credit holds and hard refusals erode it. It changes
//    on-time reliability and how negotiations go.
//  · Rivals: a competitor's price cut lowers the market reference
//    price for a while; loyal customers switch less.
//  · Customer payment habits: payment runs, late payers after late
//    deliveries, deductions and requests for more time.
// Outcomes use the game's seeded random generator; the odds are never
// shown – only the direction of the trade-off.
import {
  CLAIM_COOLDOWN,
  CLAIM_RATE,
  CLAIM_RATE_LATE,
  EXPEDITE_DOM_FIXED,
  EXPEDITE_DOM_PER_UNIT,
  EXPEDITE_IMPORT_FIXED,
  EXTENSION_COOLDOWN,
  EXTENSION_MIN_INR,
  EXTENSION_RATE,
  FX_MARGIN,
  GST_RATE,
  HUBS,
  MATERIALS,
  OVERDUE_RATE,
  PRODUCTS,
  REGION_IDS,
  REGIONS,
  VENDOR_IDS,
  VENDOR_REL_OPEN,
  VENDORS,
  PRODUCT_IDS,
} from '../data/masterData';
import { dayOfDate } from '../data/calendar';
import { CONTACTS } from '../data/story';
import { inr, inrShort, money, num } from '../lib/format';
import { clamp, creditLimit, dateLabel, expectedDemand, fxOf, longDate, msmeRate, nextBankDay, paymentRunDay, relLabel, termOf, vendorPrice } from './calc';
import { JE, post, r2 } from './ledger';
import { addNews, bookQty, closeOrder, logDecision } from './ops';
import type { Rng } from './rng';
import { mrp } from './selectors';
import { payFC, receiveFC } from './treasury';
import type {
  EventOp,
  InboxMessage,
  MaterialId,
  MessageKind,
  ModuleId,
  NewsCategory,
  OpenItem,
  ProductId,
  RegionId,
  ScenarioEvent,
  Severity,
  SimState,
} from './types';
import { recordOf } from '../lib/ids';

// Set-up
export function initialPartners(): SimState['partners'] {
  return {
    vendors: Object.fromEntries(VENDOR_IDS.map((id) => [id, { rel: VENDOR_REL_OPEN[id] ?? 60, priceSteps: [], slowUntil: -1, graceUntil: -1 }])),
    customers: recordOf(REGION_IDS, () => ({ extraDays: 0, extraUntil: -1, lastClaim: -99, lastExtension: -99 })),
    rivals: [],
  };
}

// Small helpers
const INBOX_CAP = 150;

/** "6 %", "3.75 %" */
const fp = (x: number) => `${Number((Math.abs(x) * 100).toFixed(2))} %`;
const shortName = (name: string) => name.replace(/ (B\.V\.|LLC|GmbH|Ltd\.?|Pvt\.? Ltd\.?|Trading|Components|Castings|Works|Electronics)$/g, '');
const pick = <T>(rng: Rng, list: T[]): T => list[Math.floor(rng.next() * list.length) % list.length];

/** "CNC brass cores", "seal kits" … for running text */
const MAT_PLURAL: Record<MaterialId, string> = { BRASS: 'CNC brass cores', SEAL: 'seal kits', MCU: 'microcontroller modules', ENCL: 'aluminium enclosures' };
const sign = (key: string) => `– ${CONTACTS[key].person}, ${CONTACTS[key].title}`;

function repAdd(s: SimState, region: RegionId, x: number) {
  s.reputation[region] = Math.max(20, Math.min(100, Math.round((s.reputation[region] + x) * 10) / 10));
}

function relAdd(s: SimState, vendorId: string, x: number) {
  const v = s.partners.vendors[vendorId];

  if (v) v.rel = Math.max(5, Math.min(98, Math.round((v.rel + x) * 10) / 10));
}

const fromCustomer = (region: RegionId) => ({ person: CONTACTS[region].person, org: REGIONS[region].customer, party: 'customer' as const, partnerId: region });
const fromVendor = (vendorId: string) => ({ person: CONTACTS[vendorId].person, org: VENDORS[vendorId].name, party: 'supplier' as const, partnerId: vendorId });

type NewMessage = Omit<InboxMessage, 'id' | 'day' | 'status'>;

function addMessage(s: SimState, m: NewMessage, news: { category: NewsCategory; severity: Severity } | null): InboxMessage {
  const msg: InboxMessage = { ...m, id: `MSG-${String(++s.counters.msg).padStart(3, '0')}`, day: s.day, status: m.choices.length ? 'open' : 'info' };
  s.inbox.push(msg);

  if (s.inbox.length > INBOX_CAP) {
    const drop = s.inbox.find((x) => x.status !== 'open');

    if (drop) s.inbox = s.inbox.filter((x) => x !== drop);
  }

  if (news)
    addNews(s, `Message from ${m.from.org}: ${m.subject}`, news.category, news.severity, m.choices.length && m.deadline ? `Reply in Messages (top bar) by ${dateLabel(m.deadline)}.` : undefined);

  if (m.choices.length) s.pauseToken++;

  return msg;
}

// AR helpers: receipts in part or in full, credit notes
/** Post a customer receipt of `fc` (invoice currency) against an open receivable. */
export function receiveAR(s: SimState, it: OpenItem, fc: number) {
  const part = Math.min(fc, it.fcOpen);

  if (part <= 0) return;
  const full = part >= it.fcOpen - 0.005;
  const booked = full ? it.bookedINR : r2((it.bookedINR * part) / it.fcOpen);
  const je = new JE(`Customer receipt – ${it.partner} (${it.ref})${full ? '' : ' – part payment'}`, it.ref);
  let valueAtSpot: number;

  if (it.currency === 'INR') {
    valueAtSpot = r2(part);
    je.dr('CASH', valueAtSpot, 'customers');
  } else valueAtSpot = receiveFC(s, je, it.currency, part, 'customers');
  const diff = r2(valueAtSpot - booked);
  je.cr('AR', booked);

  if (diff) je.cr('FX_REAL', diff);
  const term = it.termId ? termOf(customerOf(it), it.termId) : null;

  if (term && term.bankChargePct > 0) {
    const ch = r2(valueAtSpot * term.bankChargePct);
    je.dr('BANK_CHG', ch).cr('CASH', ch, 'finance');
  }

  const id = post(s, je);
  s.stats.fxRealised += diff;

  if (full) {
    it.clearingJe = id;
    it.status = 'cleared';
    it.clearedDay = s.day;
    it.fcOpen = 0;
  } else {
    it.fcOpen = r2(it.fcOpen - part);
    it.bookedINR = r2(it.bookedINR - booked);
  }
}

/** Financial credit note (no GST adjustment): reduces the receivable, booked as a customer claim. Returns ₹. */
export function creditNoteAR(s: SimState, it: OpenItem, fc: number, memo: string): number {
  const part = Math.min(fc, it.fcOpen);

  if (part <= 0) return 0;
  const full = part >= it.fcOpen - 0.005;
  const booked = full ? it.bookedINR : r2((it.bookedINR * part) / it.fcOpen);
  const id = post(s, new JE(memo, it.ref).dr('SALES_CLAIMS', booked).cr('AR', booked));

  if (full) {
    it.clearingJe = id;
    it.status = 'cleared';
    it.clearedDay = s.day;
    it.fcOpen = 0;
    it.bookedINR = 0;
  } else {
    it.fcOpen = r2(it.fcOpen - part);
    it.bookedINR = r2(it.bookedINR - booked);
  }

  return booked;
}

// AP: one vendor payment (F110 run or "pay now")
/**
 * Pay one open vendor item. Early payments take the cash discount but only if they leave
 * 15 % of the usable limit free; due payments need room in the usable limit.
 */
export function payVendorItem(s: SimState, it: OpenItem, limit: number): 'paid' | 'deferred' | 'skipped' {
  const early = it.dueDay > s.day;
  const discount = it.discountPct && (it.discountUntil ?? -1) >= s.day ? r2((it.fcOpen / (1 + GST_RATE)) * it.discountPct) : 0;

  if (early) {
    const bank = r2(it.fcOpen - discount);

    if (s.balances.CASH - bank < -limit * 0.85) return 'skipped';
    const je = new JE(`F110 payment run – ${it.partner} ${it.ref}, ${((it.discountPct ?? 0) * 100).toFixed(1)} % cash discount taken`, it.docNo ?? it.ref);
    je.dr('AP', it.bookedINR).cr('CASH', bank, 'suppliers').cr('DISC_REC', discount);
    it.clearingJe = post(s, je);
    s.stats.discountsTaken += discount;
    s.stats.earlyPaid.push({ amount: it.bookedINR, due: it.dueDay });
    it.status = 'cleared';
    it.clearedDay = s.day;
    it.fcOpen = 0;
    relAdd(s, it.partnerId, 0.6);

    return 'paid';
  }

  let bankOut = it.fcOpen;

  if (it.currency !== 'INR') {
    const cur = it.currency;
    bankOut = Math.max(0, it.fcOpen - s.eefc[cur].fc) * s.fx[cur] * (1 + FX_MARGIN);
  }

  if (s.balances.CASH - bankOut < -limit) return 'deferred';
  const je = new JE(`F110 payment run – ${it.partner} (${it.ref})`, it.docNo ?? it.ref);
  je.dr('AP', it.bookedINR);

  if (it.discountPct) s.stats.discountsMissed += r2((it.fcOpen / (1 + GST_RATE)) * it.discountPct);
  let cost: number;

  if (it.currency === 'INR') {
    cost = r2(it.fcOpen);
    je.cr('CASH', cost, 'suppliers');
  } else cost = payFC(s, je, it.currency, it.fcOpen, 'suppliers');
  const diff = r2(cost - it.bookedINR);

  if (diff) je.dr('FX_REAL', diff);
  const overdue = s.day - nextBankDay(it.dueDay);
  let interest = 0;

  if (overdue > 0 && it.msme) {
    // MSMED Act s.16: compound interest with monthly rests at 3× Bank Rate from the agreed date
    const months = overdue / (365 / 12);
    interest = r2(cost * (Math.pow(1 + msmeRate(s) / 12, months) - 1));
    s.stats.msmeInterest += interest;
  } else if (overdue > 0) {
    interest = r2((cost * OVERDUE_RATE * overdue) / 365);
    s.stats.odInterest += interest;
  }

  if (interest > 0) je.dr('INT_EXP', interest).cr('CASH', interest, 'finance');
  it.clearingJe = post(s, je);
  s.stats.fxRealised -= diff;
  it.status = 'cleared';
  it.clearedDay = s.day;
  it.fcOpen = 0;
  relAdd(s, it.partnerId, overdue > 0 ? -Math.min(6, 1 + overdue / 5) : 0.4);

  return 'paid';
}

// Scripted messages (fired from scenario events)
export function scriptedMessage(s: SimState, ev: ScenarioEvent, op: EventOp) {
  switch (op.op) {
    case 'vendorPrice':
      return supplierPriceMessage(s, op);
    case 'competitor':
      return startRival(s, ev, op);
    case 'termsRequest':
      return termsRequestMessage(s, op);
    case 'earlyPayOffer':
      return earlyPayMessage(s, op);
  }
}

function supplierPriceMessage(s: SimState, op: Extract<EventOp, { op: 'vendorPrice' }>) {
  const v = VENDORS[op.vendorId];
  const from = dayOfDate(op.from);
  const matText = op.materials.map((m) => MAT_PLURAL[m]).join(' and ');
  const plan = mrp(s);
  const monthly = op.materials.reduce((a, m) => a + (plan.materials.find((x) => x.material === m)?.usagePerDay ?? 0) * 30 * vendorPrice(s, v, m) * fxOf(s, v.currency) * op.pct, 0);
  const rel = s.partners.vendors[v.id].rel;
  addMessage(
    s,
    {
      kind: 'supplierPrice',
      from: fromVendor(v.id),
      subject: `Price revision: +${fp(op.pct)} on ${matText} from ${dateLabel(from)}`,
      body: [
        'Dear Malabar team,',
        `${op.reason} From ${longDate(from)} our prices for ${matText} will go up by ${fp(op.pct)}. ${v.type === 'domestic' ? 'Everything we deliver from that date will be invoiced at the new price.' : 'The new price applies to all orders you place from that date.'}`,
        'Please let us know if this is a problem for you.',
        sign(v.id),
      ],
      note: {
        who: 'mm',
        text: `If we bought all our ${matText} from ${shortName(v.name)}, this would cost us about ${inrShort(monthly)} more a month. Our relationship with them is ${relLabel(rel).label.toLowerCase()} (${Math.round(rel)}/100), and the better it is, the more likely they are to come down. ${v.type === 'domestic' ? 'If we order now but the parts arrive after that date, they will still bill the new price.' : 'Orders we place before that date keep the old price.'}`,
      },
      choices: [
        { id: 'accept', label: `Accept the new price (+${fp(op.pct)})`, note: 'They will be pleased. We pay the full increase.' },
        { id: 'negotiate', label: `Negotiate: offer to accept +${fp(op.pct / 2)}`, note: 'This works more often if the relationship is good. If they say no, we pay the full increase and they like us a little less.' },
        { id: 'refuse', label: 'Refuse and say we will look at other suppliers', note: 'The price stays the same, but they will serve other customers first for about two months.' },
      ],
      defaultChoice: 'accept',
      deadline: Math.max(s.day + 2, Math.min(from - 1, s.day + 6)),
      data: { vendorId: v.id, materials: op.materials.join(','), pct: op.pct, from },
    },
    null,
  );
}

function startRival(s: SimState, ev: ScenarioEvent, op: Extract<EventOp, { op: 'competitor' }>) {
  const priceIdx = Math.round((1 + op.pct) * 10000) / 10000;
  const move = { id: ev.id, rival: op.rival, region: op.region, product: op.product, priceIdx, from: s.day, until: s.day + op.duration - 1 };
  s.partners.rivals.push(move);
  const r = REGIONS[op.region];
  const p = PRODUCTS[op.product];
  const rep = s.reputation[op.region];
  const units = expectedDemand(s, op.region, op.product) * 30;
  const cur = s.settings.price[op.region][op.product];
  const unitINR = r.listPrice[op.product] * cur * fxOf(s, r.currency);
  const margin = unitINR - s.map[op.product] - r.freightOut;
  const gap = Math.max(0, cur - priceIdx);
  const matchCost = units * r.listPrice[op.product] * gap * fxOf(s, r.currency);
  const weeks = Math.round(op.duration / 7);
  const repText = rep >= 85 ? 'Your deliveries have been very reliable.' : rep >= 70 ? 'You have mostly delivered on time.' : 'But some of your recent deliveries were late.';
  const half = cur > priceIdx ? (cur + priceIdx) / 2 : cur;
  addMessage(
    s,
    {
      kind: 'competitor',
      from: fromCustomer(op.region),
      subject: `${op.rival} is offering ${p.short}s ${fp(op.pct)} below your price`,
      body: [
        'Hello,',
        `${op.rival} has offered us ${p.name}s at about ${fp(op.pct)} below your list price. It is an introductory offer for the next ${weeks} weeks.`,
        `We would prefer to stay with you. ${repText} Can you match their price for these weeks?`,
        sign(op.region),
      ],
      note: {
        who: 'sd',
        text: `We sell them about ${num(units)} ${p.short}s a month and make roughly ${inr(margin)} on each. Matching the price would cost us about ${inrShort(matchCost)} a month. If we keep our price, some orders will go to ${op.rival} while the offer lasts. If we lower it, it stays low until you change it back in Sales › Pricing.`,
      },
      choices: [
        { id: 'match', label: `Match their price (${money(r.listPrice[op.product] * Math.min(cur, priceIdx), r.currency)})`, note: 'We keep the orders but earn less on every unit until we raise the price again.' },
        { id: 'half', label: `Meet them halfway (${money(r.listPrice[op.product] * half, r.currency)})`, note: 'We give up less margin and keep most of the orders.' },
        { id: 'hold', label: 'Keep our price', note: 'We earn the full margin but get fewer orders while the offer lasts. We lose fewer if our reputation is good.' },
      ],
      defaultChoice: 'hold',
      deadline: s.day + 4,
      data: { region: op.region, product: op.product, priceIdx, rival: op.rival, until: move.until },
    },
    null,
  );
}

function termsRequestMessage(s: SimState, op: Extract<EventOp, { op: 'termsRequest' }>) {
  const r = REGIONS[op.region];
  const term = termOf(op.region, s.settings.terms[op.region]);

  if (term.reliablePay) return; // already on LC / advance – nothing to stretch
  const openAR = s.arItems.filter((i) => i.status === 'open' && i.partnerId === op.region).reduce((a, i) => a + i.bookedINR, 0);
  const weeks = Math.round(op.duration / 7);
  const hasLC = r.terms.some((t) => t.id === 'LC');
  addMessage(
    s,
    {
      kind: 'customerTerms',
      from: fromCustomer(op.region),
      subject: `Request: ${term.days + op.extraDays} days to pay for the next ${weeks} weeks`,
      body: [
        'Hello,',
        `${op.reason} Could you give us ${term.days + op.extraDays} days instead of ${term.days} on your invoices for the next ${weeks} weeks? We would keep ordering as usual, probably a little more.`,
        sign(op.region),
      ],
      note: {
        who: 'fico',
        text: `They owe us ${inrShort(openAR)} today. With longer terms, the cash from every invoice arrives about ${op.extraDays} days later. Receivables older than 90 days also stop counting for the bank's drawing power.`,
      },
      choices: [
        { id: 'agree', label: `Agree to ${term.days + op.extraDays} days for ${weeks} weeks`, note: 'They will be pleased and order a little more. We get the cash later and DSO goes up.' },
        ...(hasLC ? [{ id: 'lc', label: 'Offer a letter of credit with 1 % off instead', note: 'The cash arrives in about 10 days and there is no credit risk. It costs us the 1 % and the bank charges for the LC.' }] : []),
        { id: 'decline', label: 'Decline and keep our terms', note: 'The cash arrives as planned. They may order a little less for a few weeks.' },
      ],
      defaultChoice: 'decline',
      deadline: s.day + 5,
      data: { region: op.region, extraDays: op.extraDays, duration: op.duration },
    },
    null,
  );
}

function earlyPayMessage(s: SimState, op: Extract<EventOp, { op: 'earlyPayOffer' }>) {
  const items = s.arItems.filter((i) => i.status === 'open' && i.partnerId === op.region && !i.claimMsg);
  const total = items.reduce((a, i) => a + i.bookedINR, 0);

  if (total < 1_00_000) return;
  const days = items.reduce((a, i) => a + i.bookedINR * Math.max(1, i.payDay - s.day), 0) / total;
  const annual = op.pct / (days / 365);
  addMessage(
    s,
    {
      kind: 'earlyPay',
      from: fromCustomer(op.region),
      subject: `We can pay all open invoices this week for ${fp(op.pct)} off`,
      body: [
        'Hello,',
        `We have some cash available before our year-end. We can pay all ${items.length} open invoices (${inrShort(total)}) this week if you give us a ${fp(op.pct)} discount.`,
        sign(op.region),
      ],
      note: {
        who: 'fico',
        text: `Without the offer we would get this money in about ${Math.round(days)} days on average. Giving ${fp(op.pct)} to have it now is like borrowing at about ${Math.round(annual * 100)} % a year. Our cash credit costs ${(s.market.odRate * 100).toFixed(2)} % a year.`,
      },
      choices: [
        { id: 'accept', label: `Accept and collect about ${inrShort(total * (1 - op.pct))} now`, note: 'We get the cash now and have lower receivables at year-end. We lose the discount.' },
        { id: 'decline', label: 'Decline and wait for the due dates', note: 'We get the full amount, but later.' },
      ],
      defaultChoice: 'decline',
      deadline: s.day + 4,
      data: { region: op.region, pct: op.pct },
    },
    null,
  );
}

// Reactive messages
const CLAIM_REASONS: Record<RegionId, string[]> = {
  IN: [
    'Our Chennai branch found damaged threads on part of the consignment',
    'Our Delhi branch counted fewer cartons than invoiced',
    'Several cartons arrived water-damaged after the monsoon transit',
    'Our branch paid at the previous price list, which we believe still applied',
  ],
  EU: ['Two cartons failed our incoming inspection in Stuttgart (surface finish)', 'The packing did not follow our specification and we had to repack the goods'],
  GCC: ['Several cartons were damaged at Jebel Ali', 'Our Dubai warehouse reports a quantity shortfall on this delivery'],
};

const EXTENSION_REASONS: Record<RegionId, string[]> = {
  IN: ['Our own customers in the automotive sector are paying us late this month.', 'We are waiting for a large GST refund that is delayed.'],
  EU: ['Our ERP migration has delayed this week’s payment run.'],
  GCC: ['A utility project payment to us is held up at the client.', 'Our bank is slow to release funds this month.'],
};

const CUT_REASONS: Record<RegionId, string[]> = {
  IN: ['One of our large contractors has postponed a project.'],
  EU: ['Our customer has delayed a substation project by a quarter.'],
  GCC: ['A contractor on the Abu Dhabi project has reduced its call-off.'],
};

const DELAY_REASONS = {
  domestic: ['One of our machines broke down.', 'We had to stop one of our lines for a repair.', 'We had a power cut at our plant this week.'],
  import: ['The shipping line has moved our container to a later vessel.', 'Our forwarder lost the container booking at the port of origin.'],
};

/** Called when a customer pays: sometimes they deduct part of an open-account invoice. Returns true if they did. */
export function maybeDeduction(s: SimState, rng: Rng, it: OpenItem): boolean {
  if (it.handled || it.claimMsg || it.day <= 0) return false;
  const region = customerOf(it);
  const term = it.termId ? termOf(region, it.termId) : null;

  if (!term || term.reliablePay) return false; // LC and advance payments cannot be short-paid
  const c = s.partners.customers[region];

  if (s.day - c.lastClaim < CLAIM_COOLDOWN) return false;

  if (!rng.chance(CLAIM_RATE[region] + (it.late ? CLAIM_RATE_LATE : 0))) return false;
  const claimFC = r2(it.fcOpen * (0.02 + 0.03 * rng.next()));

  if (claimFC <= 0) return false;
  const reason = pick(rng, CLAIM_REASONS[region]);
  const gross = it.fcOpen;
  receiveAR(s, it, gross - claimFC);
  it.payDay = 99_999;
  it.disputed = true;
  it.handled = true;
  c.lastClaim = s.day;

  const msg = addMessage(
    s,
    {
      kind: 'deduction',
      from: fromCustomer(region),
      subject: `Payment of invoice ${it.ref} less ${money(claimFC, it.currency)}`,
      body: [
        'Hello,',
        `We have paid invoice ${it.ref} (${money(gross, it.currency)}) less ${money(claimFC, it.currency)}. ${reason}.`,
        'Please send us a credit note for the difference.',
        sign(region),
      ],
      note: {
        who: 'fico',
        text: `The ${money(claimFC, it.currency)} stays open in receivables until we decide. ${it.late ? 'We delivered this one late, so it will be harder to get the money back.' : 'Our dispatch papers show that the goods left complete and on time.'}`,
      },
      choices: [
        { id: 'accept', label: 'Accept and issue a credit note', note: 'They will be pleased, but we lose the amount.' },
        { id: 'insist', label: 'Send proof of delivery and ask for full payment', note: 'This often works if we delivered on time. If they still refuse, we lose the amount and some goodwill.' },
        { id: 'split', label: 'Offer to split the difference', note: 'We give a credit note for half. They pay the other half within about two weeks.' },
      ],
      defaultChoice: 'accept',
      deadline: s.day + 7,
      data: { region, arId: it.id, late: it.late ? 1 : 0 },
    },
    { category: 'credit', severity: 'warning' },
  );

  it.claimMsg = msg.id;

  return true;
}

/** Daily: deadlines, rivals ending, delay warnings, payment-extension requests, order cuts. */
export function partnersDaily(s: SimState, rng: Rng) {
  // 1. deadlines passed: the default outcome applies
  for (const m of s.inbox) if (m.status === 'open' && m.deadline !== undefined && m.deadline < s.day) resolve(s, rng, m, m.defaultChoice ?? 'none', true);

  // 2. rivals' offers ending
  for (const r of s.partners.rivals) {
    if (r.ended || s.day <= r.until) continue;
    r.ended = true;
    const reg = REGIONS[r.region];
    const idx = s.settings.price[r.region][r.product];
    addMessage(
      s,
      {
        kind: 'info',
        from: { person: 'Rahul Mehta', org: 'Sales & Exports (internal)', party: 'internal' },
        subject: `${r.rival}'s introductory offer has ended`,
        body: [
          `${r.rival} has gone back to its normal price for ${PRODUCTS[r.product].short}s in the ${reg.short} market.`,
          idx < 0.999
            ? `Our own price there is still ${fp(idx - 1)} below list (${money(reg.listPrice[r.product] * idx, reg.currency)}). It stays there until you change it in Sales › Pricing.`
            : `Our price there is ${money(reg.listPrice[r.product] * idx, reg.currency)}. The orders we lost should come back.`,
        ],
        choices: [],
        data: { region: r.region, product: r.product },
      },
      { category: 'demand', severity: 'info' },
    );
  }

  // 3. vetted suppliers warn ahead of a late delivery
  for (const po of s.pos) {
    if (po.status !== 'open' || po.warnDay === undefined || po.warned || po.warnDay > s.day) continue;
    po.warned = true;

    if (po.expedited || po.eta <= po.promisedEta) continue;
    const v = VENDORS[po.vendorId];
    const mat = MATERIALS[po.materialId];
    const late = po.eta - po.promisedEta;
    const imp = v.type === 'import';
    const target = imp ? Math.max(s.day + 4, po.promisedEta) : Math.max(s.day + 1, po.promisedEta);
    const cost = imp ? po.qty * mat.airFreight + EXPEDITE_IMPORT_FIXED : po.qty * EXPEDITE_DOM_PER_UNIT + EXPEDITE_DOM_FIXED;
    const plan = mrp(s).materials.find((x) => x.material === po.materialId);
    const cover = plan && plan.usagePerDay > 0 ? s.inventory[po.hub][po.materialId] / (plan.usagePerDay || 1) : 99;
    const hubCity = HUBS[po.hub].city.split(',')[0];
    addMessage(
      s,
      {
        kind: 'supplierDelay',
        from: fromVendor(v.id),
        subject: `PO ${po.id} will arrive ${late} day${late > 1 ? 's' : ''} late`,
        body: [
          'Dear Malabar team,',
          `${pick(rng, imp ? DELAY_REASONS.import : DELAY_REASONS.domestic)} Your PO ${po.id} (${num(po.qty)} ${MAT_PLURAL[po.materialId]}) will now reach ${HUBS[po.hub].name} on ${longDate(po.eta)}, ${late} day${late > 1 ? 's' : ''} after the date we promised (${dateLabel(po.promisedEta)}).`,
          imp
            ? `If you need it sooner, we can send it by air. It would arrive on ${dateLabel(target)} and cost you about ${inrShort(cost)} extra.`
            : `If you need it sooner, we can work an extra shift and send it by express truck. It would arrive on ${dateLabel(target)} and cost you ${inrShort(cost)} extra.`,
          sign(v.id),
        ],
        note: {
          who: 'mm',
          text: `${hubCity} has ${cover >= 99 ? 'plenty of' : `about ${Math.max(0, Math.floor(cover))} days of`} ${MAT_PLURAL[po.materialId]} in stock at today’s usage. The delay is a problem only if they run out before the new ones arrive.`,
        },
        choices: [
          { id: 'expedite', label: `${imp ? 'Air-freight it' : 'Pay for express delivery'} (${inrShort(cost)})`, note: 'Production can go on as planned. The cost is booked as expediting.' },
          { id: 'wait', label: 'Accept the new date', note: 'Nothing extra to pay. Plan production for the later date.' },
        ],
        defaultChoice: 'wait',
        deadline: Math.max(s.day + 1, Math.min(s.day + 3, po.promisedEta - 1)),
        data: { poId: po.id, cost, target },
      },
      { category: 'logistics', severity: 'warning' },
    );
  }

  // 4. customers ask for more time two days before an invoice falls due
  for (const it of s.arItems) {
    if (it.status !== 'open' || it.handled || it.claimMsg || it.day <= 0 || it.dueDay - 2 !== s.day) continue;
    const region = customerOf(it);
    const term = it.termId ? termOf(region, it.termId) : null;

    if (!term || term.reliablePay || it.bookedINR < EXTENSION_MIN_INR) continue;
    const c = s.partners.customers[region];

    if (s.day - c.lastExtension < EXTENSION_COOLDOWN) continue;

    if (s.inbox.some((m) => m.status === 'open' && m.kind === 'payExtension' && m.data.region === region)) continue;

    if (!rng.chance(EXTENSION_RATE[region])) continue;
    it.handled = true;
    c.lastExtension = s.day;
    const owed = s.arItems.filter((i) => i.status === 'open' && i.partnerId === region).reduce((a, i) => a + i.bookedINR, 0);
    addMessage(
      s,
      {
        kind: 'payExtension',
        from: fromCustomer(region),
        subject: `Request: 20 more days to pay invoice ${it.ref}`,
        body: [
          'Hello,',
          `Invoice ${it.ref} for ${money(it.fcOpen, it.currency)} is due on ${dateLabel(it.dueDay)}. ${pick(rng, EXTENSION_REASONS[region])} Could we pay it 20 days later, around ${dateLabel(it.dueDay + 20)}?`,
          sign(region),
        ],
        note: {
          who: 'fico',
          text: `They owe us ${inrShort(owed)} in total. The bank will lend us ${inrShort(creditLimit(s))} today and we are using ${inrShort(Math.max(0, -s.balances.CASH))} of it.`,
        },
        choices: [
          { id: 'agree', label: 'Agree to 20 more days', note: 'They will be pleased. The cash arrives about three weeks later.' },
          { id: 'ten', label: 'Offer 10 days instead', note: 'They may accept, or take the 20 days anyway.' },
          { id: 'decline', label: 'Insist on the due date', note: 'They may find the money. If not, they pay late anyway and we lose some goodwill.' },
        ],
        defaultChoice: 'agree',
        deadline: it.dueDay,
        data: { region, arId: it.id },
      },
      { category: 'credit', severity: 'info' },
    );
  }

  // 5. customers cut orders a few days after placing them
  for (const o of s.salesOrders) {
    if (o.cutDay !== s.day) continue;
    o.cutDay = undefined;

    if (o.status !== 'open' || o.shipped > 0 || o.urgent) continue;
    const r = REGIONS[o.region];
    const newQty = Math.max(r.lot, Math.round((o.qty * (0.5 + 0.2 * rng.next())) / r.lot) * r.lot);

    if (newQty >= o.qty) continue;
    const p = PRODUCTS[o.productId];
    addMessage(
      s,
      {
        kind: 'orderCut',
        from: fromCustomer(o.region),
        subject: `Please reduce order ${o.id} to ${num(newQty)} ${p.short}s`,
        body: [
          'Hello,',
          `${pick(rng, CUT_REASONS[o.region])} Please reduce our order ${o.id} (${num(o.qty)} ${p.name}s, due ${dateLabel(o.dueDay)}) to ${num(newQty)}.`,
          'We apologise for the short notice.',
          sign(o.region),
        ],
        note: {
          who: 'sd',
          text: `We have ${num(bookQty(s, o.productId))} ${p.short}s in stock. The contract lets us insist on the full order, but they won’t like it.`,
        },
        choices: [
          { id: 'accept', label: 'Agree to the reduction', note: 'They will be pleased. The units stay in our stock for other orders.' },
          { id: 'hold', label: 'Insist on the original order', note: 'We keep the full sale, but they will pay later and we lose some goodwill.' },
        ],
        defaultChoice: 'accept',
        deadline: Math.max(s.day + 1, Math.min(s.day + 3, o.dueDay - 1)),
        data: { region: o.region, soId: o.id, newQty },
      },
      { category: 'demand', severity: 'warning' },
    );
  }
}

/** On bank days, after the payment run: an MSME supplier chases an overdue invoice before stopping dispatches. */
export function msmeReminders(s: SimState) {
  for (const vid of VENDOR_IDS) {
    const v = VENDORS[vid];

    if (!v.msme) continue;
    const vr = s.partners.vendors[vid];

    if (vr.graceUntil >= s.day) continue;
    const overdue = s.apItems.filter((i) => i.status === 'open' && i.partnerId === vid && !i.blocked && !i.disputed && i.dueDay < s.day);

    if (!overdue.length) continue;
    const last = [...s.inbox].reverse().find((m) => m.kind === 'msmeReminder' && m.data.vendorId === vid);

    if (last && (last.status === 'open' || s.day - last.day < 7)) continue;
    const amount = overdue.reduce((a, i) => a + i.fcOpen, 0);
    const due = Math.min(...overdue.map((i) => i.dueDay));
    addMessage(
      s,
      {
        kind: 'msmeReminder',
        from: fromVendor(vid),
        subject: `Reminder: payment of ${inrShort(amount)} is overdue`,
        body: [
          'Dear Malabar team,',
          `Our invoices for ${inr(amount)} were due on ${dateLabel(due)} and are still unpaid. As a registered MSME we are entitled to interest at three times the RBI Bank Rate (about ${(msmeRate(s) * 100).toFixed(1)} % a year, compounded monthly) on late payments.`,
          `Please pay by ${dateLabel(s.day + 2)}. Otherwise we will have to stop accepting new orders from you.`,
          sign(vid),
        ],
        note: {
          who: 'fico',
          text: `The bank will lend us ${inrShort(creditLimit(s))} today and we are using ${inrShort(Math.max(0, -s.balances.CASH))} of it. We also can’t deduct this amount for tax until we pay it (s.43B(h)).`,
        },
        choices: [
          { id: 'pay', label: `Pay the overdue ${inrShort(amount)} now`, note: 'The interest stops and they keep taking our orders. We need enough room in the bank limit.' },
          { id: 'time', label: 'Ask for one more week', note: 'They may agree if we have been a good customer. The interest keeps running.' },
        ],
        defaultChoice: 'none',
        deadline: s.day + 2,
        data: { vendorId: vid },
      },
      { category: 'credit', severity: 'critical' },
    );
  }
}

// Replies
const MODULE_OF: Record<MessageKind, ModuleId> = {
  supplierPrice: 'mm', supplierDelay: 'mm', msmeReminder: 'fico', competitor: 'sd', customerTerms: 'sd', earlyPay: 'fico',
  deduction: 'fico', payExtension: 'fico', orderCut: 'sd', info: 'overview',
};

/** Player's reply. Returns an error message if the reply cannot be carried out. */
export function replyMessage(s: SimState, rng: Rng, id: string, choice: string): string | null {
  const msg = s.inbox.find((m) => m.id === id);

  if (!msg || msg.status !== 'open') return 'This message has already been dealt with';

  if (!msg.choices.some((c) => c.id === choice)) return 'Unknown reply';

  return resolve(s, rng, msg, choice, false);
}

type Outcome = { text: string; tone: 'positive' | 'negative' | 'neutral' } | { error: string };

function resolve(s: SimState, rng: Rng, msg: InboxMessage, choice: string, missed: boolean): string | null {
  const res = handle(s, rng, msg, choice, missed);

  if ('error' in res) return res.error;
  msg.status = missed ? 'expired' : 'answered';
  msg.answer = choice;
  msg.answeredDay = s.day;
  msg.outcome = (missed ? 'No reply by the deadline. ' : '') + res.text;
  msg.outcomeTone = res.tone;

  if (missed) {
    s.stats.msgMissed++;

    if (msg.from.party === 'customer') {
      // SAFETY: customer messages are always sent with the customer's region as partnerId.
      repAdd(s, msg.from.partnerId as RegionId, -1);
    }

    if (msg.from.party === 'supplier') relAdd(s, msg.from.partnerId!, -2);
  } else s.stats.msgAnswered++;
  const label = msg.choices.find((c) => c.id === choice)?.label ?? 'no reply';
  logDecision(s, MODULE_OF[msg.kind], missed ? 'Message not answered (default applied)' : 'Reply to message', `${msg.id} from ${msg.from.org}, “${msg.subject}”: ${label}. ${res.text}`);

  return null;
}

// SAFETY: messages store the RegionId they concern in data.region when they are built in this file.
const regionIn = (d: InboxMessage['data']) => d.region as RegionId;

// SAFETY: receivables are booked with the customer's region as partnerId (shipOrder in ops.ts); payables carry vendor ids.
const customerOf = (it: OpenItem) => it.partnerId as RegionId;

function handle(s: SimState, rng: Rng, msg: InboxMessage, choice: string, missed: boolean): Outcome {
  const d = msg.data;

  switch (msg.kind) {
    // Supplier price rise
    case 'supplierPrice': {
      const vid = String(d.vendorId);
      const v = VENDORS[vid];
      const vr = s.partners.vendors[vid];
      // SAFETY: supplierPrice messages store their materials as a comma-joined list of MaterialIds (built from the event).
      const mats = String(d.materials).split(',') as MaterialId[];
      const p = Number(d.pct);
      const from = Number(d.from);

      const add = (x: number) => {
        for (const m of mats) vr.priceSteps.push({ m, pct: x, from });
      };

      const who = CONTACTS[vid].person;

      if (choice === 'accept') {
        add(p);

        if (!missed) relAdd(s, vid, 4);
        s.stats.priceRises.accepted++;

        return { text: `${shortName(v.name)} will charge +${fp(p)} from ${dateLabel(from)}.${missed ? '' : ` ${who} thanked us for the answer.`}`, tone: 'neutral' };
      }

      if (choice === 'negotiate') {
        if (rng.chance(clamp(0.25 + (vr.rel - 50) * 0.012, 0.1, 0.85))) {
          add(p / 2);
          relAdd(s, vid, -1);
          s.stats.priceRises.negotiated++;

          return { text: `${who} agreed to +${fp(p / 2)} instead of +${fp(p)} from ${dateLabel(from)}.`, tone: 'positive' };
        }

        add(p);
        relAdd(s, vid, -4);
        s.stats.priceRises.failed++;

        return { text: `${who} said no. We pay +${fp(p)} from ${dateLabel(from)}, and the relationship is a little worse.`, tone: 'negative' };
      }

      relAdd(s, vid, -12);
      vr.slowUntil = s.day + 60;
      s.stats.priceRises.refused++;

      return { text: `${shortName(v.name)} keeps the old price. Until about ${dateLabel(vr.slowUntil)} they will serve other customers first, so expect more late deliveries.`, tone: 'negative' };
    }

    // Rival's price cut
    case 'competitor': {
      const region = regionIn(d);
      // SAFETY: competitor messages store the ProductId of the event that raised them.
      const product = d.product as ProductId;
      const priceIdx = Number(d.priceIdx);
      const r = REGIONS[region];
      const cur = s.settings.price[region][product];
      let target = cur;

      if (choice === 'match') target = Math.min(cur, priceIdx);

      if (choice === 'half' && cur > priceIdx) target = Math.round(((cur + priceIdx) / 2) * 10000) / 10000;

      if (target !== cur) {
        s.settings.price[region][product] = target;
        logDecision(s, 'sd', 'Change price', `${r.short} · ${PRODUCTS[product].short}: ${fp(target - 1)} ${target < 1 ? 'below' : 'above'} list → ${money(r.listPrice[product] * target, r.currency)} (reply to ${d.rival})`, `price-${region}-${product}`);
      }

      repAdd(s, region, choice === 'match' ? 2 : choice === 'half' ? 1 : -1);
      s.stats.rivalReplies.push(`${region}:${choice}`);
      const until = dateLabel(Number(d.until));

      if (choice === 'hold')
        return { text: `We kept our price at ${money(r.listPrice[product] * cur, r.currency)}. ${CONTACTS[region].person} was disappointed. Expect fewer orders until ${d.rival}'s offer ends around ${until}.`, tone: 'neutral' };

      return { text: `Our ${PRODUCTS[product].short} price for ${r.customer} is now ${money(r.listPrice[product] * target, r.currency)}. ${d.rival}'s offer ends around ${until}. Check the price then, because it does not go back by itself.`, tone: 'neutral' };
    }

    // Customer asks for longer terms
    case 'customerTerms': {
      const region = regionIn(d);
      const r = REGIONS[region];
      const days = Number(d.extraDays);
      const duration = Number(d.duration);

      if (choice === 'agree') {
        const c = s.partners.customers[region];
        c.extraDays = days;
        c.extraUntil = s.day + duration;
        repAdd(s, region, 2);
        s.effects.push({ id: `${msg.id}-terms`, eventId: msg.id, label: `${r.customer}: orders +5 % (longer terms agreed)`, start: s.day, end: s.day + duration - 1, effect: { kind: 'demand', region, product: 'ALL', factor: 1.05 } });

        return { text: `Invoices to ${r.customer} until ${dateLabel(c.extraUntil)} are due ${days} days later than our standard terms.`, tone: 'neutral' };
      }

      if (choice === 'lc') {
        s.settings.terms[region] = 'LC';

        for (const p of PRODUCT_IDS) s.settings.price[region][p] = Math.round(s.settings.price[region][p] * 0.99 * 1000) / 1000;
        logDecision(s, 'sd', 'Change credit terms', `${r.short}: Letter of Credit at sight, prices −1 % (reply to ${r.customer})`, `terms-${region}`);

        return { text: `${r.customer} agreed. New orders are paid by letter of credit at sight, and our prices are 1 % lower. The cash arrives about 10 days after shipment.`, tone: 'positive' };
      }

      repAdd(s, region, -2);
      s.effects.push({ id: `${msg.id}-terms`, eventId: msg.id, label: `${r.customer}: orders −5 % (terms request declined)`, start: s.day, end: s.day + 29, effect: { kind: 'demand', region, product: 'ALL', factor: 0.95 } });

      return { text: `${r.customer} accepted our answer, but will give some orders to other suppliers for a few weeks.`, tone: 'neutral' };
    }

    // Customer offers early payment against a discount
    case 'earlyPay': {
      const region = regionIn(d);
      const r = REGIONS[region];

      if (choice !== 'accept') return { text: `${r.customer} will pay on the normal due dates.`, tone: 'neutral' };
      const p = Number(d.pct);
      let disc = 0;
      let net = 0;

      for (const it of s.arItems) {
        if (it.status !== 'open' || it.partnerId !== region || it.claimMsg) continue;
        disc += creditNoteAR(s, it, r2(it.fcOpen * p), `Credit note to ${it.partner}: ${fp(p)} early-payment discount on ${it.ref}`);
        net += it.bookedINR;
        it.payDay = s.day + 1;
        it.handled = true;
      }

      s.stats.claimsINR += disc;
      repAdd(s, region, 1);

      return { text: `${r.customer} will pay ${inrShort(net)} on the next bank day. The ${fp(p)} discount (${inrShort(disc)}) is booked as a credit note.`, tone: 'neutral' };
    }

    // Customer short-paid an invoice
    case 'deduction': {
      const region = regionIn(d);
      const it = s.arItems.find((i) => i.id === d.arId);

      if (!it || it.status !== 'open') return { text: 'The invoice is already settled.', tone: 'neutral' };
      const who = CONTACTS[region].person;
      const memo = (what: string) => `Credit note to ${it.partner}: ${what} on ${it.ref}`;

      if (choice === 'accept') {
        s.stats.claimsINR += creditNoteAR(s, it, it.fcOpen, memo('claim accepted'));

        if (!missed) repAdd(s, region, 0.5);

        return { text: `Credit note issued for the deduction. ${missed ? 'Accounts booked it as a customer claim.' : `${who} was happy with that.`}`, tone: 'neutral' };
      }

      if (choice === 'insist') {
        const chance = clamp(0.6 + (s.reputation[region] - 80) * 0.01 - (Number(d.late) ? 0.3 : 0), 0.15, 0.85);

        if (rng.chance(chance)) {
          it.disputed = false;
          it.payDay = nextBankDay(s.day + rng.int(7, 14));
          s.stats.claimsRecoveredINR += it.bookedINR;

          return { text: `${who} accepted our proof of delivery and will pay the remaining ${money(it.fcOpen, it.currency)} by about ${dateLabel(it.payDay)}.`, tone: 'positive' };
        }

        s.stats.claimsINR += creditNoteAR(s, it, it.fcOpen, memo('claim upheld by customer'));
        repAdd(s, region, -2);

        return { text: `${who} refused to pay the rest. We had to give the credit note anyway and lost some goodwill.`, tone: 'negative' };
      }

      const half = r2(it.fcOpen / 2);
      s.stats.claimsINR += creditNoteAR(s, it, half, memo('half of the claim accepted'));
      it.disputed = false;
      it.payDay = nextBankDay(s.day + rng.int(7, 12));
      s.stats.claimsRecoveredINR += it.bookedINR;

      return { text: `${who} agreed. We gave a credit note for half, and they will pay the other ${money(it.fcOpen, it.currency)} by about ${dateLabel(it.payDay)}.`, tone: 'positive' };
    }

    // Customer asks for more time on an invoice
    case 'payExtension': {
      const region = regionIn(d);
      const it = s.arItems.find((i) => i.id === d.arId);

      if (!it || it.status !== 'open') return { text: 'They have already paid the invoice.', tone: 'neutral' };
      const who = CONTACTS[region].person;
      const later = (days: number) => paymentRunDay(region, Math.max(it.payDay, it.dueDay + days));

      if (choice === 'agree') {
        it.payDay = later(20);

        if (!missed) repAdd(s, region, 1);

        return { text: `${missed ? `${who} took that as a yes. ` : ''}Invoice ${it.ref} will be paid around ${dateLabel(it.payDay)}.`, tone: 'neutral' };
      }

      if (choice === 'ten') {
        if (rng.chance(0.65)) {
          it.payDay = later(10);

          return { text: `${who} accepted 10 days. Expect the payment around ${dateLabel(it.payDay)}.`, tone: 'positive' };
        }

        it.payDay = later(20);

        return { text: `${who} said they can’t pay before ${dateLabel(it.payDay)}.`, tone: 'negative' };
      }

      if (rng.chance(clamp(0.45 + (s.reputation[region] - 80) * 0.01, 0.2, 0.7))) {
        it.payDay = Math.min(it.payDay, paymentRunDay(region, it.dueDay));

        return { text: `${who} found the money. Expect the payment around ${dateLabel(it.payDay)}.`, tone: 'positive' };
      }

      it.payDay = later(15);
      repAdd(s, region, -2);

      return { text: `${who} could not pay on time. Expect the payment around ${dateLabel(it.payDay)}. We also lost some goodwill.`, tone: 'negative' };
    }

    // Vetted supplier warns of a delay
    case 'supplierDelay': {
      const po = s.pos.find((p) => p.id === d.poId);

      if (!po || po.status !== 'open') return { text: 'The goods have already arrived.', tone: 'neutral' };

      if (choice === 'expedite' && !po.expedited) {
        const v = VENDORS[po.vendorId];
        const cost = Number(d.cost);
        const target = Math.max(s.day + 1, Number(d.target));
        post(s, new JE(`Expedite PO ${po.id} (${v.type === 'import' ? 'air freight' : 'express truck'}) after supplier delay notice`, po.id).dr('EXPEDITE', cost).cr('CASH', cost, 'opex'));
        po.eta = Math.min(po.eta, target);
        po.promisedEta = po.eta;
        po.expedited = true;
        po.delayNotified = true;
        s.stats.expediteCost += cost;
        s.stats.expeditedPOs++;

        return { text: `PO ${po.id} will arrive on ${dateLabel(po.eta)}. ${inrShort(cost)} was booked as expediting.`, tone: 'neutral' };
      }

      po.promisedEta = po.eta;
      po.delayNotified = true;

      return { text: `PO ${po.id} will arrive on ${dateLabel(po.eta)}.`, tone: 'neutral' };
    }

    // MSME supplier chases an overdue invoice
    case 'msmeReminder': {
      const vid = String(d.vendorId);
      const v = VENDORS[vid];
      const vr = s.partners.vendors[vid];

      if (choice === 'pay') {
        const items = s.apItems.filter((i) => i.status === 'open' && i.partnerId === vid && !i.blocked && !i.disputed && i.dueDay <= s.day).sort((a, b) => a.dueDay - b.dueDay);

        if (!items.length) return { text: 'Nothing is overdue to them any more.', tone: 'neutral' };
        let paid = 0;

        for (const it of items) {
          const amt = it.fcOpen;

          if (payVendorItem(s, it, creditLimit(s)) !== 'paid') break;
          paid += amt;
        }

        if (!paid) return { error: 'There is not enough room in the cash-credit limit to pay them now. Get some cash in first, or ask them for more time.' };
        relAdd(s, vid, 2);

        return { text: `Paid ${inrShort(paid)} to ${shortName(v.name)}${paid < items.reduce((a, i) => a + i.fcOpen, paid) ? '. The bank limit was not enough for the rest' : ''}.`, tone: 'positive' };
      }

      if (choice === 'time') {
        if (vr.rel >= 45) {
          vr.graceUntil = s.day + 7;
          relAdd(s, vid, -3);

          return { text: `${CONTACTS[vid].person} will wait until ${dateLabel(vr.graceUntil)}. The interest keeps running.`, tone: 'positive' };
        }

        relAdd(s, vid, -2);

        return { text: `${CONTACTS[vid].person} said no. If we don’t pay soon, they will stop taking our orders.`, tone: 'negative' };
      }

      relAdd(s, vid, -1);

      return { text: `${shortName(v.name)} will put us on credit hold if the invoices stay unpaid.`, tone: 'negative' };
    }

    // Customer cuts an order
    case 'orderCut': {
      const region = regionIn(d);
      const o = s.salesOrders.find((x) => x.id === d.soId);
      const newQty = Number(d.newQty);

      if (!o || o.status !== 'open' || o.shipped >= newQty) return { text: 'The order had already been delivered or closed.', tone: 'neutral' };

      if (choice === 'hold') {
        o.slowPay = 15;
        repAdd(s, region, -3);

        return { text: `${REGIONS[region].customer} will take the full ${num(o.qty)}, but will pay about two weeks later. We also lost some goodwill.`, tone: 'neutral' };
      }

      const before = o.qty;
      o.qty = Math.max(o.shipped, newQty);

      if (!missed) repAdd(s, region, 1);

      if (o.shipped >= o.qty) closeOrder(s, o, false);

      return { text: `Order ${o.id} reduced from ${num(before)} to ${num(o.qty)}.`, tone: 'neutral' };
    }

    case 'info':
      return { text: 'Read.', tone: 'neutral' };
  }
}

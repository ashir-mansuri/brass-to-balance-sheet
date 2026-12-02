// ─────────────────────────────────────────────────────────────
// Indirect hints ("your team asks"). Each hint is triggered by the
// situation in the game. It opens with a guiding question from a
// colleague; the student can ask for a clue, and only then for the
// place to look. Hints never prescribe the decision itself.
// ─────────────────────────────────────────────────────────────
import { HUBS, MATERIALS, PRODUCTS, REGIONS, VENDORS } from '../data/masterData';
import { inrShort, num } from '../lib/format';
import { creditLimit, dayOfMonth, isWorkingDay, nextBankDay } from './calc';
import { capacityView, creditView, fxExposure, hubUnits, mrp } from './selectors';
import type { FxCurrency, HubId, ModuleId, ProductId, SimState } from './types';

export interface CoachHint {
  id: string;
  who: string; // person id from story.ts
  priority: 1 | 2 | 3; // 1 = urgent
  ask: string;
  clue: string;
  nav: { module: ModuleId; tab?: string; target?: string };
}

const plantHead = (hub: HubId) => (hub === 'KOCHI' ? 'pp-kochi' : 'pp-pune');
const plantFor: Record<ProductId, HubId> = { VALVE: 'KOCHI', SGC: 'PUNE' };
const cityOf = (hub: HubId) => (hub === 'KOCHI' ? 'Kochi' : 'Pune');

export function coachHints(s: SimState): CoachHint[] {
  if (s.finished) return [];
  const out: CoachHint[] = [];
  const m = mrp(s);

  // closing the quarter
  if (s.closing)
    out.push({
      id: 'closing', who: 'fico', priority: 1,
      ask: 'The quarter is over and the books are frozen. What has to be true before we can sign them?',
      clue: 'Open the closing cockpit from “Close Q” in the top bar. Each step shows a preview of what it will post – read it before you run it. Blocked supplier invoices keep their GR/IR balance open.',
      nav: { module: 'overview', target: 'close' },
    });

  // a customer or supplier is waiting for a reply
  for (const msg of (s.inbox ?? []).filter((m) => m.status === 'open' && m.deadline !== undefined && m.deadline - s.day <= 2)) {
    const money = ['deduction', 'payExtension', 'earlyPay', 'msmeReminder'].includes(msg.kind);
    out.push({
      id: `msg-${msg.id}`, who: money ? 'fico' : msg.from.party === 'supplier' ? 'mm' : 'sd', priority: 1,
      ask: `${msg.from.org} is still waiting for our answer: “${msg.subject}”. What does each reply cost us – now, and in the relationship later?`,
      clue: `Open Messages in the top bar. The note under the message has the numbers. If we say nothing by ${msg.deadline! <= s.day ? 'today' : 'the deadline'}, the default reply applies – and silence costs a little goodwill.`,
      nav: { module: 'overview', target: 'messages' },
    });
  }

  // urgent customer request waiting for an answer
  const offer = s.offers.find((o) => o.status === 'pending');
  if (offer) {
    const r = REGIONS[offer.region];
    out.push({
      id: `offer-${offer.id}`, who: 'sd', priority: 1,
      ask: `${r.customer} wants ${num(offer.qty)} ${PRODUCTS[offer.productId].short}s within ${offer.dueInDays} days at a premium. Can we really make them in time – and would we be paid?`,
      clue: 'Before you answer, check finished goods and components in Production › MRP, the plant’s free capacity, and the customer’s credit limit in Sales › Credit management. A yes you cannot deliver costs more than a polite no.',
      nav: { module: 'sd', tab: 'requests', target: 'sd-requests' },
    });
  }

  // cash close to the usable bank limit
  const limit = creditLimit(s);
  if (s.balances.CASH < 0 && limit > 0 && -s.balances.CASH > 0.75 * limit)
    out.push({
      id: 'cash-limit', who: 'fico', priority: 1,
      ask: `We are using ${Math.round((-s.balances.CASH / limit) * 100)} % of what the bank will lend us today. Which payments are coming up – and what could bring cash in sooner?`,
      clue: 'Finance › Cash flow: drawing power counts only paid-for stock and receivables younger than 90 days. Big purchase orders, advance payments and long customer terms all eat into it.',
      nav: { module: 'fico', tab: 'cash', target: 'fi-credit' },
    });

  // finished goods about to run out
  for (const p of m.products) {
    if (s.day < 1 || p.perDay <= 0 || p.cover >= 3) continue;
    const hub = plantFor[p.product];
    out.push({
      id: `fg-${p.product}`, who: plantHead(hub), priority: 1,
      ask: `Customers want about ${num(p.perDay)} ${PRODUCTS[p.product].short}s a day, and what we have and are building covers ${p.cover < 1 ? 'less than a day' : `${p.cover.toFixed(1)} days`}. What should the plant build next – and does it have the parts?`,
      clue: 'Production › MRP & demand forecast shows the net requirement. A production order can use only the components stored at its own plant – compare the two before you release it.',
      nav: { module: 'pp', tab: 'mrp', target: 'pp-mrp' },
    });
  }

  // components running out without enough on order
  for (const x of m.materials) {
    if (x.usagePerDay <= 0 || x.coverOnHand >= 7 || x.cover >= 10) continue;
    out.push({
      id: `parts-${x.material}`, who: 'mm', priority: 1,
      ask: `How many days will our ${MATERIALS[x.material].name}s last – and how many days does it take to get more?`,
      clue: 'Materials › Stock & reorder points shows what is on hand and already on order. Compare that cover with each supplier’s lead time: domestic 4–6 days, imports 20–34 days.',
      nav: { module: 'mm', tab: 'stock', target: 'mm-stock' },
    });
  }

  // orders past their promised date
  const late = s.salesOrders.filter((o) => o.status === 'open' && !o.creditBlock && o.dueDay < s.day);
  if (late.length >= 3)
    out.push({
      id: 'late-orders', who: 'sd', priority: 1,
      ask: `${late.length} orders are already past the date we promised. What exactly are they waiting for?`,
      clue: 'Sales › Open orders shows each order’s status. Missing stock points to PP and MM; a credit block points to Credit management. Every late day costs penalties (LD) and reputation.',
      nav: { module: 'sd', tab: 'orders', target: 'sd-orders' },
    });

  // credit-blocked orders
  for (const c of creditView(s)) {
    if (!c.blockedCount) continue;
    const r = REGIONS[c.region];
    out.push({
      id: `credit-${c.region}`, who: 'sd', priority: 2,
      ask: `${r.customer} has orders we will not ship. How much do they owe us already – and how much more are we willing to risk?`,
      clue: 'Sales › Credit management compares exposure (unpaid invoices + open orders) with the limit. Releasing ships now but raises the risk; changing the limit changes the rule; waiting relies on the customer paying.',
      nav: { module: 'sd', tab: 'credit', target: 'sd-credit' },
    });
  }

  // blocked supplier invoice
  const blocked = s.pos.find((p) => p.invoice?.status === 'blocked');
  if (blocked)
    out.push({
      id: `invoice-${blocked.id}`, who: 'mm', priority: 2,
      ask: `${VENDORS[blocked.vendorId].name}’s invoice ${blocked.invoice!.doc} does not match. Who made the mistake – and is it worth disputing?`,
      clue: 'Materials › Invoice verification shows the purchase order, goods receipt and invoice side by side. While an invoice is blocked it is not paid – and a small supplier’s 45-day clock keeps running.',
      nav: { module: 'mm', tab: 'miro', target: 'mm-miro' },
    });

  // MSME supplier overdue
  const msme = s.apItems.find((i) => i.status === 'open' && i.msme && !i.blocked && nextBankDay(i.dueDay) < s.day);
  if (msme)
    out.push({
      id: `msme-${msme.id}`, who: 'fico', priority: 2,
      ask: `${msme.partner} is a small supplier, and we are ${s.day - nextBankDay(msme.dueDay)} days late paying them ${inrShort(msme.bookedINR)}. What does the law say about that?`,
      clue: 'Finance › AR / AP aging marks MSME suppliers. Late payment carries interest at three times the RBI Bank Rate, compounded monthly – and the cost is not tax-deductible until paid.',
      nav: { module: 'fico', tab: 'aging', target: 'fi-ap' },
    });

  // plants with almost no released work
  if (isWorkingDay(s.day) && s.day >= 2)
    for (const hub of ['KOCHI', 'PUNE'] as HubId[]) {
      const cv = capacityView(s, hub);
      if (cv.daysOfLoad >= 0.5) continue;
      out.push({
        id: `idle-${hub}`, who: plantHead(hub), priority: 2,
        ask: `My team in ${cityOf(hub)} has less than half a day of work released. Is there nothing to build – or nothing we have parts for?`,
        clue: 'Paid hours that are not used become idle-labour cost in the P&L. Production › Production orders & capacity shows each plant’s queue; MRP shows which components each plant holds.',
        nav: { module: 'pp', tab: 'prod', target: 'pp-create' },
      });
    }

  // overtime almost used up
  for (const hub of ['KOCHI', 'PUNE'] as HubId[]) {
    const cv = capacityView(s, hub);
    if (!s.settings.overtime[hub] || cv.otLeft > cv.otCap * 0.2) continue;
    out.push({
      id: `ot-${hub}`, who: plantHead(hub), priority: 2,
      ask: `We have used most of this quarter’s overtime in ${cityOf(hub)}. What happens to our output when it runs out?`,
      clue: 'The legal cap is 144 overtime hours per worker per quarter. Production › Production orders & capacity shows what is left – can work be spread out or moved to the other plant?',
      nav: { module: 'pp', tab: 'prod' },
    });
  }

  // large unhedged foreign-currency exposure
  if (s.day > 14)
    for (const c of ['EUR', 'USD'] as FxCurrency[]) {
      const e = fxExposure(s, c);
      const gross = (e.ar + e.backlog) * s.fx[c];
      if (gross < 40_00_000 || e.hedgeRatio >= 0.2) continue;
      out.push({
        id: `fx-${c}`, who: 'fico', priority: 2,
        ask: `About ${inrShort(gross)} of ${c} receivables and orders are unprotected. If the rupee strengthened by 2 % tomorrow, what would that cost us?`,
        clue: 'Treasury & FX shows the exposure and today’s forward rates. A forward fixes the rate for part of it; whatever stays open moves with the market – both ways.',
        nav: { module: 'fx', target: 'fi-forward' },
      });
    }

  // cash discounts being left on the table
  if (s.settings.paymentStrategy === 'DUE') {
    const potential = s.apItems
      .filter((i) => i.status === 'open' && i.discountPct && (i.discountUntil ?? -1) >= s.day)
      .reduce((a, i) => a + (i.fcOpen / 1.18) * (i.discountPct ?? 0), 0);
    if (potential > 20_000)
      out.push({
        id: 'discount', who: 'fico', priority: 3,
        ask: `Deccan and Kovai would knock about ${inrShort(potential)} off if we paid within 10 days. Is that cheap money or expensive money compared with our cash credit?`,
        clue: 'Turn it into a yearly rate: what does paying 20 days early for 1.5–2 % work out to over a year? Compare it with the cash-credit rate in Finance › Cash flow, where the payment run is set.',
        nav: { module: 'fico', tab: 'cash', target: 'fi-f110' },
      });
  }

  // warehouse over capacity
  for (const hub of ['KOCHI', 'PUNE'] as HubId[]) {
    const units = hubUnits(s, hub);
    if (units <= HUBS[hub].storageUnits) continue;
    out.push({
      id: `overflow-${hub}`, who: plantHead(hub), priority: 2,
      ask: `The ${cityOf(hub)} store is full and we are paying for outside space. Do we need all of this stock now?`,
      clue: 'Production › Warehouses & transfers shows units against capacity. Large import lots and big batches fill it fastest; a transfer to the other plant or smaller lots may help.',
      nav: { module: 'pp', tab: 'wh', target: 'pp-wh' },
    });
  }

  // too much stock of one part
  for (const x of m.materials) {
    if (x.usagePerDay <= 0 || x.coverOnHand < 45 || s.day < 10) continue;
    out.push({
      id: `excess-${x.material}`, who: 'mm', priority: 3,
      ask: `We hold about ${Math.round(x.coverOnHand)} days of ${MATERIALS[x.material].name}s. What else could that money be doing?`,
      clue: 'Holding stock costs about 14 % a year plus space and cash. Check reorder rules and open purchase orders in MM before ordering more.',
      nav: { module: 'mm', tab: 'stock', target: 'mm-rop' },
    });
  }

  // GST return coming up
  const dom = dayOfMonth(s.day);
  if (s.day > 10 && dom >= 15 && dom <= 19)
    out.push({
      id: `gst-${Math.floor(s.day / 28)}`, who: 'fico', priority: 3,
      ask: 'GSTR-3B is due on the 20th for both registrations. Will we pay in cash or with credit – and in which state?',
      clue: 'Finance › GST & export incentives shows output tax and input credit for each GSTIN. Credit in Kerala cannot pay tax in Maharashtra.',
      nav: { module: 'fico', tab: 'gst', target: 'fi-gst' },
    });

  return out.sort((a, b) => a.priority - b.priority);
}

/** Hints not snoozed by the student */
export function activeHints(s: SimState): CoachHint[] {
  const snoozed = s.tutorial.snoozed ?? {};
  return coachHints(s).filter((h) => (snoozed[h.id] ?? -1) < s.day);
}

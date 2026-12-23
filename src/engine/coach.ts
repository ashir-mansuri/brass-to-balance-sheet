// Indirect hints ("your team asks"). Each hint is triggered by the
// situation in the game. It opens with a guiding question from a
// colleague; the student can ask for a clue, and only then for the
// place to look. Hints never prescribe the decision itself.
import { HUB_IDS, HUBS, MATERIALS, PRODUCTS, REGIONS, VENDORS } from '../data/masterData';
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
      ask: 'The quarter is over and the clock has stopped. What do we have to do before we can close the books?',
      clue: 'Click “Close Q” in the bar at the bottom. Each step has a preview of what it will post. If a supplier invoice is still blocked, its GR/IR balance stays open.',
      nav: { module: 'overview', target: 'close' },
    });

  // a customer or supplier is waiting for a reply
  for (const msg of (s.inbox ?? []).filter((m) => m.status === 'open' && m.deadline !== undefined && m.deadline - s.day <= 2)) {
    const money = ['deduction', 'payExtension', 'earlyPay', 'msmeReminder'].includes(msg.kind);
    out.push({
      id: `msg-${msg.id}`, who: money ? 'fico' : msg.from.party === 'supplier' ? 'mm' : 'sd', priority: 1,
      ask: `${msg.from.org} is still waiting for our answer to “${msg.subject}”. What would each reply cost us?`,
      clue: `Open Messages in the top bar. The note under the message has the figures. If we don’t answer by ${msg.deadline! <= s.day ? 'today' : 'the deadline'}, the default reply is used and we lose a little goodwill.`,
      nav: { module: 'overview', target: 'messages' },
    });
  }

  // urgent customer request waiting for an answer
  const offer = s.offers.find((o) => o.status === 'pending');

  if (offer) {
    const r = REGIONS[offer.region];
    out.push({
      id: `offer-${offer.id}`, who: 'sd', priority: 1,
      ask: `${r.customer} wants ${num(offer.qty)} ${PRODUCTS[offer.productId].short}s within ${offer.dueInDays} days, at a higher price. Can we make them in time, and will they pay?`,
      clue: 'Check finished goods and parts in Production › MRP, the free hours at the plant, and the customer’s limit in Sales › Credit management. Saying yes and then delivering late costs more than declining.',
      nav: { module: 'sd', tab: 'requests', target: 'sd-requests' },
    });
  }

  // cash close to the usable bank limit
  const limit = creditLimit(s);

  if (s.balances.CASH < 0 && limit > 0 && -s.balances.CASH > 0.75 * limit)
    out.push({
      id: 'cash-limit', who: 'fico', priority: 1,
      ask: `We are using ${Math.round((-s.balances.CASH / limit) * 100)} % of what the bank will lend us today. Which payments are due next, and what can we collect before then?`,
      clue: 'Look at Finance › Cash flow. The bank counts only stock we have paid for and receivables under 90 days. Large purchase orders, advances and long customer terms reduce what is left.',
      nav: { module: 'fico', tab: 'cash', target: 'fi-credit' },
    });

  // finished goods about to run out
  for (const p of m.products) {
    if (s.day < 1 || p.perDay <= 0 || p.cover >= 3) continue;
    const hub = plantFor[p.product];
    out.push({
      id: `fg-${p.product}`, who: plantHead(hub), priority: 1,
      ask: `Customers want about ${num(p.perDay)} ${PRODUCTS[p.product].short}s a day, and what we have and are building covers ${p.cover < 1 ? 'less than a day' : `${p.cover.toFixed(1)} days`}. What should we build next, and do we have the parts?`,
      clue: 'Production › MRP & demand forecast shows how much is needed. A production order can use only the parts at its own plant, so check those before you release it.',
      nav: { module: 'pp', tab: 'mrp', target: 'pp-mrp' },
    });
  }

  // components running out without enough on order
  for (const x of m.materials) {
    if (x.usagePerDay <= 0 || x.coverOnHand >= 7 || x.cover >= 10) continue;
    out.push({
      id: `parts-${x.material}`, who: 'mm', priority: 1,
      ask: `How many days will our ${MATERIALS[x.material].name}s last, and how long does it take to get more?`,
      clue: 'Materials › Stock & reorder points shows what is in stock and on order. Indian suppliers need 4 to 7 days, imports 20 to 34 days.',
      nav: { module: 'mm', tab: 'stock', target: 'mm-stock' },
    });
  }

  // orders past their promised date
  const late = s.salesOrders.filter((o) => o.status === 'open' && !o.creditBlock && o.dueDay < s.day);

  if (late.length >= 3)
    out.push({
      id: 'late-orders', who: 'sd', priority: 1,
      ask: `${late.length} orders are past the date we promised. What are they waiting for?`,
      clue: 'Look at the status in Sales › Open orders. If there is no stock, go to Production or Materials. If the order is blocked, go to Credit management. We pay a penalty for every late day.',
      nav: { module: 'sd', tab: 'orders', target: 'sd-orders' },
    });

  // credit-blocked orders
  for (const c of creditView(s)) {
    if (!c.blockedCount) continue;
    const r = REGIONS[c.region];
    out.push({
      id: `credit-${c.region}`, who: 'sd', priority: 2,
      ask: `${r.customer} has blocked orders. How much do they owe us already, and are we willing to let it go higher?`,
      clue: 'Sales › Credit management shows their unpaid invoices and open orders against the limit. You can release the order, raise the limit or wait until they pay.',
      nav: { module: 'sd', tab: 'credit', target: 'sd-credit' },
    });
  }

  // blocked supplier invoice
  const blocked = s.pos.find((p) => p.invoice?.status === 'blocked');

  if (blocked)
    out.push({
      id: `invoice-${blocked.id}`, who: 'mm', priority: 2,
      ask: `Invoice ${blocked.invoice!.doc} from ${VENDORS[blocked.vendorId].name} is blocked because it does not match our order. What is wrong with it, and is it worth asking them to correct it?`,
      clue: 'Materials › Invoice verification shows the purchase order, the goods receipt and the invoice together. We don’t pay an invoice while it is blocked, but an MSME supplier still has to be paid within 45 days.',
      nav: { module: 'mm', tab: 'miro', target: 'mm-miro' },
    });

  // MSME supplier overdue
  const msme = s.apItems.find((i) => i.status === 'open' && i.msme && !i.blocked && nextBankDay(i.dueDay) < s.day);

  if (msme)
    out.push({
      id: `msme-${msme.id}`, who: 'fico', priority: 2,
      ask: `${msme.partner} is an MSME, and we are ${s.day - nextBankDay(msme.dueDay)} days late paying them ${inrShort(msme.bookedINR)}. Do you know what the law says about that?`,
      clue: 'MSME suppliers are marked in Finance › AR / AP aging. Late payment costs interest at three times the RBI Bank Rate, compounded monthly, and we can’t deduct the amount for tax until we pay it.',
      nav: { module: 'fico', tab: 'aging', target: 'fi-ap' },
    });

  // plants with almost no released work
  if (isWorkingDay(s.day) && s.day >= 2)
    for (const hub of HUB_IDS) {
      const cv = capacityView(s, hub);

      if (cv.daysOfLoad >= 0.5) continue;
      out.push({
        id: `idle-${hub}`, who: plantHead(hub), priority: 2,
        ask: `My team in ${cityOf(hub)} has less than half a day of work. Is there nothing to build, or are we missing parts?`,
        clue: 'We pay the workers anyway, and it goes to the P&L as idle labour. Production › Production orders & capacity shows the work at each plant, and MRP shows the parts.',
        nav: { module: 'pp', tab: 'prod', target: 'pp-create' },
      });
    }

  // overtime almost used up
  for (const hub of HUB_IDS) {
    const cv = capacityView(s, hub);

    if (!s.settings.overtime[hub] || cv.otLeft > cv.otCap * 0.2) continue;
    out.push({
      id: `ot-${hub}`, who: plantHead(hub), priority: 2,
      ask: `We have used most of this quarter’s overtime in ${cityOf(hub)}. What do we do when it runs out?`,
      clue: 'The law allows 144 overtime hours per worker per quarter. Production › Production orders & capacity shows what is left. Maybe the other plant can take some of the work.',
      nav: { module: 'pp', tab: 'prod' },
    });
  }

  // large unhedged foreign-currency exposure
  if (s.day > 14)
    for (const c of (['EUR', 'USD'] satisfies FxCurrency[])) {
      const e = fxExposure(s, c);
      const gross = (e.ar + e.backlog) * s.fx[c];

      if (gross < 40_00_000 || e.hedgeRatio >= 0.2) continue;
      out.push({
        id: `fx-${c}`, who: 'fico', priority: 2,
        ask: `About ${inrShort(gross)} of ${c} receivables and orders are not hedged. What would we lose if the rupee went up by 2 % tomorrow?`,
        clue: 'Treasury & FX shows the exposure and today’s forward rates. A forward fixes the rate for the amount you choose. The rest can still go up or down.',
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
        ask: `Deccan and Kovai would give us about ${inrShort(potential)} off if we paid within 10 days. Is that worth more than the interest on our cash credit?`,
        clue: 'You get 1.5–2 % for paying 20 days early. Work out what that is per year and compare it with the cash-credit rate in Finance › Cash flow. You can change the payment run on the same screen.',
        nav: { module: 'fico', tab: 'cash', target: 'fi-f110' },
      });
  }

  // warehouse over capacity
  for (const hub of HUB_IDS) {
    const units = hubUnits(s, hub);

    if (units <= HUBS[hub].storageUnits) continue;
    out.push({
      id: `overflow-${hub}`, who: plantHead(hub), priority: 2,
      ask: `The store in ${cityOf(hub)} is full and we are renting space outside. Do we need all this stock now?`,
      clue: 'Production › Warehouses & transfers shows how full each plant is. You can order smaller lots or move some stock to the other plant.',
      nav: { module: 'pp', tab: 'wh', target: 'pp-wh' },
    });
  }

  // too much stock of one part
  for (const x of m.materials) {
    if (x.usagePerDay <= 0 || x.coverOnHand < 45 || s.day < 10) continue;
    out.push({
      id: `excess-${x.material}`, who: 'mm', priority: 3,
      ask: `We hold about ${Math.round(x.coverOnHand)} days of ${MATERIALS[x.material].name}s. Do we really need that much?`,
      clue: 'Holding stock costs about 14 % of its value a year, and the cash is tied up. Check the reorder rules and open purchase orders in Materials before you order more.',
      nav: { module: 'mm', tab: 'stock', target: 'mm-rop' },
    });
  }

  // GST return coming up
  const dom = dayOfMonth(s.day);

  if (s.day > 10 && dom >= 15 && dom <= 19)
    out.push({
      id: `gst-${Math.floor(s.day / 28)}`, who: 'fico', priority: 3,
      ask: 'GSTR-3B is due on the 20th for both states. Do we have enough credit, or do we have to pay in cash?',
      clue: 'Finance › GST & export incentives shows output tax and input credit for each state. Credit in Kerala can’t be used for tax in Maharashtra.',
      nav: { module: 'fico', tab: 'gst', target: 'fi-gst' },
    });

  return out.sort((a, b) => a.priority - b.priority);
}

/** Hints not snoozed by the student */
export function activeHints(s: SimState): CoachHint[] {
  const snoozed = s.tutorial.snoozed ?? {};

  return coachHints(s).filter((h) => (snoozed[h.id] ?? -1) < s.day);
}

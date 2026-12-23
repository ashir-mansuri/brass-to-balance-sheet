// Player actions (the reducer). Every decision is validated, posted
// to the ledger where it has an accounting effect, and written to
// the decision log that students submit to faculty.
import {
  EXPEDITE_DOM_FIXED,
  EXPEDITE_DOM_PER_UNIT,
  EXPEDITE_IMPORT_FIXED,
  FWD_BANK_FEE,
  HUBS,
  MATERIALS,
  OT_HOURS_PER_WORKER_DAY,
  OT_RATE,
  PRODUCTS,
  REGIONS,
  STO_DAYS,
  STO_FIXED,
  STO_PER_UNIT,
  TOTAL_DAYS,
  VENDORS,
} from '../data/masterData';
import { FX_MARGIN, SCRIP_SALE_DISCOUNT } from '../data/masterData';
import { inrShort, money, num, pct } from '../lib/format';
import { forwardRate, isProduct, isWorkingDay, nextWorkingDay, quarterOf, stoDelay, termOf } from './calc';
import { addItc, addOutput, HEADS, REGS, sumHeads } from './gst';
import { createInitialState } from './initialState';
import { JE, post } from './ledger';
import { CLOSE_STEPS, closeAll, runCloseStep } from './closing';
import { addSalesOrder, allocate, closeOrder, createPurchaseOrder, creditExposure, logDecision, orderValueINR, shipOrder, toast, tryRelease } from './ops';
import { acceptInvoice, requestCreditMemo } from './p2p';
import { replyMessage } from './partners';
import { Rng } from './rng';
import { fxExposure } from './selectors';
import { advance } from './tick';
import type { CloseTask, FxCurrency, HubId, ItemId, MarketMode, MaterialId, PriorityRule, ProductId, ProductionOrder, RegionId, ReorderRule, SalesOrder, SimState } from './types';

export type Action =
  | { type: 'TICK'; days?: number }
  | { type: 'CREATE_PO'; vendorId: string; materialId: MaterialId; qty: number; hub: HubId }
  | { type: 'EXPEDITE_PO'; poId: string }
  | { type: 'CREATE_PROD'; productId: ProductId; hub: HubId; qty: number }
  | { type: 'CANCEL_PROD'; id: string }
  | { type: 'SET_OVERTIME'; hub: HubId; on: boolean }
  | { type: 'CREATE_STO'; itemId: ItemId; from: HubId; to: HubId; qty: number }
  | { type: 'SET_PRICE'; region: RegionId; productId: ProductId; index: number }
  | { type: 'SET_TERMS'; region: RegionId; termId: string }
  | { type: 'SET_PRIORITY'; rule: PriorityRule }
  | { type: 'SET_PARTIAL'; on: boolean }
  | { type: 'SHIP_NOW'; soId: string }
  | { type: 'CANCEL_SO'; soId: string }
  | { type: 'RESPOND_OFFER'; offerId: string; accept: boolean }
  | { type: 'BOOK_FORWARD'; currency: FxCurrency; direction: 'sell' | 'buy'; amountFC: number; tenor: number }
  | { type: 'CLAIM_GST_REFUND' }
  | { type: 'SET_EEFC'; currency: FxCurrency; share: number }
  | { type: 'CONVERT_EEFC'; currency: FxCurrency; amountFC: number }
  | { type: 'SELL_SCRIPS' }
  | { type: 'SET_REORDER'; materialId: MaterialId; rule: ReorderRule }
  | { type: 'REQUEST_CREDIT_MEMO'; poId: string }
  | { type: 'ACCEPT_INVOICE'; poId: string }
  | { type: 'SET_PAYMENT_STRATEGY'; strategy: 'DUE' | 'DISCOUNT' }
  | { type: 'RELEASE_CREDIT'; soId?: string; region?: RegionId }
  | { type: 'SET_CREDIT_LIMIT'; region: RegionId; limit: number }
  | { type: 'CLOSE_STEP'; step: CloseTask }
  | { type: 'CLOSE_ALL' }
  | { type: 'SET_STUDENT'; student: SimState['student'] }
  | { type: 'DISMISS_DEBRIEF' }
  | { type: 'TUTORIAL'; enabled: boolean }
  | { type: 'VISIT'; key: string }
  | { type: 'CLEAR_TOAST' }
  | { type: 'RESET'; seed: number; marketMode?: MarketMode }
  | { type: 'BRIEFED' }
  | { type: 'TRAINING_READ'; lesson: string }
  | { type: 'TRAINING_ATTEMPT'; score: number; of: number; pass: number; at: string }
  | { type: 'GUIDE_SKIP'; id: string; skip: boolean }
  | { type: 'HINT_SNOOZE'; id: string; days: number }
  | { type: 'HINT_CLUE'; id: string }
  | { type: 'REPLY_MESSAGE'; id: string; choice: string }
  | { type: 'READ_MESSAGE'; id: string }
  | { type: 'LOAD'; state: SimState };

export const PRIORITY_LABEL: Record<PriorityRule, string> = {
  EDD: 'Earliest due date first',
  EXPORT_FIRST: 'Export orders first',
  DOMESTIC_FIRST: 'Domestic orders first',
  MARGIN: 'Highest unit margin first',
};

export function reducer(state: SimState, action: Action): SimState {
  switch (action.type) {
    case 'TICK':
      return state.closing ? state : advance(state, action.days ?? 1);
    case 'RESET': {
      const s = createInitialState(action.seed, action.marketMode ?? state.marketMode ?? 'SIM');
      s.student = state.student;
      s.tutorial = { enabled: state.tutorial.enabled, visited: [] };
      s.briefed = state.briefed;
      s.training = state.training;

      return s;
    }

    case 'BRIEFED': {
      return state.briefed ? state : { ...state, briefed: true };
    }

    case 'TRAINING_READ': {
      const t = state.training ?? { read: [], attempts: 0, best: 0, of: 0 };

      return t.read.includes(action.lesson) ? state : { ...state, training: { ...t, read: [...t.read, action.lesson] } };
    }

    case 'TRAINING_ATTEMPT': {
      const t = state.training ?? { read: [], attempts: 0, best: 0, of: 0 };
      const passedAt = t.passedAt ?? (action.score >= action.pass ? action.at : undefined);

      return { ...state, training: { ...t, attempts: t.attempts + 1, best: Math.max(t.best, action.score), of: action.of, last: action.score, passedAt } };
    }

    case 'GUIDE_SKIP': {
      const sk = new Set(state.tutorial.skipped ?? []);

      if (action.skip) sk.add(action.id);
      else sk.delete(action.id);

      return { ...state, tutorial: { ...state.tutorial, skipped: [...sk] } };
    }

    case 'HINT_SNOOZE':
      return { ...state, tutorial: { ...state.tutorial, snoozed: { ...(state.tutorial.snoozed ?? {}), [action.id]: state.day + action.days } } };
    case 'READ_MESSAGE': {
      const m = state.inbox.find((x) => x.id === action.id);

      if (!m || m.read) return state;

      return { ...state, inbox: state.inbox.map((x) => (x.id === action.id ? { ...x, read: true } : x)) };
    }

    case 'HINT_CLUE': {
      return { ...state, tutorial: { ...state.tutorial, clues: (state.tutorial.clues ?? 0) + 1 } };
    }

    case 'LOAD':
      return action.state;
    case 'VISIT':
      return state.tutorial.visited.includes(action.key) ? state : { ...state, tutorial: { ...state.tutorial, visited: [...state.tutorial.visited, action.key] } };
    case 'CLEAR_TOAST':
      return state.toast ? { ...state, toast: null } : state;
    case 'SET_STUDENT':
      return { ...state, student: { ...action.student } };
    case 'TUTORIAL':
      return { ...state, tutorial: { ...state.tutorial, enabled: action.enabled } };
    case 'DISMISS_DEBRIEF':
      return { ...state, pendingDebrief: null };
    default: {
      const s = structuredClone(state);
      apply(s, new Rng(s), action);

      return s;
    }
  }
}

function fail(s: SimState, msg: string) {
  toast(s, 'error', msg);
}

/** While the closing cockpit is open only closing work, invoice resolution and settings are allowed */
const CLOSING_OK = new Set<Action['type']>([
  'CLOSE_STEP', 'CLOSE_ALL', 'REQUEST_CREDIT_MEMO', 'ACCEPT_INVOICE', 'SET_PAYMENT_STRATEGY', 'SET_CREDIT_LIMIT', 'RELEASE_CREDIT',
  'SET_PRICE', 'SET_TERMS', 'SET_PRIORITY', 'SET_PARTIAL', 'SET_OVERTIME', 'SET_REORDER', 'SET_EEFC',
]);

function apply(s: SimState, rng: Rng, a: Action) {
  if (s.finished && !['SET_STUDENT'].includes(a.type)) return fail(s, 'The fiscal year is closed. Reset the game to play again.');

  if (s.closing && !CLOSING_OK.has(a.type)) return fail(s, 'The period-end close is open. Finish the closing steps first.');

  switch (a.type) {
    case 'REPLY_MESSAGE': {
      const msg = s.inbox.find((m) => m.id === a.id);
      const err = replyMessage(s, rng, a.id, a.choice);

      if (err) return fail(s, err);

      if (msg) {
        msg.read = true;
        toast(s, msg.outcomeTone === 'positive' ? 'success' : 'info', msg.outcome ?? 'Reply sent');
      }

      return;
    }

    case 'REQUEST_CREDIT_MEMO': {
      const po = s.pos.find((p) => p.id === a.poId);
      const inv = po?.invoice;

      if (!po || !inv || inv.status !== 'blocked') return fail(s, 'This invoice is not blocked');

      if (inv.creditRejected) return fail(s, `${VENDORS[po.vendorId].name} has already refused a credit memo`);
      requestCreditMemo(s, rng, po);
      logDecision(s, 'mm', 'Request vendor credit memo', `Invoice ${inv.doc} (${VENDORS[po.vendorId].name}, PO ${po.id}): ${inv.reason}. Expected in ${inv.creditDue! - s.day} days`);
      toast(s, 'info', `Credit memo requested from ${VENDORS[po.vendorId].name}. The invoice stays blocked until it arrives.`);

      return;
    }

    case 'ACCEPT_INVOICE': {
      const po = s.pos.find((p) => p.id === a.poId);
      const inv = po?.invoice;

      if (!po || !inv || (inv.status !== 'blocked' && inv.status !== 'creditRequested')) return fail(s, 'This invoice is not blocked');
      acceptInvoice(s, po);
      logDecision(s, 'mm', 'Release blocked invoice (MRBR)', `Invoice ${inv.doc} (${VENDORS[po.vendorId].name}, PO ${po.id}) accepted as billed: ${inv.reason}`);
      toast(s, 'success', `Invoice ${inv.doc} released for payment`);

      return;
    }

    case 'SET_PAYMENT_STRATEGY':
      s.settings.paymentStrategy = a.strategy;
      logDecision(s, 'fico', 'Payment run strategy (F110)', a.strategy === 'DISCOUNT' ? 'Pay early to take cash discounts' : 'Pay on the net due date', 'f110');
      toast(s, 'success', a.strategy === 'DISCOUNT' ? 'F110 will pay discount invoices on the last discount day' : 'F110 will pay invoices on their net due date');

      return;
    case 'RELEASE_CREDIT': {
      if (a.region) {
        const list = s.salesOrders.filter((x) => x.status === 'open' && x.creditBlock && x.region === a.region);

        if (!list.length) return fail(s, 'No blocked orders for this customer');
        const value = list.reduce((t, o) => t + orderValueINR(s, o), 0);

        for (const o of list) {
          o.creditBlock = false;
          o.creditReleased = true;
        }

        s.stats.creditReleasesManual += list.length;
        logDecision(s, 'sd', 'Mass release of credit-blocked orders (UKM_CASE)', `${list.length} orders for ${REGIONS[a.region].customer}, ${inrShort(value)}; exposure now ${inrShort(creditExposure(s, a.region))} vs limit ${inrShort(s.settings.creditLimit[a.region])}`);
        toast(s, 'success', `${list.length} order${list.length > 1 ? 's' : ''} released for ${REGIONS[a.region].customer}`);

        return;
      }

      const o = s.salesOrders.find((x) => x.id === a.soId);

      if (!o || o.status !== 'open' || !o.creditBlock) return fail(s, 'Order is not credit-blocked');
      const over = creditExposure(s, o.region) + orderValueINR(s, o) - s.settings.creditLimit[o.region];
      o.creditBlock = false;
      o.creditReleased = true;
      s.stats.creditReleasesManual++;
      logDecision(s, 'sd', 'Release credit-blocked order (UKM_CASE)', `SO ${o.id} for ${REGIONS[o.region].customer}: ${inrShort(orderValueINR(s, o))}, ${over > 0 ? `${inrShort(over)} above the limit` : 'within the limit'}`);
      toast(s, 'success', `SO ${o.id} released. It ships when there is stock.`);

      return;
    }

    case 'SET_CREDIT_LIMIT': {
      const limit = Math.round(a.limit);

      if (!Number.isFinite(limit) || limit < 10_00_000 || limit > 5_00_00_000) return fail(s, 'Credit limit must be between ₹10 L and ₹5 Cr');
      const old = s.settings.creditLimit[a.region];
      s.settings.creditLimit[a.region] = limit;
      logDecision(s, 'sd', 'Change customer credit limit (UKM_BP)', `${REGIONS[a.region].customer}: ${inrShort(old)} → ${inrShort(limit)}`, `fd32-${a.region}`);
      toast(s, 'success', `Credit limit for ${REGIONS[a.region].customer} set to ${inrShort(limit)}`);

      return;
    }

    case 'CLOSE_STEP': {
      const err = runCloseStep(s, a.step);

      if (err) return fail(s, err);
      const st = CLOSE_STEPS.find((c) => c.id === a.step)!;
      logDecision(s, 'fico', `Period-end close: ${st.tcode}`, st.title);

      if (a.step !== 'TB') toast(s, 'success', `${st.tcode} posted`);

      return;
    }

    case 'CLOSE_ALL':
      closeAll(s);

      return;
    case 'CREATE_PO': {
      const res = createPurchaseOrder(s, rng, a);

      if (!res.ok) return fail(s, res.error);
      const v = VENDORS[a.vendorId];
      logDecision(s, 'mm', 'Create purchase order', `${res.po.id}: ${num(res.po.qty)} ${MATERIALS[a.materialId].name} from ${v.name} @ ${money(res.po.unitPrice, v.currency)} → ${HUBS[a.hub].name}; promised day ${res.po.promisedEta}${res.po.advanceINR ? `; advance ${inrShort(res.po.advanceINR)}` : ''}`);
      toast(s, 'success', `PO ${res.po.id} placed with ${v.name}. It should arrive around day ${res.po.promisedEta}.`);

      return;
    }

    case 'EXPEDITE_PO': {
      const po = s.pos.find((p) => p.id === a.poId);

      if (!po || po.status !== 'open') return fail(s, 'PO not found or already received');

      if (po.expedited) return fail(s, 'This PO has already been expedited');
      const v = VENDORS[po.vendorId];
      const remaining = po.eta - s.day;
      let cost: number;
      let newEta: number;

      if (v.type === 'import') {
        if (remaining <= 4) return fail(s, 'It arrives within 4 days anyway, so air freight would not help');
        cost = po.qty * MATERIALS[po.materialId].airFreight + EXPEDITE_IMPORT_FIXED;
        newEta = s.day + 4;
      } else {
        if (remaining <= 1) return fail(s, 'Arrives tomorrow already');
        cost = po.qty * EXPEDITE_DOM_PER_UNIT + EXPEDITE_DOM_FIXED;
        newEta = Math.max(s.day + 1, po.eta - 2);
      }

      post(s, new JE(`Expedite PO ${po.id} (${v.type === 'import' ? 'air freight' : 'express truck'})`, po.id).dr('EXPEDITE', cost).cr('CASH', cost, 'opex'));
      po.eta = newEta;
      po.promisedEta = newEta;
      po.expedited = true;
      po.delayNotified = true;
      s.stats.expediteCost += cost;
      s.stats.expeditedPOs++;
      logDecision(s, 'mm', 'Expedite purchase order', `${po.id} → arrives day ${newEta}, cost ${inrShort(cost)}`);
      toast(s, 'success', `PO ${po.id} expedited. It now arrives on day ${newEta}.`);

      return;
    }

    case 'CREATE_PROD': {
      const qty = Math.round(a.qty);

      if (!Number.isFinite(qty) || qty < 10 || qty > 6000) return fail(s, 'Batch size must be between 10 and 6,000 units');

      if (s.day >= TOTAL_DAYS) return fail(s, 'The fiscal year has ended');

      const o: ProductionOrder = {
        id: String(1_000_000 + ++s.counters.prod), day: s.day, productId: a.productId, hub: a.hub, qty,
        status: 'waiting', hoursApplied: 0, unitsDone: 0, wipValue: 0,
      };

      s.prodOrders.push(o);
      s.stats.prodOrders++;
      const released = tryRelease(s, o);
      const p = PRODUCTS[a.productId];
      logDecision(s, 'pp', 'Create production order', `${o.id}: ${num(qty)} × ${p.short} at ${HUBS[a.hub].name} (${num(qty * p.hours)} labour h)${released ? ', released' : ', waiting for components'}`);

      if (released) toast(s, 'success', `Production order ${o.id} released at ${HUBS[a.hub].name}`);
      else {
        const short = p.bom
          .filter((b) => s.inventory[a.hub][b.material] < b.qty * qty)
          .map((b) => `${MATERIALS[b.material].name} (need ${num(b.qty * qty)}, have ${num(s.inventory[a.hub][b.material])})`)
          .join(', ');

        toast(s, 'info', `Order ${o.id} is waiting for components at ${HUBS[a.hub].name}: ${short}. It releases automatically when stock arrives.`);
      }

      return;
    }

    case 'CANCEL_PROD': {
      const o = s.prodOrders.find((x) => x.id === a.id);

      if (!o || o.status !== 'waiting') return fail(s, 'Only orders still waiting for components can be cancelled');
      s.prodOrders = s.prodOrders.filter((x) => x.id !== a.id);
      logDecision(s, 'pp', 'Cancel production order', `${o.id}: ${num(o.qty)} × ${PRODUCTS[o.productId].short}`);
      toast(s, 'info', `Production order ${o.id} cancelled`);

      return;
    }

    case 'SET_OVERTIME': {
      s.settings.overtime[a.hub] = a.on;
      logDecision(s, 'pp', a.on ? 'Overtime ON' : 'Overtime OFF', `${HUBS[a.hub].name}: ${a.on ? `up to ${OT_HOURS_PER_WORKER_DAY} h per worker a day at ₹${OT_RATE}/h` : 'regular shifts only'}`, `ot-${a.hub}`);
      toast(s, 'info', `Overtime ${a.on ? 'enabled' : 'disabled'} at ${HUBS[a.hub].name}`);

      return;
    }

    case 'CREATE_STO': {
      const qty = Math.round(a.qty);

      if (a.from === a.to) return fail(s, 'Choose two different hubs');

      if (!Number.isFinite(qty) || qty <= 0) return fail(s, 'Enter a quantity');

      if (s.inventory[a.from][a.itemId] < qty) return fail(s, `Only ${num(s.inventory[a.from][a.itemId])} available at ${HUBS[a.from].name}`);

      if (!isWorkingDay(s.day)) return fail(s, 'Trucks don’t leave on Sundays and holidays. Try again on the next working day.');
      s.inventory[a.from][a.itemId] -= qty;
      const eta = s.day + STO_DAYS + stoDelay(s);
      const id = `47${String(++s.counters.sto).padStart(8, '0')}`;
      s.transfers.push({ id, day: s.day, itemId: a.itemId, from: a.from, to: a.to, qty, eta, status: 'transit' });
      const cost = STO_FIXED + qty * STO_PER_UNIT[isProduct(a.itemId) ? 'FG' : 'RM'];
      // Kochi (Kerala) and Pune (Maharashtra) are distinct GST persons: the transfer is an inter-state supply with IGST
      const taxable = Math.round(qty * s.map[a.itemId] * 100) / 100;
      const igst = Math.round(taxable * 0.18 * 100) / 100;
      addOutput(s, HUBS[a.from].state, { IGST: igst, CGST: 0, SGST: 0 });
      addItc(s, HUBS[a.to].state, { IGST: igst, CGST: 0, SGST: 0 });
      post(
        s,
        new JE(`Stock transfer ${id}: ${num(qty)} ${a.itemId} ${HUBS[a.from].city.split(',')[0]} → ${HUBS[a.to].city.split(',')[0]} (IGST ${num(igst)} on branch transfer)`, id)
          .dr('STO', cost)
          .cr('CASH', cost, 'opex')
          .dr('GST_ITC', igst)
          .cr('GST_OUT', igst),
      );
      s.stats.stoCost += cost;
      logDecision(s, 'pp', 'Stock transfer order', `${id}: ${num(qty)} ${a.itemId} ${a.from} → ${a.to}, arrives day ${eta}, freight ${inrShort(cost)}, IGST ${inrShort(igst)} (credit in receiving state)`);
      toast(s, 'success', `Transfer ${id} is on its way and arrives on day ${eta}.`);

      return;
    }

    case 'SET_PRICE': {
      const idx = Math.round(Math.max(0.8, Math.min(1.25, a.index)) * 1000) / 1000;
      s.settings.price[a.region][a.productId] = idx;
      const r = REGIONS[a.region];
      logDecision(s, 'sd', 'Change price', `${r.short} · ${PRODUCTS[a.productId].short}: ${pct(idx - 1, 1)} vs list → ${money(r.listPrice[a.productId] * idx, r.currency)}`, `price-${a.region}-${a.productId}`);

      return;
    }

    case 'SET_TERMS': {
      s.settings.terms[a.region] = a.termId;
      const t = termOf(a.region, a.termId);
      logDecision(s, 'sd', 'Change credit terms', `${REGIONS[a.region].short}: ${t.label} (${t.note})`, `terms-${a.region}`);
      toast(s, 'info', `${REGIONS[a.region].short} credit terms → ${t.label} (applies to new orders)`);

      return;
    }

    case 'SET_PRIORITY':
      s.settings.priority = a.rule;
      logDecision(s, 'sd', 'Change delivery priority rule', PRIORITY_LABEL[a.rule], 'priority');

      return;
    case 'SET_PARTIAL':
      s.settings.partial = a.on;
      logDecision(s, 'sd', 'Partial deliveries', a.on ? 'Allowed' : 'Ship complete only', 'partial');

      return;
    case 'SHIP_NOW': {
      const o = s.salesOrders.find((x) => x.id === a.soId);

      if (!o || o.status !== 'open') return fail(s, 'Order not open');

      if (o.creditBlock) return fail(s, `SO ${o.id} is on credit block. Release it first (UKM_CASE).`);

      if (!isWorkingDay(s.day)) return fail(s, 'No dispatches on Sundays / national holidays');
      const alloc = allocate(s, o, true);

      if (!alloc.length) return fail(s, `No ${PRODUCTS[o.productId].short} stock at either hub`);
      const q = alloc.reduce((x, y) => x + y.qty, 0);
      shipOrder(s, rng, o, alloc);
      logDecision(s, 'sd', 'Manual delivery', `SO ${o.id}: shipped ${num(q)} × ${PRODUCTS[o.productId].short} to ${REGIONS[o.region].customer}`);
      toast(s, 'success', `Shipped ${num(q)} units on SO ${o.id}`);

      return;
    }

    case 'CANCEL_SO': {
      const o = s.salesOrders.find((x) => x.id === a.soId);

      if (!o || o.status !== 'open') return fail(s, 'Order not open');
      const remaining = o.qty - o.shipped;
      s.stats.lostUnits += remaining;
      s.stats.lostRevenue += remaining * o.priceFC * (o.currency === 'INR' ? 1 : s.fx[o.currency]);
      closeOrder(s, o, true);
      logDecision(s, 'sd', 'Reject / cancel sales order', `SO ${o.id}: ${num(remaining)} × ${PRODUCTS[o.productId].short} for ${REGIONS[o.region].customer}`);
      toast(s, 'info', `SO ${o.id} cancelled. Your reputation with the customer went down.`);

      return;
    }

    case 'RESPOND_OFFER': {
      const of = s.offers.find((x) => x.id === a.offerId);

      if (!of || of.status !== 'pending') return fail(s, 'Request no longer open');
      const r = REGIONS[of.region];

      if (a.accept) {
        const so: SalesOrder = {
          id: String(10_000_000 + ++s.counters.so), day: s.day, region: of.region, productId: of.productId, qty: of.qty,
          shipped: 0, shippedOnTime: 0, dueDay: nextWorkingDay(s.day + of.dueInDays), priceFC: of.priceFC, currency: r.currency,
          termId: s.settings.terms[of.region], status: 'open', urgent: true, hub: r.primaryHub, revenueINR: 0, ldINR: 0, flow: [],
        };

        addSalesOrder(s, so);

        if (so.creditBlock) toast(s, 'error', `SO ${so.id} accepted but credit-blocked: ${r.customer} would exceed its credit limit. Release it in Sales → Credit management.`);
        of.status = 'accepted';
        of.soId = so.id;
        s.stats.offersAccepted++;
        s.reputation[of.region] = Math.min(100, s.reputation[of.region] + 1);
        logDecision(s, 'sd', 'Accept urgent customer request', `${of.id}: ${num(of.qty)} × ${PRODUCTS[of.productId].short} for ${r.customer} @ ${money(of.priceFC, r.currency)}, due day ${so.dueDay} (SO ${so.id})`);

        if (!so.creditBlock) toast(s, 'success', `Accepted. SO ${so.id} is due on day ${so.dueDay}. Plan production for it.`);
      } else {
        of.status = 'declined';
        s.stats.offersDeclined++;
        s.reputation[of.region] = Math.max(20, s.reputation[of.region] - 1);
        logDecision(s, 'sd', 'Decline urgent customer request', `${of.id}: ${num(of.qty)} × ${PRODUCTS[of.productId].short} for ${r.customer}`);
        toast(s, 'info', 'Request declined. Your reputation with the customer went down a little.');
      }

      return;
    }

    case 'BOOK_FORWARD': {
      const amt = Math.round(a.amountFC);

      if (!Number.isFinite(amt) || amt < 1000 || amt > 5_000_000) return fail(s, 'Forward amount must be between 1,000 and 50,00,000');

      if (![30, 60, 90].includes(a.tenor)) return fail(s, 'Tenor must be 30, 60 or 90 days');
      const ex = fxExposure(s, a.currency);
      const underlying = a.direction === 'sell' ? ex.ar + ex.backlog - ex.sold : ex.ap + ex.po - ex.bought;

      if (amt > underlying + 1)
        return fail(s, `FEMA rules: a forward must be backed by real business. Only ${a.currency} ${num(Math.max(0, underlying))} of ${a.direction === 'sell' ? 'receivables + order backlog' : 'payables + open import POs'} is unhedged`);
      const maturity = Math.min(TOTAL_DAYS, s.day + a.tenor);

      if (maturity <= s.day) return fail(s, 'Too late in the year to book a forward');
      const rate = forwardRate(s, a.currency, maturity - s.day);
      const id = `FWD-${String(++s.counters.fwd).padStart(3, '0')}`;
      s.forwards.push({ id, day: s.day, currency: a.currency, direction: a.direction, amountFC: amt, rate, maturity, carriedMTM: 0, status: 'open' });
      post(s, new JE(`Forward booking fee ${id}`, id).dr('BANK_CHG', FWD_BANK_FEE).cr('CASH', FWD_BANK_FEE, 'finance'));
      s.stats.forwardsBooked++;
      logDecision(s, 'fico', 'Book FX forward', `${id}: ${a.direction === 'sell' ? 'SELL' : 'BUY'} ${a.currency} ${num(amt)} @ ${rate} for day ${maturity} (spot ${s.fx[a.currency]})`);
      toast(s, 'success', `${id} booked: ${a.direction} ${a.currency} ${num(amt)} @ ₹${rate}`);

      return;
    }

    case 'CLAIM_GST_REFUND': {
      const q = quarterOf(s.day);

      if (s.gst.refundClaimedQuarter === q) return fail(s, 'Only one refund claim per quarter');
      const parts: string[] = [];
      let total = 0;

      for (const reg of REGS) {
        const t = s.stats.turnoverByReg[reg];
        const tot = t.export + t.domestic;

        if (t.export <= 0 || tot <= 0) continue;
        const ledger = s.gst.reg[reg].itc;
        const bal = sumHeads(ledger);
        const amount = Math.round(bal * (t.export / tot) * 100) / 100;

        if (amount < 10_000) continue;

        for (const h of HEADS) ledger[h] = Math.round((ledger[h] - (amount * ledger[h]) / bal) * 100) / 100;
        post(s, new JE(`GST refund claim RFD-01 (zero-rated exports under LUT) – ${reg === 'KL' ? 'Kerala' : 'Maharashtra'} Q${q}`, `RFD-${reg}-Q${q}`).dr('GST_REFUND', amount).cr('GST_ITC', amount));
        s.gst.refunds.push({ amount, day: s.day + 45, reg });
        total += amount;
        parts.push(`${reg === 'KL' ? 'Kerala' : 'Maharashtra'} ${inrShort(amount)} (export share ${pct(t.export / tot, 0)})`);
      }

      if (total <= 0) return fail(s, 'No registration has refundable ITC (needs export turnover this quarter and at least ₹10,000)');
      s.gst.refundClaimedQuarter = q;
      s.stats.gstRefundClaimed += total;
      logDecision(s, 'fico', 'File GST export refund', `RFD-01: ${parts.join('; ')}, refund expected on day ${s.day + 45}`);
      toast(s, 'success', `Refund claims filed for ${inrShort(total)}. The money should arrive in about 45 days.`);

      return;
    }

    case 'SET_EEFC': {
      const share = Math.max(0, Math.min(1, a.share));
      s.settings.eefcRetention[a.currency] = share;
      logDecision(s, 'fico', 'EEFC retention', `Keep ${Math.round(share * 100)} % of ${a.currency} export receipts in the EEFC account`, `eefc-${a.currency}`);
      toast(s, 'info', `${Math.round(share * 100)} % of future ${a.currency} receipts will stay in EEFC`);

      return;
    }

    case 'CONVERT_EEFC': {
      const bal = s.eefc[a.currency];
      const fc = Math.min(bal.fc, Math.max(0, a.amountFC));

      if (fc <= 0) return fail(s, `No ${a.currency} in the EEFC account`);
      const spot = s.fx[a.currency];
      const carry = fc >= bal.fc ? bal.bookedINR : Math.round(((bal.bookedINR * fc) / bal.fc) * 100) / 100;
      const gross = Math.round(fc * spot * 100) / 100;
      const margin = Math.round(gross * FX_MARGIN * 100) / 100;
      post(s, new JE(`Convert ${a.currency} ${num(fc)} from EEFC to INR @ ${spot}`, `EEFC-${s.day}`).dr('CASH', gross - margin, 'customers').dr('BANK_CHG', margin).cr('EEFC', carry).cr('FX_REAL', gross - carry));
      s.stats.fxRealised += gross - carry;
      s.stats.fxMargin += margin;
      bal.fc = Math.round((bal.fc - fc) * 100) / 100;
      bal.bookedINR = Math.round((bal.bookedINR - carry) * 100) / 100;

      if (bal.fc <= 0) {
        bal.fc = 0;
        bal.bookedINR = 0;
      }

      logDecision(s, 'fico', 'Convert EEFC balance', `${a.currency} ${num(fc)} sold to bank @ ${spot} → ${inrShort(gross - margin)}`);
      toast(s, 'success', `Converted ${a.currency} ${num(fc)} to ${inrShort(gross - margin)}`);

      return;
    }

    case 'SELL_SCRIPS': {
      const amt = s.incentives.scrips;

      if (amt < 1_000) return fail(s, 'No RoDTEP e-scrips to sell yet');
      const disc = Math.round(amt * SCRIP_SALE_DISCOUNT * 100) / 100;
      post(s, new JE(`Sale of RoDTEP e-scrips (face value ${num(amt)}) at ${Math.round((1 - SCRIP_SALE_DISCOUNT) * 100)} %`, `SCRIP-${s.day}`).dr('CASH', amt - disc, 'incentives').dr('BANK_CHG', disc).cr('EXP_INC_RCV', amt));
      s.incentives.scrips = 0;
      logDecision(s, 'fico', 'Sell RoDTEP e-scrips', `Face value ${inrShort(amt)} → cash ${inrShort(amt - disc)}`);
      toast(s, 'success', `E-scrips sold for ${inrShort(amt - disc)}`);

      return;
    }

    case 'SET_REORDER': {
      const v = VENDORS[a.rule.vendorId];

      if (!v || v.prices[a.materialId] === undefined) return fail(s, 'Vendor does not supply this material');

      if (a.rule.qty < v.moq) return fail(s, `Lot size below ${v.name}'s MOQ of ${num(v.moq)}`);
      s.settings.reorder[a.materialId] = { ...a.rule, rop: Math.max(0, Math.round(a.rule.rop)), qty: Math.round(a.rule.qty) };
      logDecision(
        s, 'mm', a.rule.enabled ? 'Reorder-point rule ON' : 'Reorder-point rule OFF',
        `${MATERIALS[a.materialId].name}: ROP ${num(a.rule.rop)}, lot ${num(a.rule.qty)}, ${v.name} → ${HUBS[a.rule.hub].name}`,
        `rop-${a.materialId}`,
      );
      toast(s, 'success', `Reorder rule for ${MATERIALS[a.materialId].name} saved`);

      return;
    }
  }
}

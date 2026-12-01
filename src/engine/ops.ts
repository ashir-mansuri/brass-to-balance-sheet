// Business transactions shared by the daily engine (tick.ts) and the
// player's actions (actions.ts). All functions mutate a draft state.
import { DRAWBACK_DAYS, GST_RATE, HUB_IDS, HUBS, MATERIALS, PRODUCTS, REGIONS, RODTEP_DAYS, TOTAL_DAYS, VENDORS } from '../data/masterData';
import {
  agreedExtraDays,
  creditLimit,
  effectiveReliability,
  fxOf,
  hubState,
  isProduct,
  isQuarterEnd,
  isVendorSlow,
  nextWorkingDay,
  payDelayAdd,
  paymentRunDay,
  quarterOf,
  reputationPayDelay,
  termOf,
  transitDelay,
  vendorPrice,
} from './calc';
import { addOutput, regOf, sumHeads, taxHeads } from './gst';
import { JE, post, r2 } from './ledger';
import type { Rng } from './rng';
import { payFC } from './treasury';
import type {
  Currency,
  DecisionEntry,
  FxCurrency,
  HubId,
  ItemId,
  MaterialId,
  ModuleId,
  NewsCategory,
  OpenItem,
  ProductionOrder,
  PurchaseOrder,
  RegionId,
  SalesOrder,
  Severity,
  SimState,
} from './types';

export const NEWS_CAP = 160;

export function addNews(s: SimState, headline: string, category: NewsCategory, severity: Severity, detail?: string) {
  s.news.push({ id: s.nextNews++, day: s.day, headline, detail, category, severity });
  if (s.news.length > NEWS_CAP) s.news.splice(0, s.news.length - NEWS_CAP);
}

export function toast(s: SimState, tone: 'success' | 'error' | 'info', text: string) {
  s.toast = { id: (s.toast?.id ?? 0) + 1, tone, text };
}

/** Decision log for faculty. Same mergeKey on the same day overwrites (e.g. price nudges). */
export function logDecision(s: SimState, module: ModuleId, action: string, detail: string, mergeKey?: string) {
  const last = s.decisions[s.decisions.length - 1] as (DecisionEntry & { mergeKey?: string }) | undefined;
  const entry: DecisionEntry & { mergeKey?: string } = {
    id: ++s.counters.decision,
    day: s.day,
    quarter: quarterOf(s.day > 0 && isQuarterEnd(s.day) ? s.day + 1 : s.day),
    module,
    action,
    detail,
    cash: s.balances.CASH,
    mergeKey,
  };
  if (mergeKey && last && last.mergeKey === mergeKey && last.day === s.day) {
    s.decisions[s.decisions.length - 1] = { ...entry, id: last.id };
    s.counters.decision--;
  } else s.decisions.push(entry);
}

// ── Stock helpers ────────────────────────────────────────────
export function onHand(s: SimState, item: ItemId, hub?: HubId): number {
  if (hub) return s.inventory[hub][item];
  return HUB_IDS.reduce((a, h) => a + s.inventory[h][item], 0);
}
export function inTransitSTO(s: SimState, item: ItemId): number {
  return s.transfers.filter((t) => t.status === 'transit' && t.itemId === item).reduce((a, t) => a + t.qty, 0);
}
/** Quantity carried in the ledger (hubs + stock in inter-hub transit) */
export function bookQty(s: SimState, item: ItemId): number {
  return onHand(s, item) + inTransitSTO(s, item);
}
export function onOrder(s: SimState, m: MaterialId): number {
  return s.pos.filter((p) => p.status === 'open' && p.materialId === m).reduce((a, p) => a + p.qty, 0);
}

// ── Open items ───────────────────────────────────────────────
export function addOpenItem(s: SimState, item: Omit<OpenItem, 'id' | 'status' | 'fcOpen'>) {
  const full: OpenItem = { ...item, id: `${item.kind}-${++s.counters.item}`, fcOpen: item.fcAmount, status: 'open' };
  (item.kind === 'AR' ? s.arItems : s.apItems).push(full);
  return full;
}

// ── Purchasing ───────────────────────────────────────────────
export interface PoArgs {
  vendorId: string;
  materialId: MaterialId;
  qty: number;
  hub: HubId;
}

export function createPurchaseOrder(s: SimState, rng: Rng, a: PoArgs, auto = false): { ok: true; po: PurchaseOrder } | { ok: false; error: string } {
  const v = VENDORS[a.vendorId];
  if (!v) return { ok: false, error: 'Unknown vendor' };
  if (v.prices[a.materialId] === undefined) return { ok: false, error: `${v.name} does not supply ${MATERIALS[a.materialId].name}` };
  const qty = Math.round(a.qty);
  if (!Number.isFinite(qty) || qty < v.moq) return { ok: false, error: `Minimum order quantity for ${v.name} is ${v.moq.toLocaleString('en-IN')}` };
  if (qty > 60_000) return { ok: false, error: 'Quantity too large for one PO (max 60,000)' };
  if (s.vendorHold[v.id]) return { ok: false, error: `${v.name} has you on credit hold – clear overdue invoices first` };
  if (s.day >= TOTAL_DAYS) return { ok: false, error: 'The fiscal year has ended' };
  const price = vendorPrice(s, v, a.materialId);
  const fx = fxOf(s, v.currency);
  const advanceFC = r2(qty * price * v.advancePct);
  if (advanceFC > 0 && v.currency !== 'INR') {
    const eefcCover = Math.min(s.eefc[v.currency as FxCurrency].fc, advanceFC);
    const fromBank = (advanceFC - eefcCover) * fx;
    if (fromBank > 0 && s.balances.CASH - fromBank < -creditLimit(s))
      return { ok: false, error: `Advance of ₹${Math.round(fromBank).toLocaleString('en-IN')} would exceed your usable cash-credit limit (drawing power)` };
  }
  const lead = rng.int(v.leadMin, v.leadMax) + transitDelay(s, v.lane, a.hub);
  const hidden = rng.next() > effectiveReliability(s, v) ? rng.int(2, 7) : 0;
  const po: PurchaseOrder = {
    id: `45${String(++s.counters.po).padStart(8, '0')}`,
    day: s.day,
    vendorId: v.id,
    materialId: a.materialId,
    qty,
    hub: a.hub,
    currency: v.currency,
    unitPrice: price,
    fxAtPO: fx,
    advanceFC,
    advanceINR: 0,
    promisedEta: s.day + lead,
    eta: s.day + lead + hidden,
    delayNotified: false,
    eventDelay: 0,
    expedited: false,
    status: 'open',
    auto,
    grir: 0,
  };
  // vetted suppliers tell you ahead of time when a PO will be late (unless they are deprioritising you)
  if (hidden > 0 && v.vetted && !isVendorSlow(s, v.id)) po.warnDay = Math.max(s.day + 1, po.promisedEta - rng.int(2, 5));
  if (advanceFC > 0) {
    const je = new JE(`F-48 down payment ${Math.round(v.advancePct * 100)}% (${v.currency} ${advanceFC.toLocaleString('en-IN')}) to ${v.name} for PO ${po.id}`, po.id);
    const cost = v.currency === 'INR' ? advanceFC : payFC(s, je, v.currency as FxCurrency, advanceFC, 'suppliers');
    if (v.currency === 'INR') je.cr('CASH', cost, 'suppliers');
    je.dr('VENDOR_ADV', cost);
    po.advanceJe = post(s, je);
    po.advanceINR = cost;
  }
  s.pos.push(po);
  s.stats.posCreated++;
  if (auto) s.stats.autoPOs++;
  return { ok: true, po };
}

// ── Production ───────────────────────────────────────────────
export function canRelease(s: SimState, o: ProductionOrder): boolean {
  return PRODUCTS[o.productId].bom.every((b) => s.inventory[o.hub][b.material] >= b.qty * o.qty);
}

/** Issue components to the order (goods issue to WIP) if all are available at the plant. */
export function tryRelease(s: SimState, o: ProductionOrder): boolean {
  if (o.status !== 'waiting' || !canRelease(s, o)) return false;
  const p = PRODUCTS[o.productId];
  let value = 0;
  for (const b of p.bom) {
    const q = b.qty * o.qty;
    s.inventory[o.hub][b.material] -= q;
    value += q * s.map[b.material];
  }
  value = r2(value);
  post(s, new JE(`Goods issue to production order ${o.id} (${o.qty} × ${p.short})`, o.id).dr('WIP', value).cr('RM', value));
  o.wipValue = value;
  o.status = 'running';
  o.releasedDay = s.day;
  return true;
}

// ── Sales ────────────────────────────────────────────────────
export function closeOrder(s: SimState, o: SalesOrder, cancelled: boolean) {
  o.status = cancelled ? 'cancelled' : 'closed';
  const onTimeFull = !cancelled && o.shippedOnTime >= o.qty;
  s.stats.ordersClosed++;
  if (onTimeFull) s.stats.ordersOTIF++;
  else if (!cancelled) s.stats.ordersLate++;
  if (cancelled) s.stats.ordersCancelled++;
  s.stats.unitsOrdered += o.qty;
  s.stats.unitsOnTime += o.shippedOnTime;
  s.closures.push({ day: s.day, otif: onTimeFull, qty: o.qty, onTime: o.shippedOnTime });
  const rep = s.reputation[o.region];
  let delta: number;
  if (cancelled) delta = -6;
  else if (onTimeFull) delta = o.urgent ? 3 : 0.6;
  else delta = -Math.min(5, 1 + 0.3 * Math.max(0, (o.lastShipDay ?? s.day) - o.dueDay));
  s.reputation[o.region] = Math.max(20, Math.min(100, Math.round((rep + delta) * 10) / 10));
}

/**
 * Ship `alloc` units from hubs against a sales order: revenue, GST by
 * registration (CGST+SGST or IGST), COGS, AR, freight and – for exports –
 * RoDTEP & duty-drawback accruals.
 */
export function shipOrder(s: SimState, rng: Rng, o: SalesOrder, alloc: { hub: HubId; qty: number }[]) {
  const q = alloc.reduce((a, x) => a + x.qty, 0);
  if (q <= 0) return;
  const r = REGIONS[o.region];
  const p = PRODUCTS[o.productId];
  const term = termOf(o.region, o.termId);
  const daysLate = Math.max(0, s.day - o.dueDay);
  const ldPct = Math.min(r.ldCap, r.ldPerDay * daysLate);
  const fx = fxOf(s, o.currency);
  const pad = (n: number) => String(n).padStart(8, '0');
  const delivery = `80${pad(++s.counters.dlv)}`;
  const pgi = `49${pad(++s.counters.pgi)}`;
  const billing = `90${pad(++s.counters.bill)}`;
  const je = new JE(`VF01 billing ${billing} for SO ${o.id}: ${q} × ${p.short} to ${r.customer}${o.shipTo ? ` (${o.shipTo})` : ''}${daysLate ? ` – ${daysLate}d late, LD deducted` : ''}`, billing);
  let arINR = 0;
  let arFC = 0;
  let netINRTotal = 0;
  for (const x of alloc) {
    const grossFC = x.qty * o.priceFC;
    const ldFC = grossFC * ldPct;
    const grossINR = r2(grossFC * fx);
    const ldINR = r2(ldFC * fx);
    const netINR = r2(grossINR - ldINR);
    const reg = regOf(x.hub);
    netINRTotal += netINR;
    if (o.currency === 'INR') {
      const heads = taxHeads(netINR, hubState(x.hub), o.shipTo ?? hubState(x.hub));
      const gst = sumHeads(heads);
      addOutput(s, reg, heads);
      je.dr('AR', netINR + gst).dr('SALES_LD', ldINR).cr('REV_DOM', grossINR).cr('GST_OUT', gst);
      arINR += netINR + gst;
      s.stats.domesticTurnover += netINR;
      s.stats.turnoverByReg[reg].domestic += netINR;
    } else {
      je.dr('AR', netINR).dr('SALES_LD', ldINR).cr('REV_EXP', grossINR);
      arINR += netINR;
      arFC += grossFC - ldFC;
      s.stats.exportTurnover += netINR;
      s.stats.turnoverByReg[reg].export += netINR;
    }
    s.stats.ldPaid += ldINR;
    o.ldINR += ldINR;
  }
  arINR = r2(arINR);
  arFC = o.currency === 'INR' ? arINR : r2(arFC);
  // Export incentives: RoDTEP e-scrip and All-Industry-Rate drawback on the FOB value
  if (o.currency !== 'INR') {
    const rodtep = r2(netINRTotal * p.rodtep);
    const drawback = r2(netINRTotal * p.drawback);
    if (rodtep + drawback > 0) {
      je.dr('EXP_INC_RCV', rodtep + drawback).cr('EXP_INCENTIVE', rodtep + drawback);
      s.incentives.rodtepPending.push({ amount: rodtep, day: s.day + RODTEP_DAYS });
      s.incentives.drawbackPending.push({ amount: drawback, day: s.day + DRAWBACK_DAYS });
      s.stats.incentivesEarned += rodtep + drawback;
    }
  }
  // VL02N post goods issue: COGS at moving average cost, plus outbound freight paid at dispatch
  const cogs = r2(q * s.map[o.productId]);
  const secondaryQty = alloc.filter((x) => x.hub !== o.hub).reduce((a, x) => a + x.qty, 0);
  const freight = q * r.freightOut + secondaryQty * r.secondarySurcharge;
  const gi = new JE(`VL02N goods issue ${pgi} (delivery ${delivery}) for SO ${o.id}: ${q} × ${p.short} from ${alloc.filter((x) => x.qty > 0).map((x) => (x.hub === 'KOCHI' ? 'Kochi' : 'Pune')).join(' + ')}, outbound freight`, pgi);
  gi.dr('COGS', cogs).cr('FG', cogs).dr('FREIGHT_OUT', freight).cr('CASH', freight, 'opex');
  const pgiJe = post(s, gi);
  const jeId = post(s, je);

  for (const x of alloc) s.inventory[x.hub][o.productId] -= x.qty;
  o.shipped += q;
  if (s.day <= o.dueDay) o.shippedOnTime += q;
  o.lastShipDay = s.day;
  o.revenueINR += netINRTotal;
  s.stats.unitsShipped += q;
  s.today.shipped += q;

  // When the customer really pays: LC / advance on the due date; open account after its usual delay, extra days after
  // late deliveries (low reputation) or a refused order change – and only in its own payment run.
  const dueDay = s.day + term.days + (term.reliablePay ? 0 : agreedExtraDays(s, o.region));
  let payDay = dueDay;
  if (!term.reliablePay) {
    const delay = rng.int(0, r.payDelayMax + term.extraDelay) + payDelayAdd(s, o.region) + reputationPayDelay(s, o.region) + (o.slowPay ?? 0);
    payDay = paymentRunDay(o.region, dueDay + delay);
  }
  const ar = addOpenItem(s, {
    kind: 'AR', day: s.day, partner: r.customer, partnerId: o.region, ref: billing, currency: o.currency as Currency,
    fcAmount: arFC, bookedINR: arINR, dueDay, payDay, termId: term.id, docNo: o.id, late: daysLate > 0 || undefined,
  });
  o.flow.push({ delivery, pgi, billing, day: s.day, qty: q, je: jeId, pgiJe, arId: ar.id });
  if (o.shipped >= o.qty) closeOrder(s, o, false);
}

/** Allocate stock to an order from its preferred plant first, then the other one. */
export function allocate(s: SimState, o: SalesOrder, partial: boolean): { hub: HubId; qty: number }[] {
  const h1 = o.hub;
  const h2: HubId = h1 === 'KOCHI' ? 'PUNE' : 'KOCHI';
  const need = o.qty - o.shipped;
  const a1 = s.inventory[h1][o.productId];
  const a2 = s.inventory[h2][o.productId];
  if (need <= 0 || a1 + a2 <= 0) return [];
  if (!partial && a1 + a2 < need) return [];
  const q1 = Math.min(need, a1);
  const q2 = Math.min(need - q1, a2);
  return [
    { hub: h1, qty: q1 },
    { hub: h2, qty: q2 },
  ].filter((x) => x.qty > 0);
}

/** Due dates fall on working days */
export const dueOn = (day: number) => nextWorkingDay(day);

export function hubName(h: HubId) {
  return HUBS[h].name;
}

export function isItemProduct(id: ItemId) {
  return isProduct(id);
}

// ── Credit management (FD32 limit, automatic credit check) ───
/** Value of the open part of an order in ₹ (incl. GST for domestic orders) */
export function orderValueINR(s: SimState, o: SalesOrder): number {
  const v = (o.qty - o.shipped) * o.priceFC * fxOf(s, o.currency);
  return o.currency === 'INR' ? v * (1 + GST_RATE) : v;
}
/** Credit exposure = open receivables + open (unblocked) orders */
export function creditExposure(s: SimState, region: RegionId, excludeId?: string): number {
  const ar = s.arItems.filter((i) => i.status === 'open' && i.partnerId === region).reduce((a, i) => a + i.bookedINR, 0);
  const orders = s.salesOrders
    .filter((o) => o.status === 'open' && o.region === region && !o.creditBlock && o.id !== excludeId)
    .reduce((a, o) => a + orderValueINR(s, o), 0);
  return ar + orders;
}
/** VA01: add a sales order and run the automatic credit check */
export function addSalesOrder(s: SimState, o: SalesOrder): SalesOrder {
  const value = orderValueINR(s, o);
  if (creditExposure(s, o.region) + value > s.settings.creditLimit[o.region]) {
    o.creditBlock = true;
    s.stats.creditBlocks++;
  }
  s.salesOrders.push(o);
  return o;
}

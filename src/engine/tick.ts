// ─────────────────────────────────────────────────────────────
// Daily simulation engine. advance() clones the state and runs each
// calendar day in a fixed order so results are deterministic:
//  FX (trading days) → events → goods receipts (plant days) → transfers
//  → reorder points → production (Mon–Sat, holidays paid) → demand
//  → deliveries → cancellations → collections & payments (bank days)
//  → incentives → forwards → GST (GSTR-3B on the 20th) → advance tax
//  → drawing power (month end) → period costs → history → quarter close
// ─────────────────────────────────────────────────────────────
import { ADVANCE_TAX, dayOfMonth, isMonthEnd, monthName, weekday } from '../data/calendar';
import {
  DEPRECIATION_PER_DAY,
  FX_MARGIN,
  GST_RATE,
  HOLDING_RATE,
  HUB_IDS,
  HUBS,
  IN_DESTINATIONS,
  INTEREST_INCOME_RATE,
  LABOUR_RATE,
  MATERIAL_IDS,
  MATERIALS,
  OD_PENAL,
  OT_CAP_PER_WORKER_QUARTER,
  OT_HOURS_PER_WORKER_DAY,
  OT_RATE,
  OVERDUE_RATE,
  OVERFLOW_RATE,
  OVERHEAD_PER_DAY,
  PRODUCT_IDS,
  PRODUCTS,
  REGION_IDS,
  REGIONS,
  TAX_RATE,
  TOTAL_DAYS,
  VENDORS,
} from '../data/masterData';
import { SCENARIO } from '../data/scenario';
import { inrShort, num } from '../lib/format';
import {
  capacityFactor,
  clamp,
  creditLimit,
  expectedDemand,
  fxOf,
  isBankDay,
  isFxDay,
  isPlantDay,
  isQuarterEnd,
  isWorkingDay,
  msmeRate,
  nextBankDay,
  nextWorkingDay,
  termOf,
} from './calc';
import { startClosing } from './closing';
import { historyRateDecisions, reviseMetalPrices, stepFreight, stepFx } from './market';
import { cloneLedger, HEADS, REGS, settle, sumHeads } from './gst';
import { JE, post, r2 } from './ledger';
import { addNews, addSalesOrder, allocate, bookQty, closeOrder, createPurchaseOrder, creditExposure, logDecision, onOrder, orderValueINR, shipOrder, tryRelease } from './ops';
import { goodsReceipt, postInvoice, processCreditMemo } from './p2p';
import { Rng } from './rng';
import { inventoryValue, msmeDisallowance, otif30, plYTD } from './selectors';
import { computeDrawingPower, payFC, receiveFC } from './treasury';
import type { ActiveEffect, FxCurrency, HubId, OpenItem, SalesOrder, SimState } from './types';

export function advance(prev: SimState, days = 1): SimState {
  const s = structuredClone(prev) as SimState;
  s.toast = prev.toast;
  for (let i = 0; i < days; i++) {
    if (s.finished || s.pendingDebrief !== null || s.closing) break;
    const token = s.pauseToken;
    stepDay(s);
    if (s.pauseToken !== token) break;
  }
  return s;
}

export function stepDay(s: SimState) {
  const rng = new Rng(s);
  s.day += 1;
  const d = s.day;
  s.today = { demand: 0, shipped: 0 };
  s.stats.daysElapsed += 1;
  if (isFxDay(d)) stepFx(s, rng);
  stepFreight(s, rng);
  reviseMetalPrices(s, rng);
  historyRateDecisions(s);
  expireEffects(s);
  fireEvents(s);
  expireOffers(s);
  receivePurchaseOrders(s, rng);
  processInvoices(s);
  notifyPoDelays(s);
  receiveTransfers(s);
  if (isWorkingDay(d)) runAutoReorder(s, rng);
  runProduction(s);
  generateDemand(s, rng);
  if (isWorkingDay(d)) {
    creditRecheck(s);
    fulfilOrders(s, rng);
    cancelLateOrders(s);
    trackStockouts(s);
  }
  if (isBankDay(d)) {
    collectReceivables(s);
    payPayables(s);
    creditIncentives(s);
  }
  if (isFxDay(d)) settleForwards(s);
  gstCycle(s);
  advanceTax(s);
  if (isMonthEnd(d)) updateDrawingPower(s);
  dailyCosts(s);
  updateHistory(s);
  prune(s);
  if (isQuarterEnd(d)) startClosing(s);
}

// ── FX random walk (trading days) with gentle mean reversion ─
// ── Scenario events & effects ────────────────────────────────
function expireEffects(s: SimState) {
  const ended = s.effects.filter((e) => e.end < s.day);
  if (!ended.length) return;
  s.effects = s.effects.filter((e) => e.end >= s.day);
  for (const e of ended) addNews(s, `Ended: ${e.label}`, 'system', 'positive');
}

function fireEvents(s: SimState) {
  for (const ev of SCENARIO) {
    if (ev.day !== s.day || s.firedEvents.includes(ev.id)) continue;
    if (ev.market && s.marketMode === 'HISTORY') continue; // the real market supplies these moves
    s.firedEvents.push(ev.id);
    s.stats.eventsSeen.push(ev.id);
    let extra = '';
    for (const op of ev.ops) {
      switch (op.op) {
        case 'fx':
          s.fx[op.currency] = Math.round(s.fx[op.currency] * (1 + op.pct / 100) * 10000) / 10000;
          s.fxAnchor[op.currency] *= 1 + op.pct / 100;
          break;
        case 'effect': {
          const ae: ActiveEffect = { id: `${ev.id}-${s.effects.length}-${s.day}`, eventId: ev.id, label: op.label, start: s.day, end: s.day + op.duration - 1, effect: op.effect };
          s.effects.push(ae);
          const ef = op.effect;
          if (op.applyToTransit && ef.kind === 'transitDelay') {
            let n = 0;
            for (const po of s.pos) {
              const v = VENDORS[po.vendorId];
              if (po.status === 'open' && ef.lanes.includes(v.lane) && (!ef.hub || ef.hub === po.hub) && po.eta > s.day) {
                po.eta += ef.days;
                po.promisedEta += ef.days;
                po.eventDelay += ef.days;
                n++;
              }
            }
            s.stats.eventDelayedPOs += n;
            if (n) extra = ` ${n} open PO${n > 1 ? 's' : ''} delayed by ${ef.days} days.`;
          }
          break;
        }
        case 'price':
          if (op.scope === 'domestic' || op.scope === 'all') s.market.priceFactor[op.material].domestic *= 1 + op.pct / 100;
          if (op.scope === 'import' || op.scope === 'all') s.market.priceFactor[op.material].import *= 1 + op.pct / 100;
          break;
        case 'bcd':
          s.market.bcd[op.material] = op.rate;
          break;
        case 'antiDumping':
          s.market.antiDumping[`${op.material}:${op.country}`] = op.rate;
          break;
        case 'rates':
          s.market.repoRate = Math.round((s.market.repoRate + op.repoDelta) * 10000) / 10000;
          s.market.bankRate = Math.round((s.market.bankRate + op.repoDelta) * 10000) / 10000;
          s.market.odRate = Math.round((s.market.odRate + op.repoDelta) * 10000) / 10000;
          break;
        case 'offer': {
          const r = REGIONS[op.region];
          s.offers.push({
            id: `RQ-${String(++s.counters.offer).padStart(3, '0')}`,
            day: s.day,
            expires: s.day + op.expiresIn,
            region: op.region,
            productId: op.product,
            qty: op.qty,
            priceFC: Math.round(r.listPrice[op.product] * (1 + op.premiumPct / 100) * 100) / 100,
            dueInDays: op.dueInDays,
            headline: ev.headline,
            status: 'pending',
          });
          break;
        }
        case 'writeOff': {
          let total = 0;
          for (const it of s.arItems) {
            if (it.status !== 'open' || it.partnerId !== op.region) continue;
            const w = r2(it.bookedINR * (op.pct / 100));
            it.fcOpen = r2(it.fcOpen * (1 - op.pct / 100));
            it.bookedINR = r2(it.bookedINR - w);
            total += w;
          }
          if (total > 0) {
            post(s, new JE(`Bad debts written off – ${ev.headline.slice(0, 60)}`, ev.id).dr('BAD_DEBT', total).cr('AR', total));
            s.stats.badDebts += total;
            extra = ` Write-off: ${inrShort(total)}.`;
          }
          break;
        }
        case 'delayOpenAR':
          for (const it of s.arItems) if (it.status === 'open' && it.partnerId === op.region) it.payDay += op.days;
          break;
      }
    }
    addNews(s, ev.headline, ev.category, ev.severity, ev.detail + extra);
    if (ev.pause) s.pauseToken++;
  }
}

function expireOffers(s: SimState) {
  for (const o of s.offers) {
    if (o.status === 'pending' && o.expires < s.day) {
      o.status = 'expired';
      s.reputation[o.region] = Math.max(20, s.reputation[o.region] - 2);
      s.stats.offersDeclined++;
      addNews(s, `${REGIONS[o.region].customer} request ${o.id} expired without a reply – reputation −2`, 'demand', 'warning');
    }
  }
}

// ── Inbound: MIGO goods receipt, then MIRO invoice verification ─
function receivePurchaseOrders(s: SimState, rng: Rng) {
  for (const po of s.pos) {
    if (po.status !== 'open' || po.eta > s.day || !isPlantDay(s.day, po.hub)) continue;
    goodsReceipt(s, rng, po);
  }
}

/** Accounts payable works Mon–Sat: post arriving vendor invoices and credit memos */
function processInvoices(s: SimState) {
  if (!isWorkingDay(s.day)) return;
  for (const po of s.pos) {
    const inv = po.invoice;
    if (!inv) continue;
    if (inv.status === 'expected' && inv.arrival <= s.day) postInvoice(s, po);
    else if (inv.status === 'creditRequested' && (inv.creditDue ?? 0) <= s.day) processCreditMemo(s, po);
  }
}

function notifyPoDelays(s: SimState) {
  for (const po of s.pos) {
    if (po.status === 'open' && !po.delayNotified && s.day >= po.promisedEta && po.eta > po.promisedEta) {
      const v = VENDORS[po.vendorId];
      addNews(s, `${v.name} missed the promised date on PO ${po.id} – revised arrival in ${po.eta - s.day} days`, 'logistics', 'warning', `Vendor on-time reliability is ${Math.round(v.reliability * 100)} %.`);
      po.delayNotified = true;
      po.promisedEta = po.eta;
    }
  }
}

function receiveTransfers(s: SimState) {
  for (const t of s.transfers) {
    if (t.status === 'transit' && t.eta <= s.day && isPlantDay(s.day, t.to)) {
      s.inventory[t.to][t.itemId] += t.qty;
      t.status = 'done';
    }
  }
}

function runAutoReorder(s: SimState, rng: Rng) {
  for (const m of MATERIAL_IDS) {
    const rule = s.settings.reorder[m];
    if (!rule.enabled) continue;
    const position = bookQty(s, m) + onOrder(s, m);
    if (position > rule.rop) continue;
    const res = createPurchaseOrder(s, rng, { vendorId: rule.vendorId, materialId: m, qty: rule.qty, hub: rule.hub }, true);
    if (res.ok) {
      logDecision(s, 'mm', 'Auto-PO (reorder point)', `${res.po.id}: ${num(rule.qty)} ${MATERIALS[m].name} from ${VENDORS[rule.vendorId].name} → ${HUBS[rule.hub].name}`);
    } else if (s.day % 5 === 0) {
      addNews(s, `Auto-reorder for ${MATERIALS[m].name} failed: ${res.error}`, 'ops', 'warning');
    }
  }
}

// ── Production & labour absorption ───────────────────────────
export const otCapQuarter = (hub: HubId) => HUBS[hub].workers * OT_CAP_PER_WORKER_QUARTER;

function runProduction(s: SimState) {
  for (const hub of HUB_IDS) {
    if (weekday(s.day) === 0) continue; // weekly off (its wage is built into the hourly rate)
    const nominal = HUBS[hub].capacityHours;
    if (!isPlantDay(s.day, hub)) {
      // paid public holiday – full regular payroll, no production
      const pay = r2(nominal * LABOUR_RATE);
      post(s, new JE(`Holiday wages – ${HUBS[hub].name}`, `PAY-${hub}-${s.day}`).dr('IDLE', pay).cr('CASH', pay, 'payroll'));
      s.stats.idleCost += pay;
      s.stats.payrollCost += pay;
      s.stats.hoursAvailable += nominal;
      continue;
    }
    const orders = s.prodOrders.filter((o) => o.hub === hub && o.status !== 'done').sort((a, b) => a.day - b.day || a.id.localeCompare(b.id));
    for (const o of orders) if (o.status === 'waiting') tryRelease(s, o);
    const f = capacityFactor(s, hub);
    let regLeft = nominal * f;
    const otRoom = Math.max(0, otCapQuarter(hub) - s.otUsedQ[hub]);
    let otLeft = s.settings.overtime[hub] ? Math.min(HUBS[hub].workers * OT_HOURS_PER_WORKER_DAY * f, otRoom) : 0;
    let regUsed = 0;
    let otUsed = 0;
    let wipLabour = 0;
    let fgTransfer = 0;
    const done: string[] = [];
    for (const o of orders) {
      if (o.status !== 'running') continue;
      const hrs = PRODUCTS[o.productId].hours;
      const remaining = o.qty * hrs - o.hoursApplied;
      const useR = Math.min(remaining, regLeft);
      regLeft -= useR;
      const useO = Math.min(remaining - useR, otLeft);
      otLeft -= useO;
      if (useR + useO <= 0) continue;
      regUsed += useR;
      otUsed += useO;
      const labour = r2(useR * LABOUR_RATE + useO * OT_RATE);
      o.hoursApplied += useR + useO;
      o.wipValue = r2(o.wipValue + labour);
      wipLabour += labour;
      const unitsNow = Math.min(o.qty, Math.floor(o.hoursApplied / hrs + 1e-9));
      const newUnits = unitsNow - o.unitsDone;
      if (newUnits > 0) {
        const remainingUnits = o.qty - o.unitsDone;
        const transfer = newUnits >= remainingUnits ? o.wipValue : r2((o.wipValue * newUnits) / remainingUnits);
        o.wipValue = r2(o.wipValue - transfer);
        const before = bookQty(s, o.productId);
        s.map[o.productId] = r2((before * s.map[o.productId] + transfer) / (before + newUnits));
        s.inventory[hub][o.productId] += newUnits;
        o.unitsDone = unitsNow;
        fgTransfer += transfer;
      }
      if (o.unitsDone >= o.qty) {
        o.status = 'done';
        o.doneDay = s.day;
        done.push(`${o.id} (${num(o.qty)} × ${PRODUCTS[o.productId].short})`);
      }
    }
    const idleHours = Math.max(0, nominal - regUsed);
    const idleCost = r2(idleHours * LABOUR_RATE);
    const je = new JE(`Payroll & labour absorption – ${HUBS[hub].name}`, `PAY-${hub}-${s.day}`);
    je.dr('WIP', wipLabour).dr('IDLE', idleCost).cr('CASH', wipLabour + idleCost, 'payroll');
    je.dr('FG', fgTransfer).cr('WIP', fgTransfer);
    post(s, je);
    s.otUsedQ[hub] += otUsed;
    if (s.settings.overtime[hub] && otRoom > 0 && otCapQuarter(hub) - s.otUsedQ[hub] <= 0.01 && !s.stats.otCapHit.includes(hub)) {
      s.stats.otCapHit.push(hub);
      addNews(s, `${HUBS[hub].name}: quarterly overtime cap reached (144 h per worker) – no more overtime until next quarter`, 'ops', 'warning', 'OSH Code limit. Plan regular capacity, shift work to the other plant, or build stock earlier.');
    }
    s.stats.idleCost += idleCost;
    s.stats.payrollCost += r2(nominal * LABOUR_RATE + otUsed * OT_RATE);
    s.stats.overtimeHours += otUsed;
    s.stats.overtimePremium += otUsed * (OT_RATE - LABOUR_RATE);
    s.stats.hoursUsed += regUsed;
    s.stats.hoursAvailable += nominal;
    if (done.length) addNews(s, `${HUBS[hub].name}: production order${done.length > 1 ? 's' : ''} ${done.join(', ')} completed`, 'ops', 'positive');
  }
}

// ── Demand & sales orders ────────────────────────────────────
function pickDestination(rng: Rng) {
  const x = rng.next();
  let acc = 0;
  for (const dst of IN_DESTINATIONS) {
    acc += dst.share;
    if (x < acc) return dst;
  }
  return IN_DESTINATIONS[IN_DESTINATIONS.length - 1];
}

function generateDemand(s: SimState, rng: Rng) {
  const wd = weekday(s.day);
  for (const rid of REGION_IDS) {
    const r = REGIONS[rid];
    for (const p of PRODUCT_IDS) s.demandAcc[rid][p] += expectedDemand(s, rid, p, s.day);
    if (!isWorkingDay(s.day) || !r.orderWeekdays.includes(wd)) continue;
    for (const p of PRODUCT_IDS) {
      const exp = s.demandAcc[rid][p];
      s.demandAcc[rid][p] = 0;
      const noise = clamp(1 + 0.18 * rng.normal(), 0.5, 1.6);
      const qty = Math.round((exp * noise) / r.lot) * r.lot;
      if (qty <= 0) continue;
      const dst = rid === 'IN' ? pickDestination(rng) : null;
      const so: SalesOrder = {
        id: String(10_000_000 + ++s.counters.so),
        day: s.day,
        region: rid,
        productId: p,
        qty,
        shipped: 0,
        shippedOnTime: 0,
        dueDay: nextWorkingDay(s.day + r.dueDays),
        priceFC: Math.round(r.listPrice[p] * s.settings.price[rid][p] * 100) / 100,
        currency: r.currency,
        termId: s.settings.terms[rid],
        status: 'open',
        shipTo: dst?.state,
        hub: dst?.hub ?? r.primaryHub,
        revenueINR: 0,
        ldINR: 0,
        flow: [],
      };
      addSalesOrder(s, so);
      s.today.demand += qty;
    }
  }
}

export function sortForPriority(s: SimState, list: SalesOrder[]): SalesOrder[] {
  const rule = s.settings.priority;
  const priceINR = (o: SalesOrder) => o.priceFC * fxOf(s, o.currency) - s.map[o.productId];
  return [...list].sort((a, b) => {
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
    if (rule === 'EXPORT_FIRST' && (a.region === 'IN') !== (b.region === 'IN')) return a.region === 'IN' ? 1 : -1;
    if (rule === 'DOMESTIC_FIRST' && (a.region === 'IN') !== (b.region === 'IN')) return a.region === 'IN' ? -1 : 1;
    if (rule === 'MARGIN') return priceINR(b) - priceINR(a) || a.dueDay - b.dueDay;
    return a.dueDay - b.dueDay || a.day - b.day;
  });
}

function fulfilOrders(s: SimState, rng: Rng) {
  const open = s.salesOrders.filter((o) => o.status === 'open' && !o.creditBlock && s.day >= o.dueDay - REGIONS[o.region].shipWindow);
  for (const o of sortForPriority(s, open)) {
    const alloc = allocate(s, o, s.settings.partial || !!o.urgent);
    if (alloc.length) shipOrder(s, rng, o, alloc);
  }
}

/** Automatic credit re-check (as after a customer payment): release blocked orders that now fit the FD32 limit */
function creditRecheck(s: SimState) {
  const released: Record<string, number> = {};
  for (const o of s.salesOrders) {
    if (o.status !== 'open' || !o.creditBlock) continue;
    if (creditExposure(s, o.region) + orderValueINR(s, o) <= s.settings.creditLimit[o.region]) {
      o.creditBlock = false;
      released[o.region] = (released[o.region] ?? 0) + 1;
    }
  }
  for (const [rid, n] of Object.entries(released))
    addNews(s, `Credit check: ${n} blocked order${n > 1 ? 's' : ''} for ${REGIONS[rid as keyof typeof REGIONS].customer} released automatically – exposure back within the limit`, 'credit', 'positive');
  const newly = s.salesOrders.filter((o) => o.status === 'open' && o.creditBlock && o.day === s.day);
  if (newly.length) {
    const rid = newly[0].region;
    addNews(s, `Credit block: ${newly.length} new order${newly.length > 1 ? 's' : ''} from ${REGIONS[rid].customer} exceed${newly.length > 1 ? '' : 's'} the credit limit (${inrShort(s.settings.creditLimit[rid])})`, 'credit', 'warning', 'Blocked orders are not delivered. Release them in SD → Credit management (VKM3) or change the limit (FD32).');
  }
}

function cancelLateOrders(s: SimState) {
  const agg: Record<string, { n: number; units: number }> = {};
  for (const o of s.salesOrders) {
    if (o.status !== 'open') continue;
    const r = REGIONS[o.region];
    if (s.day - o.dueDay <= r.cancelAfter) continue;
    const remaining = o.qty - o.shipped;
    s.stats.lostUnits += remaining;
    s.stats.lostRevenue += remaining * o.priceFC * fxOf(s, o.currency);
    closeOrder(s, o, true);
    agg[o.region] = agg[o.region] ?? { n: 0, units: 0 };
    agg[o.region].n++;
    agg[o.region].units += remaining;
  }
  for (const [rid, a] of Object.entries(agg)) {
    const r = REGIONS[rid as keyof typeof REGIONS];
    addNews(s, `${r.customer} cancelled ${a.n} overdue order${a.n > 1 ? 's' : ''} (${num(a.units)} units lost) – reputation down`, 'demand', 'critical');
  }
}

function trackStockouts(s: SimState) {
  for (const p of PRODUCT_IDS) {
    const short = s.salesOrders.some((o) => o.status === 'open' && o.productId === p && s.day >= o.dueDay && o.qty > o.shipped);
    if (short) s.stats.stockoutDays[p]++;
  }
}

// ── Cash: collections, payments, incentives, forwards ────────
function collectReceivables(s: SimState) {
  for (const it of s.arItems) {
    if (it.status !== 'open' || it.payDay > s.day) continue;
    const je = new JE(`Customer receipt – ${it.partner} (${it.ref})`, it.ref);
    let valueAtSpot: number;
    if (it.currency === 'INR') {
      valueAtSpot = r2(it.fcOpen);
      je.dr('CASH', valueAtSpot, 'customers');
    } else {
      valueAtSpot = receiveFC(s, je, it.currency as FxCurrency, it.fcOpen, 'customers');
    }
    const diff = r2(valueAtSpot - it.bookedINR);
    je.cr('AR', it.bookedINR);
    if (diff) je.cr('FX_REAL', diff);
    const term = it.termId ? termOf(it.partnerId as keyof typeof REGIONS, it.termId) : null;
    if (term && term.bankChargePct > 0) {
      const ch = r2(valueAtSpot * term.bankChargePct);
      je.dr('BANK_CHG', ch).cr('CASH', ch, 'finance');
    }
    it.clearingJe = post(s, je);
    s.stats.fxRealised += diff;
    it.status = 'cleared';
    it.clearedDay = s.day;
    it.fcOpen = 0;
  }
}

/** F110 automatic payment run (bank days). Blocked invoices are never paid. */
function payPayables(s: SimState) {
  const discountRun = s.settings.paymentStrategy === 'DISCOUNT';
  // with the discount strategy, pay on the last bank day of the discount window
  const takeDiscount = (i: OpenItem) => discountRun && !!i.discountPct && (i.discountUntil ?? -1) >= s.day && nextBankDay(s.day + 1) > (i.discountUntil ?? -1);
  const due = s.apItems
    .filter((i) => i.status === 'open' && !i.blocked && (i.dueDay <= s.day || takeDiscount(i)))
    .sort((a, b) => a.dueDay - b.dueDay);
  const deferred = new Set<string>();
  const limit = creditLimit(s);
  for (const it of due) {
    const early = it.dueDay > s.day;
    const discount = it.discountPct && (it.discountUntil ?? -1) >= s.day ? r2((it.fcOpen / (1 + GST_RATE)) * it.discountPct) : 0;
    if (early) {
      const bank = r2(it.fcOpen - discount);
      // never borrow for a discount beyond the headroom that keeps due payments safe
      if (s.balances.CASH - bank < -limit * 0.85) continue;
      const je = new JE(`F110 payment run – ${it.partner} ${it.ref}, ${(it.discountPct! * 100).toFixed(1)} % cash discount taken`, it.docNo ?? it.ref);
      je.dr('AP', it.bookedINR).cr('CASH', bank, 'suppliers').cr('DISC_REC', discount);
      it.clearingJe = post(s, je);
      s.stats.discountsTaken += discount;
      s.stats.earlyPaid.push({ amount: it.bookedINR, due: it.dueDay });
      it.status = 'cleared';
      it.clearedDay = s.day;
      it.fcOpen = 0;
      continue;
    }
    let bankOut = it.fcOpen;
    if (it.currency !== 'INR') {
      const cur = it.currency as FxCurrency;
      bankOut = Math.max(0, it.fcOpen - s.eefc[cur].fc) * s.fx[cur] * (1 + FX_MARGIN);
    }
    if (s.balances.CASH - bankOut < -limit) {
      deferred.add(it.partnerId);
      continue;
    }
    const je = new JE(`F110 payment run – ${it.partner} (${it.ref})`, it.docNo ?? it.ref);
    je.dr('AP', it.bookedINR);
    if (it.discountPct) s.stats.discountsMissed += r2((it.fcOpen / (1 + GST_RATE)) * it.discountPct);
    let cost: number;
    if (it.currency === 'INR') {
      cost = r2(it.fcOpen);
      je.cr('CASH', cost, 'suppliers');
    } else cost = payFC(s, je, it.currency as FxCurrency, it.fcOpen, 'suppliers');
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
  }
  for (const vid of Object.keys(VENDORS)) {
    const overdue = s.apItems.some((i) => i.status === 'open' && !i.disputed && i.partnerId === vid && i.dueDay < s.day - 2);
    if (overdue && !s.vendorHold[vid]) {
      s.vendorHold[vid] = true;
      addNews(s, `${VENDORS[vid].name} puts Malabar on CREDIT HOLD – overdue invoices unpaid`, 'credit', 'critical', 'New POs to this vendor are blocked until the overdue amount is cleared.');
    } else if (!overdue && s.vendorHold[vid]) {
      delete s.vendorHold[vid];
      addNews(s, `${VENDORS[vid].name} lifts the credit hold`, 'credit', 'positive');
    }
  }
  if (deferred.size && s.day % 3 === 0) addNews(s, `Liquidity crunch: ${deferred.size} vendor payment${deferred.size > 1 ? 's' : ''} deferred – cash-credit limit (drawing power) reached`, 'credit', 'critical');
}

function creditIncentives(s: SimState) {
  const inc = s.incentives;
  const dbk = inc.drawbackPending.filter((x) => x.day <= s.day).reduce((a, x) => a + x.amount, 0);
  if (dbk > 0) post(s, new JE('Duty drawback credited by customs (PFMS)', `DBK-${s.day}`).dr('CASH', dbk, 'incentives').cr('EXP_INC_RCV', dbk));
  inc.drawbackPending = inc.drawbackPending.filter((x) => x.day > s.day);
  const rod = inc.rodtepPending.filter((x) => x.day <= s.day).reduce((a, x) => a + x.amount, 0);
  if (rod > 0) inc.scrips = r2(inc.scrips + rod); // e-scrip lands in the ICEGATE ledger (still an asset)
  inc.rodtepPending = inc.rodtepPending.filter((x) => x.day > s.day);
}

function settleForwards(s: SimState) {
  for (const f of s.forwards) {
    if (f.status !== 'open' || f.maturity > s.day) continue;
    const spot = s.fx[f.currency];
    const result = r2((f.direction === 'sell' ? f.rate - spot : spot - f.rate) * f.amountFC);
    const je = new JE(`FX forward ${f.id} matured: ${f.direction === 'sell' ? 'sold' : 'bought'} ${f.currency} ${num(f.amountFC)} @ ${f.rate} vs spot ${spot}`, f.id);
    je.dr('CASH', result, 'fx').cr('DERIV', f.carriedMTM).cr('FX_HEDGE', result - f.carriedMTM);
    post(s, je);
    s.stats.fxHedge += result - f.carriedMTM;
    f.status = 'settled';
    f.settleSpot = spot;
    f.result = result;
    addNews(s, `Forward ${f.id} settled: ${result >= 0 ? 'gain' : 'loss'} ${inrShort(Math.abs(result))} vs spot`, 'fx', result >= 0 ? 'positive' : 'info');
  }
}

// ── GST: GSTR-3B per registration on the 20th, refunds ───────
function gstCycle(s: SimState) {
  if (isMonthEnd(s.day)) {
    s.gst.pending = { label: `${monthName(s.day)} ${s.day <= 275 ? 2027 : 2028}`, reg: { KL: cloneLedger(s.gst.reg.KL), MH: cloneLedger(s.gst.reg.MH) } };
  }
  if (dayOfMonth(s.day) === 20 && s.gst.pending) {
    const p = s.gst.pending;
    const parts: string[] = [];
    for (const reg of REGS) {
      const snap = p.reg[reg];
      const cur = s.gst.reg[reg];
      const avail = { IGST: Math.min(snap.itc.IGST, cur.itc.IGST), CGST: Math.min(snap.itc.CGST, cur.itc.CGST), SGST: Math.min(snap.itc.SGST, cur.itc.SGST) };
      const res = settle(snap.out, avail);
      for (const h of HEADS) {
        cur.out[h] = r2(cur.out[h] - snap.out[h]);
        cur.itc[h] = r2(cur.itc[h] - res.creditUsed[h]);
      }
      const outT = sumHeads(snap.out);
      const credT = sumHeads(res.creditUsed);
      const cashT = sumHeads(res.cash);
      const je = new JE(`GSTR-3B ${p.label} – ${reg === 'KL' ? 'Kerala' : 'Maharashtra'} GSTIN: liability ${num(outT)}, ITC ${num(credT)}, cash ${num(cashT)}`, `GST-${reg}-${p.label}`);
      je.dr('GST_OUT', outT).cr('GST_ITC', credT).cr('CASH', cashT, 'gst');
      post(s, je);
      s.stats.gstPaid += cashT;
      parts.push(`${reg === 'KL' ? 'Kerala' : 'Maharashtra'}: paid ${inrShort(cashT)}, credit left ${inrShort(sumHeads(cur.itc))}`);
    }
    addNews(s, `GSTR-3B (${p.label}) filed – ${parts.join(' · ')}`, 'policy', 'info', 'IGST credit is used first; CGST credit cannot pay SGST (or vice versa), and credit in one state cannot pay tax in another.');
    s.gst.pending = null;
  }
  if (isBankDay(s.day)) {
    for (const r of s.gst.refunds) {
      if (r.day <= s.day) {
        post(s, new JE(`GST refund (RFD-01) credited – ${r.reg === 'KL' ? 'Kerala' : 'Maharashtra'}`, `RFD-${s.day}`).dr('CASH', r.amount, 'gst').cr('GST_REFUND', r.amount));
        addNews(s, `GST export refund of ${inrShort(r.amount)} credited to bank`, 'policy', 'positive');
      }
    }
    s.gst.refunds = s.gst.refunds.filter((r) => r.day > s.day);
  }
}

// ── Advance tax (Sec 211 instalments) ────────────────────────
function taxableYTD(s: SimState) {
  return plYTD(s).pbt + msmeDisallowance(s);
}
function advanceTax(s: SimState) {
  const inst = ADVANCE_TAX.find((x) => x.day === s.day);
  if (!inst) return;
  const projected = Math.max(0, taxableYTD(s)) * (TOTAL_DAYS / Math.max(1, s.day));
  const due = r2(Math.max(0, inst.cum * projected * TAX_RATE - s.advanceTaxPaid));
  if (due <= 0) return;
  post(s, new JE(`Advance income tax – instalment ${Math.round(inst.cum * 100)} % cumulative (challan ITNS 280)`, `TAX-${s.day}`).dr('TAX_PAY', due).cr('CASH', due, 'tax'));
  s.advanceTaxPaid = r2(s.advanceTaxPaid + due);
  addNews(s, `Advance tax of ${inrShort(due)} paid (cumulative ${Math.round(inst.cum * 100)} % of estimated FY tax)`, 'policy', 'info');
}

// ── Drawing power from the month-end stock statement ─────────
function updateDrawingPower(s: SimState) {
  const before = creditLimit(s);
  s.market.drawingPower = computeDrawingPower(s);
  const after = creditLimit(s);
  if (Math.abs(after - before) > 10_00_000)
    addNews(s, `Bank updates drawing power from the ${monthName(s.day)} stock statement: usable cash credit ${inrShort(after)} (sanctioned ${inrShort(s.market.odLimit)})`, 'credit', after < before ? 'warning' : 'info', '75 % of paid stock (inventory − trade creditors − goods received not yet invoiced) + 60 % of receivables up to 90 days old.');
}

// ── Period costs: overheads, depreciation, holding, interest ─
function dailyCosts(s: SimState) {
  const inv = inventoryValue(s);
  const holding = r2((inv * HOLDING_RATE) / 365);
  let overflowUnits = 0;
  for (const h of HUB_IDS) {
    const units = Object.values(s.inventory[h]).reduce((a, q) => a + q, 0);
    overflowUnits += Math.max(0, units - HUBS[h].storageUnits);
  }
  const overflow = overflowUnits * OVERFLOW_RATE;
  const je = new JE('Daily period costs: overheads, depreciation, warehousing, interest', `DAY-${s.day}`);
  je.dr('OVERHEAD', OVERHEAD_PER_DAY).cr('CASH', OVERHEAD_PER_DAY, 'opex');
  je.dr('DEPR', DEPRECIATION_PER_DAY).cr('FIXED_ASSETS', DEPRECIATION_PER_DAY);
  je.dr('HOLDING', holding).cr('CASH', holding, 'opex');
  if (overflow) je.dr('OVERFLOW', overflow).cr('CASH', overflow, 'opex');
  const cash = s.balances.CASH - OVERHEAD_PER_DAY - holding - overflow;
  const limit = creditLimit(s);
  if (cash < 0) {
    const used = -cash;
    const within = Math.min(used, limit);
    const excess = used - within;
    const interest = r2((within * s.market.odRate + excess * (s.market.odRate + OD_PENAL)) / 365);
    je.dr('INT_EXP', interest).cr('CASH', interest, 'finance');
    s.stats.odInterest += interest;
    s.stats.daysInOD++;
    if (excess > 0) s.stats.daysOverLimit++;
  } else {
    const income = r2((cash * INTEREST_INCOME_RATE) / 365);
    je.dr('CASH', income, 'finance').cr('INT_INC', income);
  }
  post(s, je);
  s.stats.holdingCost += holding;
  s.stats.overflowCost += overflow;
  s.stats.inventorySum += inv;
  s.stats.minCash = Math.min(s.stats.minCash, s.balances.CASH);
  s.stats.minDrawingPower = Math.min(s.stats.minDrawingPower, limit);
}

function updateHistory(s: SimState) {
  s.history.push({
    day: s.day,
    cash: Math.round(s.balances.CASH),
    usd: s.fx.USD,
    eur: s.fx.EUR,
    inv: Math.round(inventoryValue(s)),
    demand: s.today.demand,
    shipped: s.today.shipped,
    otif30: otif30(s) ?? s.history[s.history.length - 1]?.otif30 ?? 1,
    limit: Math.round(creditLimit(s)),
  });
}

function prune(s: SimState) {
  const keep = <T>(arr: T[], isOpen: (x: T) => boolean, n: number): T[] => {
    const closed = arr.filter((x) => !isOpen(x));
    if (closed.length <= n) return arr;
    const drop = new Set(closed.slice(0, closed.length - n));
    return arr.filter((x) => !drop.has(x));
  };
  s.salesOrders = keep(s.salesOrders, (o) => o.status === 'open', 160);
  // keep POs whose GR/IR or invoice is still open (sub-ledger for the GR/IR account)
  s.pos = keep(s.pos, (p) => p.status === 'open' || Math.abs(p.grir) >= 0.005 || (!!p.invoice && !['posted', 'credited'].includes(p.invoice.status)), 120);
  s.prodOrders = keep(s.prodOrders, (o) => o.status !== 'done', 60);
  s.transfers = keep(s.transfers, (t) => t.status === 'transit', 40);
  s.arItems = keep(s.arItems, (i) => i.status === 'open', 80);
  s.apItems = keep(s.apItems, (i) => i.status === 'open', 80);
  if (s.closures.length > 260) s.closures.splice(0, s.closures.length - 260);
}

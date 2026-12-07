// ─────────────────────────────────────────────────────────────
// Shared calculations: calendar, active effects, customs & landed
// cost, demand model, forward pricing, credit limit. Used by the
// engine AND the UI, so the estimate a student sees is what the
// engine actually charges.
// ─────────────────────────────────────────────────────────────
import {
  DOM_INBOUND_FIXED,
  FWD_PREMIUM,
  FX_MARGIN,
  GST_RATE,
  HUBS,
  IMPORT_FIXED,
  INSURANCE_RATE,
  LABOUR_RATE,
  LATE_PAY_PER_REP,
  MATERIAL_IDS,
  MATERIALS,
  PRODUCT_IDS,
  PAY_HABITS,
  PRODUCTS,
  REGIONS,
  SWS_RATE,
  VENDORS,
} from '../data/masterData';
import { dayOfMonth, monthIndex, weekday } from '../data/calendar';
import type { CompetitorMove, Currency, FxCurrency, HubId, LaneId, MaterialId, ProductId, RegionId, SimState, StateCode, TermOption, Vendor } from './types';

export {
  dateLabel,
  dayInQuarter,
  dayNote,
  dayOfMonth,
  isBankDay,
  isFxDay,
  isMonthEnd,
  isPlantDay,
  isQuarterEnd,
  isWorkingDay,
  longDate,
  monthIndex,
  monthName,
  nextBankDay,
  nextWorkingDay,
  quarterLength,
  quarterOf,
  quarterStart,
  weekday,
} from '../data/calendar';

export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

// ── Active effects ───────────────────────────────────────────
export function freightFactor(s: SimState, lane: LaneId): number {
  let f = s.market.freightIndex?.[lane] ?? 1;

  for (const e of s.effects) if (e.effect.kind === 'freight' && e.effect.lanes.includes(lane)) f *= e.effect.factor;

  return f;
}

export function transitDelay(s: SimState, lane: LaneId, hub: HubId): number {
  let d = 0;

  for (const e of s.effects) {
    const ef = e.effect;

    if (ef.kind === 'transitDelay' && ef.lanes.includes(lane) && (!ef.hub || ef.hub === hub)) d += ef.days;
  }

  return d;
}

export function capacityFactor(s: SimState, hub: HubId): number {
  let f = 1;

  for (const e of s.effects) if (e.effect.kind === 'capacity' && e.effect.hub === hub) f *= e.effect.factor;

  return f;
}

export function stoDelay(s: SimState): number {
  return s.effects.reduce((a, e) => a + (e.effect.kind === 'stoDelay' ? e.effect.days : 0), 0);
}

export function defectAdd(s: SimState, vendorId: string): number {
  return s.effects.reduce((a, e) => a + (e.effect.kind === 'defect' && e.effect.vendorId === vendorId ? e.effect.add : 0), 0);
}

export function payDelayAdd(s: SimState, region: RegionId): number {
  return s.effects.reduce((a, e) => a + (e.effect.kind === 'payDelay' && e.effect.region === region ? e.effect.days : 0), 0);
}

export function demandEventFactor(s: SimState, region: RegionId, product: ProductId, day = s.day): number {
  let f = 1;

  for (const e of s.effects) {
    const ef = e.effect;

    if (ef.kind !== 'demand' || day > e.end) continue;

    if ((ef.region === 'ALL' || ef.region === region) && (ef.product === 'ALL' || ef.product === product)) f *= ef.factor;
  }

  return f;
}

// ── FX ───────────────────────────────────────────────────────
export const fxOf = (s: SimState, c: Currency) => (c === 'INR' ? 1 : s.fx[c]);

export function forwardRate(s: SimState, c: FxCurrency, tenorDays: number): number {
  return Math.round(s.fx[c] * (1 + (FWD_PREMIUM[c] * tenorDays) / 365) * 10000) / 10000;
}

// ── Credit ───────────────────────────────────────────────────
/** Usable cash-credit limit = lower of sanctioned limit and drawing power */
export const creditLimit = (s: SimState) => Math.min(s.market.odLimit, s.market.drawingPower);
export const msmeRate = (s: SimState) => 3 * s.market.bankRate;

// ── Terms ────────────────────────────────────────────────────
export function termOf(region: RegionId, termId: string): TermOption {
  const r = REGIONS[region];

  return r.terms.find((t) => t.id === termId) ?? r.terms[0];
}

// ── GST place of supply ──────────────────────────────────────
export const hubState = (hub: HubId) => HUBS[hub].state;

/** Same state → CGST + SGST; different state → IGST */
export const isIntraState = (from: StateCode, to: StateCode) => from === to;

// ── Prices ───────────────────────────────────────────────────
export function vendorPrice(s: SimState, v: Vendor, m: MaterialId): number {
  const base = v.prices[m];

  if (base === undefined) return NaN;
  const f = s.market.priceFactor[m][v.type] * (s.market.metalFactor?.[m]?.[v.currency] ?? 1) * agreedPriceFactor(s, v.id, m);

  return Math.round(base * f * (v.currency === 'INR' ? 1 : 100)) / (v.currency === 'INR' ? 1 : 100);
}

/** Price changes agreed with (or imposed by) the supplier that are in force today */
export function agreedPriceFactor(s: SimState, vendorId: string, m: MaterialId, day = s.day): number {
  const steps = s.partners?.vendors[vendorId]?.priceSteps ?? [];

  return steps.reduce((f, x) => (x.m === m && x.from <= day ? f * (1 + x.pct) : f), 1);
}

// ── Supplier relationship ────────────────────────────────────
export const vendorRel = (s: SimState, vendorId: string) => s.partners?.vendors[vendorId]?.rel ?? 70;
export const isVendorSlow = (s: SimState, vendorId: string) => (s.partners?.vendors[vendorId]?.slowUntil ?? -1) >= s.day;

/** Chance of on-time dispatch: master-data reliability ± relationship (±0.06), −0.15 while the vendor deprioritises us */
export function effectiveReliability(s: SimState, v: Vendor): number {
  const rel = vendorRel(s, v.id);

  return clamp(v.reliability + (rel - 70) * 0.002 - (isVendorSlow(s, v.id) ? 0.15 : 0), 0.5, 0.995);
}

export function relLabel(rel: number): { label: string; tone: 'good' | 'info' | 'warn' | 'bad' } {
  if (rel >= 80) return { label: 'Strong', tone: 'good' };

  if (rel >= 60) return { label: 'Good', tone: 'info' };

  if (rel >= 40) return { label: 'Strained', tone: 'warn' };

  return { label: 'Poor', tone: 'bad' };
}

// ── Customers' payment habits ────────────────────────────────
/** The day a customer actually pays an invoice it decided to pay on `day`: its next payment run */
export function paymentRunDay(region: RegionId, day: number): number {
  const h = PAY_HABITS[region];
  let d = Math.max(1, day);

  if (h.runDays) while (!h.runDays.includes(dayOfMonth(d))) d++;
  else if (h.runWeekday !== undefined) while (weekday(d) !== h.runWeekday) d++;

  return d;
}

/** Customers who had late deliveries pay later (days added to each new invoice) */
export const reputationPayDelay = (s: SimState, region: RegionId) => Math.round(clamp((80 - s.reputation[region]) * LATE_PAY_PER_REP, 0, 10));

/** Extra payment days agreed with the customer for invoices issued today */
export function agreedExtraDays(s: SimState, region: RegionId): number {
  const c = s.partners?.customers[region];

  return c && c.extraUntil >= s.day ? c.extraDays : 0;
}

// ── Rivals ───────────────────────────────────────────────────
export function activeRival(s: SimState, region: RegionId, product: ProductId, day = s.day): CompetitorMove | undefined {
  return s.partners?.rivals.find((r) => r.region === region && r.product === product && r.from <= day && day <= r.until);
}

/**
 * The market reference price (share of our list price). A rival's cut lowers it – but loyal customers do not
 * all switch at once: with reputation 80 they react to about 80 % of the gap, with 95 to 65 %.
 */
export function marketReference(s: SimState, region: RegionId, product: ProductId, day = s.day): number {
  const r = activeRival(s, region, product, day);

  if (!r) return 1;
  const stick = clamp(1.6 - s.reputation[region] / 100, 0.5, 1.2);

  return 1 - (1 - r.priceIdx) * stick;
}

/** Customs duty stack on an import (all in ₹ for the given quantity). */
export function customsDuty(s: SimState, m: MaterialId, v: Vendor, fobINR: number, seaFreightINR: number) {
  const insurance = fobINR * INSURANCE_RATE;
  const av = fobINR + seaFreightINR + insurance;
  const bcd = av * s.market.bcd[m];
  const aidc = bcd * MATERIALS[m].aidc;
  const sws = (bcd + aidc) * SWS_RATE;
  const add = av * (s.market.antiDumping[`${m}:${v.country}`] ?? 0);
  const igst = (av + bcd + aidc + sws + add) * GST_RATE;

  return { av, insurance, bcd, aidc, sws, add, igst, duty: bcd + aidc + sws + add };
}

export interface LandedEstimate {
  vendorId: string;
  material: MaterialId;
  qty: number;
  priceFC: number;
  currency: Currency;
  priceINR: number;
  freight: number; // per unit (sea freight + fixed charges allocated)
  duty: number; // BCD + AIDC + SWS + anti-dumping, per unit
  antiDumping: number;
  gst: number; // GST / IGST per unit
  gstType: 'IGST' | 'CGST+SGST';
  gstRecoverable: boolean;
  landed: number; // per unit, net of recoverable GST
  effective: number; // per GOOD unit, after expected defects
  defectRate: number;
  leadMin: number;
  leadMax: number;
  advancePerUnit: number;
  cashOutTotal: number;
}

export function landedEstimate(s: SimState, vendorId: string, m: MaterialId, qty: number, hub: HubId): LandedEstimate {
  const v = VENDORS[vendorId];
  const mat = MATERIALS[m];
  const q = Math.max(1, qty);
  const priceFC = vendorPrice(s, v, m);
  const defectRate = clamp(v.defectRate + defectAdd(s, v.id), 0, 0.6);
  const extra = transitDelay(s, v.lane, hub);

  if (v.type === 'domestic') {
    const priceINR = priceFC;
    const freight = DOM_INBOUND_FIXED / q;
    const gst = priceINR * GST_RATE;
    const landed = priceINR + freight + (v.gstValid ? 0 : gst);
    const effective = v.vetted ? landed : landed / (1 - defectRate);

    return {
      vendorId, material: m, qty: q, priceFC, currency: v.currency, priceINR, freight, duty: 0, antiDumping: 0, gst,
      gstType: v.state && isIntraState(v.state, hubState(hub)) ? 'CGST+SGST' : 'IGST', gstRecoverable: v.gstValid,
      landed, effective, defectRate, leadMin: v.leadMin + extra, leadMax: v.leadMax + extra, advancePerUnit: 0,
      cashOutTotal: (priceINR + gst) * q + DOM_INBOUND_FIXED,
    };
  }

  const spot = fxOf(s, v.currency);
  const priceINR = priceFC * spot * (1 + FX_MARGIN); // bank sells foreign currency at spot + margin
  const sea = mat.seaFreight * freightFactor(s, v.lane);
  const c = customsDuty(s, m, v, priceFC * spot, sea);
  const freight = sea + IMPORT_FIXED / q;
  const landed = priceINR + freight + c.duty;
  const effective = v.vetted ? landed + ((freight + c.duty) * defectRate) / (1 - defectRate) : landed / (1 - defectRate);

  return {
    vendorId, material: m, qty: q, priceFC, currency: v.currency, priceINR, freight, duty: c.duty, antiDumping: c.add, gst: c.igst,
    gstType: 'IGST', gstRecoverable: true, landed, effective, defectRate, leadMin: v.leadMin + extra, leadMax: v.leadMax + extra,
    advancePerUnit: priceINR * v.advancePct, cashOutTotal: (priceINR + freight + c.duty + c.igst) * q,
  };
}

// ── Demand model ─────────────────────────────────────────────
/** Expected units/day for a region & product on a given day (no noise). */
export function expectedDemand(s: SimState, region: RegionId, product: ProductId, day = s.day): number {
  const r = REGIONS[region];
  const base = r.baseDemand[product];
  const season = r.seasonality[monthIndex(day)];
  const priceIdx = s.settings.price[region][product];
  const priceFactor = Math.pow(priceIdx / marketReference(s, region, product, day), -r.elasticity);
  const termFactor = termOf(region, s.settings.terms[region]).demandFactor;
  const repFactor = 0.7 + 0.375 * (s.reputation[region] / 100); // 80 → 1.00, 100 → 1.075, 20 → 0.775
  const ev = demandEventFactor(s, region, product, day);

  return base * season * priceFactor * termFactor * repFactor * ev;
}

export function netPriceINR(s: SimState, region: RegionId, product: ProductId): number {
  const r = REGIONS[region];

  return r.listPrice[product] * s.settings.price[region][product] * fxOf(s, r.currency);
}

/** Standard cost per unit at current moving-average prices. */
export function standardCost(s: SimState, product: ProductId): number {
  const p = PRODUCTS[product];

  return p.bom.reduce((a, b) => a + b.qty * s.map[b.material], 0) + p.hours * LABOUR_RATE;
}

export function itemName(id: string): string {
  const m = MATERIAL_IDS.find((x) => x === id);
  const p = PRODUCT_IDS.find((x) => x === id);

  return m ? MATERIALS[m].name : p ? PRODUCTS[p].name : id;
}

export const isProduct = (id: string): id is ProductId => id === 'VALVE' || id === 'SGC';

// Read-only views over the state: statements, KPIs, aging, exposure,
// MRP and alerts. Pure functions – safe to call from React render.
import { HUB_IDS, HUBS, MATERIAL_IDS, MATERIALS, OT_CAP_PER_WORKER_QUARTER, OT_HOURS_PER_WORKER_DAY, PRODUCT_IDS, PRODUCTS, REGION_IDS, REGIONS, TOTAL_DAYS, VENDORS } from '../data/masterData';
import { capacityFactor, creditLimit, dayOfMonth, expectedDemand, forwardRate, fxOf, nextBankDay } from './calc';
import { bookQty, inTransitSTO, onHand, onOrder, orderValueINR } from './ops';
import type { AccountId, FxCurrency, HubId, MaterialId, OpenItem, PLLine, ProductId, SimState } from './types';

type Bal = Record<AccountId, number>;

// ── Profit & loss ────────────────────────────────────────────
export interface PL {
  lines: PLLine[];
  revDom: number;
  revExp: number;
  incentives: number;
  ld: number;
  claims: number;
  netRevenue: number;
  cogs: number;
  grossProfit: number;
  opex: number;
  ebit: number;
  finance: number;
  pbt: number;
  tax: number;
  pat: number;
  opMargin: number | null;
  grossMargin: number | null;
  fx: number;
}

const OPEX: [AccountId, string][] = [
  ['IDLE', 'Unabsorbed (idle) labour'],
  ['FREIGHT_OUT', 'Outbound logistics & export charges'],
  ['HOLDING', 'Warehousing & holding cost'],
  ['OVERFLOW', '3PL overflow storage'],
  ['QUALITY', 'Quality losses (rejected parts)'],
  ['EXPEDITE', 'Expediting / air-freight'],
  ['STO', 'Inter-hub transfer freight'],
  ['BAD_DEBT', 'Bad debts written off'],
  ['OVERHEAD', 'Fixed overheads (admin, rent, utilities)'],
  ['DEPR', 'Depreciation'],
];

export function buildPL(cur: Bal, open: Bal | null): PL {
  const d = (a: AccountId) => cur[a] - (open ? open[a] : 0);
  const inc = (a: AccountId) => -d(a);
  const exp = (a: AccountId) => d(a);
  const revDom = inc('REV_DOM');
  const revExp = inc('REV_EXP');
  const ld = exp('SALES_LD');
  const claims = exp('SALES_CLAIMS');
  const incentives = inc('EXP_INCENTIVE');
  const netRevenue = revDom + revExp - ld - claims + incentives;
  const priceDiff = exp('PRICE_DIFF');
  const cogs = exp('COGS') + priceDiff;
  const grossProfit = netRevenue - cogs;
  const opex = OPEX.reduce((a, [k]) => a + exp(k), 0);
  const ebit = grossProfit - opex;
  const fx = inc('FX_REAL') + inc('FX_UNREAL') + inc('FX_HEDGE');
  const finance = fx + inc('INT_INC') + inc('DISC_REC') - exp('BANK_CHG') - exp('INT_EXP') - exp('ROUNDING');
  const pbt = ebit + finance;
  const tax = exp('TAX_EXP');
  const pat = pbt - tax;

  const lines: PLLine[] = [
    { key: 'REV_DOM', label: 'Revenue – India domestic', value: revDom, level: 1 },
    { key: 'REV_EXP', label: 'Revenue – exports (EU & Gulf)', value: revExp, level: 1 },
    { key: 'SALES_LD', label: 'Less: late-delivery penalties (LD)', value: -ld, level: 1 },
    { key: 'SALES_CLAIMS', label: 'Less: customer claims & early-payment discounts (credit notes)', value: -claims, level: 1 },
    { key: 'EXP_INCENTIVE', label: 'Other operating revenue – export incentives (RoDTEP, drawback)', value: incentives, level: 1 },
    { key: 'NET_REV', label: 'Net revenue', value: netRevenue, level: 0, strong: true },
    { key: 'COGS', label: 'Cost of goods sold (material + absorbed labour)', value: -exp('COGS'), level: 1 },
    { key: 'PRICE_DIFF', label: 'Purchase price differences & GR/IR write-offs', value: -priceDiff, level: 1 },
    { key: 'GROSS', label: 'Gross profit', value: grossProfit, level: 0, strong: true },
    ...OPEX.map(([k, label]) => ({ key: k, label, value: -exp(k), level: 2 as const })),
    { key: 'EBIT', label: 'Operating profit (EBIT)', value: ebit, level: 0, strong: true },
    { key: 'FX_REAL', label: 'FX gain/(loss) – realised on settlement', value: inc('FX_REAL'), level: 2 },
    { key: 'FX_UNREAL', label: 'FX gain/(loss) – quarter-end revaluation', value: inc('FX_UNREAL'), level: 2 },
    { key: 'FX_HEDGE', label: 'FX forward contracts gain/(loss)', value: inc('FX_HEDGE'), level: 2 },
    { key: 'INT_INC', label: 'Interest income', value: inc('INT_INC'), level: 2 },
    { key: 'DISC_REC', label: 'Cash discounts received (early payment)', value: inc('DISC_REC'), level: 2 },
    { key: 'INT_EXP', label: 'Interest – cash credit & MSME delays', value: -exp('INT_EXP'), level: 2 },
    { key: 'BANK_CHG', label: 'Bank, LC & FX conversion charges', value: -exp('BANK_CHG') - exp('ROUNDING'), level: 2 },
    { key: 'PBT', label: 'Profit before tax', value: pbt, level: 0, strong: true },
    { key: 'TAX', label: 'Income tax (25.17 %, provided at quarter-end; s.43B(h) applied)', value: -tax, level: 1 },
    { key: 'PAT', label: 'Profit after tax', value: pat, level: 0, strong: true },
  ];

  return {
    lines, revDom, revExp, incentives, ld, claims, netRevenue, cogs, grossProfit, opex, ebit, finance, pbt, tax, pat, fx,
    opMargin: netRevenue > 0 ? ebit / netRevenue : null,
    grossMargin: netRevenue > 0 ? grossProfit / netRevenue : null,
  };
}

export const plQTD = (s: SimState) => buildPL(s.balances, s.quarterOpening);
export const plYTD = (s: SimState) => buildPL(s.balances, null);

// ── Balance sheet ────────────────────────────────────────────
export interface BSLine { label: string; value: number; indent?: boolean; strong?: boolean }

export function buildBalanceSheet(s: SimState) {
  const b = s.balances;
  const cash = b.CASH;
  const pat = plYTD(s).pat;
  // F.19 regrouping: debit balances on individual POs are shown as an asset
  const irnr = s.pos.reduce((a, p) => a + Math.max(0, -p.grir), 0);

  const assets: BSLine[] = [
    { label: 'Plant & machinery (net of depreciation)', value: b.FIXED_ASSETS },
    { label: 'Raw materials', value: b.RM, indent: true },
    { label: 'Work in process', value: b.WIP, indent: true },
    { label: 'Finished goods', value: b.FG, indent: true },
    { label: 'Trade receivables', value: b.AR },
    { label: 'GST input tax credit', value: b.GST_ITC },
    { label: 'GST refund receivable', value: b.GST_REFUND },
    { label: 'Advances to vendors', value: b.VENDOR_ADV },
    { label: 'GR/IR – invoiced, goods not received', value: irnr },
    { label: 'Export incentives receivable & RoDTEP e-scrips', value: b.EXP_INC_RCV },
    { label: 'FX forwards – fair value (asset)', value: Math.max(0, b.DERIV) },
    { label: 'Advance tax paid (net of provision)', value: Math.max(0, b.TAX_PAY) },
    { label: 'Cash & bank balances (INR)', value: Math.max(0, cash) },
    { label: 'EEFC foreign-currency balances', value: b.EEFC },
  ];

  const liabilities: BSLine[] = [
    { label: 'Trade payables', value: -b.AP },
    { label: 'GR/IR – goods received, not invoiced (accrual)', value: -b.GRIR + irnr },
    { label: 'GST output tax payable', value: -b.GST_OUT },
    { label: 'Provision for tax (net of advance tax)', value: Math.max(0, -b.TAX_PAY) },
    { label: 'Bank overdraft (cash credit)', value: Math.max(0, -cash) },
    { label: 'FX forwards – fair value (liability)', value: Math.max(0, -b.DERIV) },
  ];

  const equity: BSLine[] = [
    { label: 'Equity share capital', value: -b.SHARE_CAP },
    { label: 'Retained earnings (opening)', value: -b.RET_EARN },
    { label: 'Profit for the year to date', value: pat },
  ];

  const sum = (x: BSLine[]) => x.reduce((a, l) => a + l.value, 0);
  const totalAssets = sum(assets);
  const totalLiabilities = sum(liabilities);
  const totalEquity = sum(equity);

  return { assets, liabilities, equity, totalAssets, totalLiabilities, totalEquity, diff: Math.round((totalAssets - totalLiabilities - totalEquity) * 100) / 100 };
}

export const inventoryValue = (s: SimState) => s.balances.RM + s.balances.WIP + s.balances.FG;

export function workingCapital(s: SimState): number {
  const b = s.balances;
  const ca = inventoryValue(s) + b.AR + b.GST_ITC + b.GST_REFUND + b.VENDOR_ADV + b.EXP_INC_RCV + b.EEFC + Math.max(0, b.CASH) + Math.max(0, b.DERIV) + Math.max(0, b.TAX_PAY);
  const cl = -b.AP - b.GRIR - b.GST_OUT + Math.max(0, -b.TAX_PAY) + Math.max(0, -b.CASH) + Math.max(0, -b.DERIV);

  return ca - cl;
}

/** Positive = GST payable, negative = net input-credit position */
export const netGst = (s: SimState) => -s.balances.GST_OUT - s.balances.GST_ITC;

export function otif30(s: SimState): number | null {
  const recent = s.closures.filter((c) => c.day > s.day - 30);

  if (!recent.length) return null;

  return recent.filter((c) => c.otif).length / recent.length;
}

export function kpis(s: SimState) {
  const pl = plQTD(s);
  const st = s.stats;

  return {
    cash: s.balances.CASH,
    cashDelta: s.balances.CASH - s.quarterOpeningCash,
    workingCapital: workingCapital(s),
    inventory: inventoryValue(s),
    otif: st.ordersClosed ? st.ordersOTIF / st.ordersClosed : null,
    fill: st.unitsOrdered ? st.unitsOnTime / st.unitsOrdered : null,
    otif30: otif30(s),
    netGst: netGst(s),
    opMargin: pl.opMargin,
    ebit: pl.ebit,
    netRevenue: pl.netRevenue,
    odHeadroom: creditLimit(s) + Math.min(0, s.balances.CASH),
    creditLimit: creditLimit(s),
  };
}

// ── Receivables / payables aging ────────────────────────────
export const AGING_BUCKETS = ['Not yet due', '1–30 days', '31–60 days', '61–90 days', '> 90 days'];

export function itemINR(s: SimState, it: OpenItem) {
  return it.currency === 'INR' ? it.fcOpen : it.fcOpen * fxOf(s, it.currency);
}

export function aging(s: SimState, items: OpenItem[]) {
  const buckets = AGING_BUCKETS.map((label) => ({ label, amount: 0, count: 0 }));

  const rows = items
    .flatMap((i) => {
      if (i.status !== 'open') return [];
      const overdue = s.day - i.dueDay;
      const idx = overdue <= 0 ? 0 : overdue <= 30 ? 1 : overdue <= 60 ? 2 : overdue <= 90 ? 3 : 4;
      const inr = itemINR(s, i);
      buckets[idx].amount += inr;
      buckets[idx].count++;

      return [{ ...i, overdue, inr, bucket: idx }];
    })
    .sort((a, b) => a.dueDay - b.dueDay);

  return { buckets, rows, total: buckets.reduce((a, b) => a + b.amount, 0) };
}

// ── FX exposure & hedges ─────────────────────────────────────
export function forwardMTM(s: SimState, f: { currency: FxCurrency; direction: 'sell' | 'buy'; amountFC: number; rate: number; maturity: number }) {
  const fNow = forwardRate(s, f.currency, Math.max(0, f.maturity - s.day));

  return Math.round((f.direction === 'sell' ? f.rate - fNow : fNow - f.rate) * f.amountFC);
}

export function fxExposure(s: SimState, c: FxCurrency) {
  const ar = s.arItems.filter((i) => i.status === 'open' && i.currency === c).reduce((a, i) => a + i.fcOpen, 0);

  const backlog = s.salesOrders
    .filter((o) => o.status === 'open' && o.currency === c)
    .reduce((a, o) => a + (o.qty - o.shipped) * o.priceFC, 0);

  const ap = s.apItems.filter((i) => i.status === 'open' && i.currency === c).reduce((a, i) => a + i.fcOpen, 0);

  const po = s.pos
    .filter((p) => p.status === 'open' && p.currency === c)
    .reduce((a, p) => a + Math.max(0, p.qty * p.unitPrice - p.advanceFC), 0);

  const open = s.forwards.filter((f) => f.status === 'open' && f.currency === c);
  const sold = open.filter((f) => f.direction === 'sell').reduce((a, f) => a + f.amountFC, 0);
  const bought = open.filter((f) => f.direction === 'buy').reduce((a, f) => a + f.amountFC, 0);
  const eefc = s.eefc[c].fc;
  const net = ar + backlog + eefc - ap - po - sold + bought;

  return { currency: c, ar, backlog, eefc, ap, po, sold, bought, net, netINR: net * s.fx[c], hedgeRatio: ar + backlog > 0 ? sold / (ar + backlog) : 0 };
}

// ── Demand forecast & MRP ────────────────────────────────────
export function forecastUnits(s: SimState, p: ProductId, horizon: number, region?: (typeof REGION_IDS)[number]): number {
  let t = 0;

  for (let d = s.day + 1; d <= s.day + horizon; d++)
    for (const r of REGION_IDS) if (!region || region === r) t += expectedDemand(s, r, p, Math.min(d, TOTAL_DAYS));

  return t;
}

export function openBacklog(s: SimState, p: ProductId): number {
  return s.salesOrders.filter((o) => o.status === 'open' && o.productId === p).reduce((a, o) => a + o.qty - o.shipped, 0);
}

export function wipUnits(s: SimState, p: ProductId, status?: 'waiting' | 'running'): number {
  return s.prodOrders
    .filter((o) => o.productId === p && (status ? o.status === status : o.status !== 'done'))
    .reduce((a, o) => a + o.qty - o.unitsDone, 0);
}

export function mrp(s: SimState, horizon = 21) {
  const products = PRODUCT_IDS.map((p) => {
    const forecast = forecastUnits(s, p, horizon);
    const perDay = forecast / horizon;
    const backlog = openBacklog(s, p);
    const fg = bookQty(s, p);
    const wip = wipUnits(s, p);
    const safety = Math.round(perDay * 5);
    const net = Math.max(0, forecast + backlog + safety - fg - wip);

    return {
      product: p, forecast, perDay, backlog, fg, wip, safety, net,
      suggested: net > 0 ? Math.ceil(net / 10) * 10 : 0,
      cover: perDay > 0 ? (fg + wip - backlog) / perDay : 99,
    };
  });

  const materials = MATERIAL_IDS.map((m) => {
    const mat = MATERIALS[m];
    const pr = products.find((x) => x.product === mat.usedIn)!;
    const per = PRODUCTS[mat.usedIn].bom.find((b) => b.material === m)!.qty;
    const usagePerDay = pr.perDay * per;
    const dependent = (pr.suggested + wipUnits(s, mat.usedIn, 'waiting')) * per;
    const safety = Math.round(usagePerDay * 7);
    const stock = bookQty(s, m);
    const ordered = onOrder(s, m);
    const shortfall = Math.max(0, dependent + safety - stock - ordered);

    return {
      material: m, usagePerDay, dependent, safety, stock, ordered, shortfall,
      cover: usagePerDay > 0 ? (stock + ordered) / usagePerDay : 99,
      coverOnHand: usagePerDay > 0 ? stock / usagePerDay : 99,
    };
  });

  return { horizon, products, materials };
}

// ── Capacity ─────────────────────────────────────────────────
export function capacityView(s: SimState, hub: HubId) {
  const h = HUBS[hub];
  const f = capacityFactor(s, hub);
  const regular = h.capacityHours * f;
  const otLeftQ = Math.max(0, h.workers * OT_CAP_PER_WORKER_QUARTER - s.otUsedQ[hub]);
  const ot = s.settings.overtime[hub] ? Math.min(h.workers * OT_HOURS_PER_WORKER_DAY * f, otLeftQ) : 0;
  const orders = s.prodOrders.filter((o) => o.hub === hub && o.status !== 'done');
  const queued = orders.reduce((a, o) => a + o.qty * PRODUCTS[o.productId].hours - o.hoursApplied, 0);
  const running = orders.filter((o) => o.status === 'running').reduce((a, o) => a + o.qty * PRODUCTS[o.productId].hours - o.hoursApplied, 0);

  return {
    hub, regular, ot, daily: regular + ot, queued, running, daysOfLoad: running / Math.max(1, regular + ot), loadToday: Math.min(1, running / Math.max(1, regular)),
    otUsed: s.otUsedQ[hub], otCap: h.workers * OT_CAP_PER_WORKER_QUARTER, otLeft: otLeftQ,
  };
}

/** Estimated completion day for a running order (FIFO at its plant) */
export function prodEta(s: SimState, id: string): number | null {
  const o = s.prodOrders.find((x) => x.id === id);

  if (!o || o.status !== 'running') return null;
  const cv = capacityView(s, o.hub);

  const ahead = s.prodOrders
    .filter((x) => x.hub === o.hub && x.status === 'running' && (x.day < o.day || (x.day === o.day && x.id <= o.id)))
    .reduce((a, x) => a + x.qty * PRODUCTS[x.productId].hours - x.hoursApplied, 0);

  return s.day + Math.max(1, Math.ceil(ahead / Math.max(1, cv.daily)));
}

export function hubUnits(s: SimState, hub: HubId): number {
  return Object.values(s.inventory[hub]).reduce((a, q) => a + q, 0);
}

// ── Alerts (Fiori "situation" inbox) ────────────────────────
export interface Alert {
  severity: 'critical' | 'warning' | 'info';
  text: string;
  module: 'fico' | 'mm' | 'pp' | 'sd' | 'fx';
  /** stable id for alerts that deserve a pop-up notification when they first appear */
  key?: string;
  /** label of the notification's action button */
  action?: string;
  /** where the action button goes */
  tab?: string;
  target?: string;
}

export function alerts(s: SimState): Alert[] {
  const out: Alert[] = [];
  const cash = s.balances.CASH;
  const limit = creditLimit(s);

  if (cash < -limit) out.push({ severity: 'critical', module: 'fico', key: 'cash-over', action: 'Review cash & bank limit', tab: 'cash', target: 'fi-credit', text: 'Cash credit above drawing power – penal interest, and vendor payments are being deferred.' });
  else if (cash < -0.7 * limit) out.push({ severity: 'critical', module: 'fico', key: 'cash-crunch', action: 'Review cash & bank limit', tab: 'cash', target: 'fi-credit', text: `Cash credit ${Math.round((-cash / Math.max(1, limit)) * 100)} % of drawing power utilised – liquidity crunch risk.` });
  else if (cash < 0) out.push({ severity: 'warning', module: 'fico', text: 'Running on bank overdraft (cash credit) – interest accrues daily at ' + (s.market.odRate * 100).toFixed(2) + ' %.' });

  const m = mrp(s);

  for (const r of m.materials) {
    const rule = s.settings.reorder[r.material];

    if (r.coverOnHand < 5) out.push({ severity: r.cover < 5 ? 'critical' : 'warning', module: 'mm', text: `${MATERIALS[r.material].name}: only ${r.coverOnHand.toFixed(1)} days of stock on hand${r.ordered ? ` (${r.ordered.toLocaleString('en-IN')} on order)` : ' and nothing on order'}.` });
    else if (rule.enabled && r.stock + r.ordered <= rule.rop) out.push({ severity: 'info', module: 'mm', text: `${MATERIALS[r.material].name} is at its reorder point.` });
  }

  for (const p of m.products) if (p.cover < 3) out.push({ severity: 'warning', module: 'pp', text: `${PRODUCTS[p.product].short}: finished-goods cover ${Math.max(0, p.cover).toFixed(1)} days – schedule production.` });

  const late = s.salesOrders.filter((o) => o.status === 'open' && o.dueDay < s.day);

  if (late.length) out.push({ severity: late.length > 5 ? 'critical' : 'warning', module: 'sd', text: `${late.length} sales order${late.length > 1 ? 's are' : ' is'} past due – LD penalties accruing.` });
  const offers = s.offers.filter((o) => o.status === 'pending');

  for (const o of offers) out.push({ severity: 'critical', module: 'sd', text: `Customer request from ${REGIONS[o.region].customer} awaits your decision (expires ${o.expires - s.day <= 0 ? 'today' : `in ${o.expires - s.day} d`}).` });

  for (const m of s.inbox ?? [])
    if (m.status === 'open' && m.deadline !== undefined && m.deadline - s.day <= 1)
      out.push({ severity: 'critical', module: m.from.party === 'supplier' ? 'mm' : 'sd', text: `Message from ${m.from.org} needs a reply ${m.deadline <= s.day ? 'today' : 'by tomorrow'}: “${m.subject}” (top bar › Messages).` });

  for (const vid of Object.keys(s.vendorHold)) if (s.vendorHold[vid]) out.push({ severity: 'critical', module: 'fico', key: `hold-${vid}`, action: 'Review overdue invoices', tab: 'aging', target: 'fi-ap', text: `${VENDORS[vid].name} has put you on credit hold for overdue invoices.` });
  const waiting = s.prodOrders.filter((o) => o.status === 'waiting');

  if (waiting.length) out.push({ severity: 'warning', module: 'pp', text: `${waiting.length} production order${waiting.length > 1 ? 's are' : ' is'} waiting for components.` });

  for (const h of HUB_IDS) {
    const u = hubUnits(s, h);

    if (u > HUBS[h].storageUnits) out.push({ severity: 'warning', module: 'pp', text: `${HUBS[h].name} is over storage capacity (${u.toLocaleString('en-IN')} / ${HUBS[h].storageUnits.toLocaleString('en-IN')} units) – paying 3PL overflow.` });
    const cv = capacityView(s, h);

    if (s.day > 0 && cv.running < cv.regular) out.push({ severity: 'info', module: 'pp', text: `${HUBS[h].name} has less than one day of released work – idle labour cost ahead.` });
  }

  for (const c of (['EUR', 'USD'] satisfies FxCurrency[])) {
    const e = fxExposure(s, c);

    if (Math.abs(e.netINR) > 50_00_000) out.push({ severity: 'info', module: 'fx', key: `fx-${c}`, action: 'Review FX exposure', target: 'fi-exposure', text: `Unhedged ${c} exposure ≈ ₹${(Math.abs(e.netINR) / 1e5).toFixed(1)} L – a 1 % move = ₹${Math.round(Math.abs(e.netINR) / 100).toLocaleString('en-IN')}.` });
  }

  if (s.gst.pending && dayOfMonth(Math.max(1, s.day)) >= 16 && dayOfMonth(Math.max(1, s.day)) < 20) out.push({ severity: 'info', module: 'fico', text: 'GSTR-3B for last month is filed on the 20th – keep cash for net GST payable in each state.' });
  const dis = msmeDisallowance(s);

  if (dis > 0) out.push({ severity: 'warning', module: 'fico', key: 'msme', action: 'Pay MSME suppliers', tab: 'aging', target: 'fi-ap', text: `₹${Math.round(dis / 1e5 * 10) / 10} L owed to MSME suppliers is past the agreed date – MSMED interest accrues and s.43B(h) disallows the expense until paid.` });

  for (const h of HUB_IDS) {
    const c = capacityView(s, h);

    if (s.settings.overtime[h] && c.otLeft < c.otCap * 0.15) out.push({ severity: 'warning', module: 'pp', text: `${HUBS[h].name}: only ${Math.round(c.otLeft)} overtime hours left this quarter (legal cap 144 h per worker).` });
  }

  if (s.closing) out.unshift({ severity: 'critical', module: 'fico', text: `Q${s.closing.quarter} period-end close is open – run the closing cockpit (the clock stays frozen until the period is closed).` });
  const blockedInv = s.pos.filter((p) => p.invoice?.status === 'blocked');

  if (blockedInv.length) {
    const v = blockedInv.reduce((a, p) => a + (s.apItems.find((i) => i.id === p.invoice!.apId)?.bookedINR ?? 0), 0);
    out.push({ severity: 'warning', module: 'mm', text: `${blockedInv.length} vendor invoice${blockedInv.length > 1 ? 's' : ''} (₹${(v / 1e5).toFixed(1)} L) blocked for payment – resolve in Materials › Invoice verification (MIRO).` });
  }

  for (const c of creditView(s)) {
    if (c.blockedCount) out.push({ severity: 'warning', module: 'sd', key: `cblock-${c.region}`, action: 'Review credit blocks', tab: 'credit', target: 'sd-credit', text: `${c.blockedCount} order${c.blockedCount > 1 ? 's' : ''} for ${REGIONS[c.region].customer} (₹${(c.blockedValue / 1e5).toFixed(1)} L) on credit block – exposure ${Math.round(c.utilisation * 100)} % of limit.` });
  }

  const order = { critical: 0, warning: 1, info: 2 };

  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}

/** UKM_BP / credit management view per customer */
export function creditView(s: SimState) {
  return REGION_IDS.map((region) => {
    const ar = s.arItems.filter((i) => i.status === 'open' && i.partnerId === region).reduce((a, i) => a + i.bookedINR, 0);
    const open = s.salesOrders.filter((o) => o.status === 'open' && o.region === region);
    const orders = open.filter((o) => !o.creditBlock).reduce((a, o) => a + orderValueINR(s, o), 0);
    const blocked = open.filter((o) => o.creditBlock);
    const limit = s.settings.creditLimit[region];
    const exposure = ar + orders;
    const overdue = s.arItems.filter((i) => i.status === 'open' && i.partnerId === region && i.dueDay < s.day).reduce((a, i) => a + i.bookedINR, 0);

    return {
      region, limit, ar, orders, exposure, overdue, utilisation: limit > 0 ? exposure / limit : 0,
      blockedCount: blocked.length, blockedValue: blocked.reduce((a, o) => a + orderValueINR(s, o), 0), blocked,
    };
  });
}

export function stockByHub(s: SimState) {
  return HUB_IDS.map((h) => ({ hub: h, units: hubUnits(s, h), capacity: HUBS[h].storageUnits }));
}

export function materialStatus(s: SimState, m: MaterialId) {
  return { onHand: onHand(s, m), transit: inTransitSTO(s, m), ordered: onOrder(s, m) };
}

/** s.43B(h): purchases from MSME suppliers unpaid beyond the agreed (≤ 45-day) date are disallowed for tax until paid. */
export function msmeDisallowance(s: SimState): number {
  return s.apItems.filter((i) => i.status === 'open' && i.msme && s.day > nextBankDay(i.dueDay)).reduce((a, i) => a + i.bookedINR, 0);
}

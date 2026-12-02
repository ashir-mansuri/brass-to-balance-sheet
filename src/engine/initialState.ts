// Builds the Day-0 state: opening balance sheet (posted as a balanced
// opening journal), open receivables/payables, stock and settings.
import {
  BANK_RATE,
  CREDIT_LIMITS,
  FIXED_ASSETS_OPENING,
  FX_OPEN,
  HUB_IDS,
  LABOUR_RATE,
  MATERIALS,
  MATERIAL_IDS,
  OD_LIMIT,
  OD_SPREAD,
  OPENING,
  REPO_RATE,
  PRODUCTS,
  PRODUCT_IDS,
  REGIONS,
  REGION_IDS,
  VENDORS,
} from '../data/masterData';
import { cloneLedger, sumHeads } from './gst';
import { emptyBalances, JE, post, r2 } from './ledger';
import { computeDrawingPower } from './treasury';
import { initialMarketFields } from './market';
import { initialPartners } from './partners';
import { seedToRngState } from './rng';
import type { CashCategory, HubId, ItemId, MarketMode, MaterialId, ProductId, QuarterStats, RegionId, Settings, SimState } from './types';

export const STATE_VERSION = 7;

export function emptyStats(): QuarterStats {
  return {
    ordersClosed: 0, ordersOTIF: 0, ordersLate: 0, ordersCancelled: 0, unitsOrdered: 0, unitsOnTime: 0, unitsShipped: 0,
    lostUnits: 0, lostRevenue: 0, ldPaid: 0, stockoutDays: { VALVE: 0, SGC: 0 }, holdingCost: 0, overflowCost: 0,
    idleCost: 0, payrollCost: 0, overtimeHours: 0, overtimePremium: 0, hoursUsed: 0, hoursAvailable: 0, defectUnits: 0,
    qualityLoss: 0, importSavings: 0, importReceiptsValue: 0, domesticReceiptsValue: 0, purchasesValue: 0, itcBlocked: 0,
    expediteCost: 0, stoCost: 0, fxRealised: 0, fxUnrealised: 0, fxHedge: 0, odInterest: 0, msmeInterest: 0, daysInOD: 0,
    daysOverLimit: 0, minCash: Number.POSITIVE_INFINITY, gstPaid: 0, gstRefundClaimed: 0, exportTurnover: 0,
    domesticTurnover: 0, posCreated: 0, autoPOs: 0, prodOrders: 0, forwardsBooked: 0, eventsSeen: [], offersAccepted: 0,
    offersDeclined: 0, eventDelayedPOs: 0, expeditedPOs: 0, badDebts: 0, inventorySum: 0, daysElapsed: 0,
    incentivesEarned: 0, scripsUsed: 0, fxMargin: 0, eefcRetainedINR: 0, msmeDisallowance: 0, otCapHit: [],
    minDrawingPower: Number.POSITIVE_INFINITY, turnoverByReg: { KL: { domestic: 0, export: 0 }, MH: { domestic: 0, export: 0 } },
    invoicesPosted: 0, invoicesBlocked: 0, varianceAccepted: 0, creditMemos: 0, discountsTaken: 0, discountsMissed: 0,
    creditBlocks: 0, creditReleasesManual: 0, grirCleared: 0, earlyPaid: [],
    msgAnswered: 0, msgMissed: 0, claimsINR: 0, claimsRecoveredINR: 0,
    priceRises: { accepted: 0, negotiated: 0, failed: 0, refused: 0 }, rivalReplies: [],
  };
}

export function emptyCashFlow(): Record<CashCategory, number> {
  return { customers: 0, suppliers: 0, customs: 0, payroll: 0, opex: 0, gst: 0, tax: 0, finance: 0, fx: 0, incentives: 0 };
}

function defaultSettings(): Settings {
  const price = Object.fromEntries(REGION_IDS.map((r) => [r, { VALVE: 1, SGC: 1 }])) as Settings['price'];
  const terms = Object.fromEntries(REGION_IDS.map((r) => [r, REGIONS[r].defaultTerm])) as Settings['terms'];
  return {
    price,
    terms,
    priority: 'EDD',
    partial: true,
    overtime: { KOCHI: false, PUNE: false },
    reorder: {
      BRASS: { enabled: false, rop: 1600, qty: 2000, vendorId: 'V100', hub: 'KOCHI' },
      SEAL: { enabled: false, rop: 800, qty: 1000, vendorId: 'V100', hub: 'KOCHI' },
      MCU: { enabled: false, rop: 550, qty: 700, vendorId: 'V110', hub: 'PUNE' },
      ENCL: { enabled: false, rop: 550, qty: 700, vendorId: 'V110', hub: 'PUNE' },
    },
    eefcRetention: { USD: 0, EUR: 0 },
    paymentStrategy: 'DUE',
    creditLimit: { ...CREDIT_LIMITS },
  };
}

export function createInitialState(seed = 2027, marketMode: MarketMode = 'SIM'): SimState {
  const map = {} as Record<ItemId, number>;
  for (const m of MATERIAL_IDS) {
    const v = Object.values(VENDORS).find((x) => x.type === 'domestic' && x.vetted && x.prices[m] !== undefined)!;
    map[m] = v.prices[m]!;
  }
  for (const p of PRODUCT_IDS) {
    const pr = PRODUCTS[p];
    map[p] = pr.bom.reduce((a, b) => a + b.qty * map[b.material], 0) + pr.hours * LABOUR_RATE;
  }
  const inventory = {} as Record<HubId, Record<ItemId, number>>;
  for (const h of HUB_IDS) inventory[h] = { ...OPENING.inventory[h] };

  const s: SimState = {
    version: STATE_VERSION,
    seed,
    marketMode,
    rng: seedToRngState(seed),
    day: 0,
    finished: false,
    pendingDebrief: null,
    pauseToken: 0,
    fx: { ...FX_OPEN },
    fxAnchor: { ...FX_OPEN },
    market: {
      priceFactor: Object.fromEntries(MATERIAL_IDS.map((m) => [m, { domestic: 1, import: 1 }])) as SimState['market']['priceFactor'],
      ...initialMarketFields(marketMode),
      bcd: Object.fromEntries(MATERIAL_IDS.map((m) => [m, MATERIALS[m].bcd])) as Record<MaterialId, number>,
      antiDumping: {},
      repoRate: REPO_RATE,
      bankRate: BANK_RATE,
      odRate: Math.round((REPO_RATE + OD_SPREAD) * 10000) / 10000,
      odLimit: OD_LIMIT,
      drawingPower: OD_LIMIT,
    },
    balances: emptyBalances(),
    quarterOpening: emptyBalances(),
    journal: [],
    nextJe: 1,
    inventory,
    map,
    pos: [],
    prodOrders: [],
    transfers: [],
    salesOrders: [],
    offers: [],
    inbox: [],
    partners: initialPartners(),
    arItems: [],
    apItems: [],
    forwards: [],
    vendorHold: {},
    gst: {
      reg: { KL: cloneLedger(OPENING.gst.KL), MH: cloneLedger(OPENING.gst.MH) },
      pending: { label: 'Mar 2027', reg: { KL: cloneLedger(OPENING.gst.KL), MH: cloneLedger(OPENING.gst.MH) } },
      refunds: [],
      refundClaimedQuarter: null,
    },
    eefc: { USD: { fc: 0, bookedINR: 0 }, EUR: { fc: 0, bookedINR: 0 } },
    incentives: { drawbackPending: [], rodtepPending: [], scrips: 0 },
    otUsedQ: { KOCHI: 0, PUNE: 0 },
    advanceTaxPaid: 0,
    effects: [],
    firedEvents: [],
    news: [],
    nextNews: 1,
    demandAcc: Object.fromEntries(REGION_IDS.map((r) => [r, { VALVE: 0, SGC: 0 }])) as Record<RegionId, Record<ProductId, number>>,
    settings: defaultSettings(),
    reputation: { IN: 80, EU: 80, GCC: 80 },
    closures: [],
    history: [],
    today: { demand: 0, shipped: 0 },
    stats: emptyStats(),
    cashFlow: emptyCashFlow(),
    quarterOpeningCash: OPENING.cash,
    quarters: [],
    taxProvidedYTD: 0,
    decisions: [],
    counters: { po: 0, so: 0, prod: 0, sto: 0, fwd: 0, item: 0, offer: 0, decision: 0, gr: 0, miro: 0, dlv: 0, pgi: 0, bill: 0, vinv: 400, msg: 0 },
    closing: null,
    student: { name: '', roll: '', batch: '' },
    tutorial: { enabled: true, visited: [] },
    toast: null,
  };

  // ── Opening journal (balancing figure = retained earnings) ──
  const je = new JE('Opening balances carried forward from FY 2026-27', 'OPENING');
  je.dr('CASH', OPENING.cash);
  je.dr('FIXED_ASSETS', FIXED_ASSETS_OPENING);
  let rm = 0;
  let fg = 0;
  for (const h of HUB_IDS)
    for (const [item, q] of Object.entries(inventory[h]) as [ItemId, number][]) {
      if (item === 'VALVE' || item === 'SGC') fg += q * map[item];
      else rm += q * map[item];
    }
  je.dr('RM', rm).dr('FG', fg);
  const itc0 = sumHeads(OPENING.gst.KL.itc) + sumHeads(OPENING.gst.MH.itc);
  const out0 = sumHeads(OPENING.gst.KL.out) + sumHeads(OPENING.gst.MH.out);
  je.dr('GST_ITC', itc0).cr('GST_OUT', out0);

  let arTotal = 0;
  for (const [region, amt, due, pay] of OPENING.ar) {
    const r = REGIONS[region];
    const inr = r2(amt * (r.currency === 'INR' ? 1 : s.fx[r.currency]));
    arTotal += inr;
    s.arItems.push({
      id: `AR-${++s.counters.item}`, kind: 'AR', day: 0, partner: r.customer, partnerId: region,
      ref: `INV-OB-${s.counters.item}`, currency: r.currency, fcAmount: amt, fcOpen: amt, bookedINR: inr,
      dueDay: due, payDay: pay, termId: r.defaultTerm, status: 'open',
    });
  }
  je.dr('AR', arTotal);

  let apTotal = 0;
  for (const [vid, amt, due] of OPENING.ap) {
    const v = VENDORS[vid];
    const inr = r2(amt * (v.currency === 'INR' ? 1 : s.fx[v.currency]));
    apTotal += inr;
    s.apItems.push({
      id: `AP-${++s.counters.item}`, kind: 'AP', day: -10, partner: v.name, partnerId: vid, ref: `VINV-OB-${s.counters.item}`,
      currency: v.currency, fcAmount: amt, fcOpen: amt, bookedINR: inr, dueDay: due, payDay: due, msme: v.msme, status: 'open',
    });
  }
  je.cr('AP', apTotal);
  je.cr('SHARE_CAP', OPENING.shareCapital);
  const plug = r2(je.lines.reduce((a, l) => a + l.amt, 0));
  je.cr('RET_EARN', plug);
  post(s, je);

  s.cashFlow = emptyCashFlow(); // opening entry is not a cash flow
  s.quarterOpening = { ...s.balances };
  s.market.drawingPower = computeDrawingPower(s);
  s.history.push({ day: 0, cash: s.balances.CASH, usd: s.fx.USD, eur: s.fx.EUR, inv: rm + fg, demand: 0, shipped: 0, otif30: 1, limit: Math.min(OD_LIMIT, s.market.drawingPower) });
  s.news.push({
    id: s.nextNews++, day: 0, category: 'system', severity: 'info',
    headline: 'Welcome to Brass to Balance Sheet – press ▶ Play (or Step +1d) in the control bar at the bottom to start FY 2027-28 on Thu 1 Apr 2027',
    detail: 'Tip: turn on the Guided First Quarter in the top bar for step-by-step hints.',
  });
  return s;
}

/**
 * Bring a saved game from an earlier version up to date instead of discarding it.
 * v6 → v7: messages, partner relationships, customer-claims account and the new statistics.
 * Returns null if the save is too old to upgrade.
 */
export function migrateState(raw: SimState): SimState | null {
  const s = raw as SimState & { version: number };
  if (s.version === STATE_VERSION) return s;
  if (s.version !== 6) return null;
  s.inbox = [];
  s.partners = initialPartners();
  s.counters.msg = 0;
  s.balances.SALES_CLAIMS = 0;
  s.quarterOpening.SALES_CLAIMS = 0;
  const fresh = emptyStats();
  const fill = (st: QuarterStats) => {
    st.msgAnswered ??= fresh.msgAnswered;
    st.msgMissed ??= fresh.msgMissed;
    st.claimsINR ??= 0;
    st.claimsRecoveredINR ??= 0;
    st.priceRises ??= { accepted: 0, negotiated: 0, failed: 0, refused: 0 };
    st.rivalReplies ??= [];
  };
  fill(s.stats);
  for (const q of s.quarters) fill(q.stats);
  s.version = STATE_VERSION;
  return s;
}

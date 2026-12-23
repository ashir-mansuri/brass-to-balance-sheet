// ─────────────────────────────────────────────────────────────
// Master data for "Malabar Precision & Exports Ltd." (fictional).
// Change numbers here to re-balance the game — the engine reads
// everything from this file and scenario.ts.
// ─────────────────────────────────────────────────────────────
import type { Hub, HubId, Material, MaterialId, Product, ProductId, Region, RegionId, StateCode, Vendor } from '../engine/types';

export type { StateCode } from '../engine/types';


export const COMPANY = {
  name: 'Malabar Precision & Exports Ltd.',
  code: 'MPEL',
  companyCode: '1000',
  fiscalYear: 'FY 2027-28',
  cin: 'U29199KL2009PLC0XXXXX (fictional)',
};

// ── Calendar (real dates – see calendar.ts) ─────────────────
export { MONTHS, QUARTERS, TOTAL_DAYS } from './calendar';

// ── Rates checked Nov 2026 (verify before each new batch) ───
export const GST_RATE = 0.18; // GST standard rate: CGST 9 % + SGST 9 % within a state, IGST 18 % across states / on imports
export const SWS_RATE = 0.1; // Social Welfare Surcharge, levied on (BCD + AIDC)
export const INSURANCE_RATE = 0.01125; // deemed insurance in customs value when actual is not declared
export const TAX_RATE = 0.2517; // Sec 115BAA effective corporate tax rate
export const REPO_RATE = 0.055; // RBI policy repo rate (from 7 Oct 2026)
export const BANK_RATE = 0.0575; // RBI Bank Rate (repo + 25 bps) – drives MSMED Act interest
export const MSME_MULTIPLE = 3; // MSMED Act s.16: compound interest, monthly rests, at 3× the Bank Rate
export const OD_SPREAD = 0.05; // cash-credit rate = repo + spread (repo-linked EBLR loan)

// ── Labour (OSH Code / Code on Wages, in force from 21 Nov 2025) ─
export const SHIFT_HOURS = 8;
export const LABOUR_RATE = 300; // ₹ per regular labour hour (fixed payroll)
export const OT_RATE = 600; // overtime at twice the ordinary rate
export const OT_HOURS_PER_WORKER_DAY = 2; // practical daily overtime per worker
export const OT_CAP_PER_WORKER_QUARTER = 144; // legal cap: 144 h per worker per quarter

// ── Costs & finance ──────────────────────────────────────────
export const OVERHEAD_PER_DAY = 90_000; // admin salaries, rent, utilities, marketing (every calendar day)
export const FIXED_ASSETS_OPENING = 4_20_00_000;
export const DEPRECIATION_PER_DAY = Math.round((FIXED_ASSETS_OPENING * 0.08) / 366);
export const HOLDING_RATE = 0.14; // storage + insurance + obsolescence, % of value p.a.
export const OVERFLOW_RATE = 1.5; // ₹ per unit per day in 3PL overflow storage
export const DOM_INBOUND_FIXED = 2_500; // truck freight per domestic PO
export const IMPORT_FIXED = 38_000; // CHA, port, DO, documentation, inland haulage per import PO
export const INTEREST_INCOME_RATE = 0.035; // sweep FD on positive balances
export const OD_LIMIT = 1_50_00_000; // sanctioned cash-credit limit
export const OD_PENAL = 0.02; // penal interest above the usable limit
export const DP_STOCK_MARGIN = 0.25; // bank lends 75 % of paid stock (stock − trade creditors − GR/IR)
export const DP_DEBTOR_MARGIN = 0.4; // and 60 % of receivables up to 90 days old
export const DP_DEBTOR_MAX_AGE = 90;
export const OVERDUE_RATE = 0.12; // contractual late interest to non-MSME vendors
export const STO_FIXED = 6_000;
export const STO_PER_UNIT: Record<'RM' | 'FG', number> = { RM: 8, FG: 22 };
export const STO_DAYS = 3;
export const EXPEDITE_IMPORT_FIXED = 30_000;
export const EXPEDITE_DOM_FIXED = 4_000;
export const EXPEDITE_DOM_PER_UNIT = 6;
export const FWD_PREMIUM: Record<'USD' | 'EUR', number> = { USD: 0.025, EUR: 0.04 }; // annualised
export const FWD_BANK_FEE = 1_000;
export const FX_MARGIN = 0.0025; // bank's card-rate margin on every conversion (≈ 25 paise per ₹100)
export const FX_OPEN = { USD: 93.9, EUR: 105.1 }; // opening spot rates (Nov 2026 market levels)

// Calibrated to real data (docs/calibration.md): FY 2025-26 daily volatility was 0.32 % (USD/INR) and 0.50 % (EUR/INR);
// over 10 years (Mar 2016 → Mar 2026) the rupee lost 3.3 % a year against the dollar and 3.7 % against the euro.
export const FX_VOL = { USD: 0.0027, EUR: 0.0046 }; // daily volatility (trading days); scripted events add the rest
export const FX_DRIFT = { USD: 0.00013, EUR: 0.000144 }; // per trading day ≈ 3.3 % / 3.7 % a year

/** Container freight: Drewry WCI moved 7.6 % a week (s.d.) in FY 2025-26, between 0.75× and 1.61× its April level */
export const FREIGHT_DAILY_VOL: Record<'EU_IN' | 'CN_IN', number> = { CN_IN: 0.0265, EU_IN: 0.0106 };
export const FREIGHT_REVERSION = 0.0124; // per day – half-life about 8 weeks

/** Metal prices (US$/t). SIM opens at the latest IMF/FRED monthly averages (Sep 2026); monthly s.d. from FY 2025-26 */
export const METALS_OPEN = { cu: 14473, al: 3283, zn: 4021 };
export const METALS_MONTHLY_VOL = { cu: 0.048, al: 0.054, zn: 0.045 };

/** Share of the part price that moves with the metal, and the metal mix (assumption, see docs/calibration.md) */
export const METAL_LINK: Partial<Record<MaterialId, { share: number; mix: Partial<Record<'cu' | 'al' | 'zn', number>> }>> = {
  BRASS: { share: 0.45, mix: { cu: 0.62, zn: 0.38 } }, // CuZn39Pb3 free-cutting brass; machining is the rest
  ENCL: { share: 0.3, mix: { al: 1 } }, // die-cast aluminium enclosure; casting, machining & finish are the rest
};

export const SCRIP_SALE_DISCOUNT = 0.02;
export const PRICE_TOLERANCE = 0.01; // MIRO tolerance: invoice price within ±1 % of PO price posts without a block
export const CREDIT_MEMO_DAYS: [number, number] = [3, 7];

/** UKM_BP credit limits per customer (₹) */
export const CREDIT_LIMITS = { IN: 1_10_00_000, EU: 1_40_00_000, GCC: 90_00_000 }; // RoDTEP e-scrips sell at ~98 % of face value
export const RODTEP_DAYS = 30; // shipping bill → e-scrip credited in the ledger
export const DRAWBACK_DAYS = 7; // All-Industry-Rate drawback credited to bank

// ── GST registrations (one per state – each plant is a "distinct person") ─
export const STATE_NAME: Record<StateCode, string> = { KL: 'Kerala', MH: 'Maharashtra', TN: 'Tamil Nadu', GJ: 'Gujarat', DL: 'Delhi' };

export const REGISTRATIONS: Record<'KL' | 'MH', { gstin: string; hub: HubId; name: string }> = {
  KL: { gstin: '32AAJCM4721K1Z8', hub: 'KOCHI', name: 'Kerala (Kochi plant)' },
  MH: { gstin: '27AAJCM4721K1Z4', hub: 'PUNE', name: 'Maharashtra (Pune plant)' },
};

// ── Plants / warehouses ──────────────────────────────────────
export const HUBS: Record<HubId, Hub> = {
  KOCHI: {
    id: 'KOCHI',
    name: 'Kochi Plant & Hub',
    city: 'Kakkanad, Kochi (Kerala)',
    state: 'KL',
    port: 'Cochin Port – Vallarpadam ICTT',
    workers: 13,
    capacityHours: 13 * 8, // per working day (Mon–Sat)
    storageUnits: 9_000,
  },
  PUNE: {
    id: 'PUNE',
    name: 'Pune Plant & Hub',
    city: 'Chakan MIDC, Pune (Maharashtra)',
    state: 'MH',
    port: 'JNPT / Nhava Sheva',
    workers: 12,
    capacityHours: 12 * 8,
    storageUnits: 8_000,
  },
};

export const HUB_IDS: HubId[] = ['KOCHI', 'PUNE'];

// ── Materials & products ─────────────────────────────────────
// Customs rates are indicative (ICEGATE calculators, Nov 2026). AIDC is a % of BCD.
export const MATERIALS: Record<MaterialId, Material> = {
  BRASS: { id: 'BRASS', name: 'CNC Brass Core', unit: 'pcs', hsn: '8481 90 90', usedIn: 'VALVE', bcd: 0.075, aidc: 0.075, seaFreight: 20, airFreight: 70 },
  SEAL: { id: 'SEAL', name: 'Seal Kit', unit: 'kits', hsn: '4016 93 30', usedIn: 'VALVE', bcd: 0.1, aidc: 0, seaFreight: 8, airFreight: 25 },
  MCU: { id: 'MCU', name: 'Microcontroller Module', unit: 'pcs', hsn: '8538 90 00', usedIn: 'SGC', bcd: 0.075, aidc: 0, seaFreight: 15, airFreight: 30 },
  ENCL: { id: 'ENCL', name: 'Aluminium Enclosure', unit: 'pcs', hsn: '7616 99 90', usedIn: 'SGC', bcd: 0.1, aidc: 0.1, seaFreight: 26, airFreight: 110 },
};

export const MATERIAL_IDS: MaterialId[] = ['BRASS', 'SEAL', 'MCU', 'ENCL'];

export const PRODUCTS: Record<ProductId, Product> = {
  VALVE: {
    id: 'VALVE',
    name: 'Apex Industrial Valve',
    short: 'Apex Valve',
    hsn: '8481 80 30',
    rodtep: 0.009, // illustrative – check DGFT Appendix 4R for the current rate & value cap
    drawback: 0.012, // illustrative All-Industry-Rate duty drawback
    bom: [
      { material: 'BRASS', qty: 2 },
      { material: 'SEAL', qty: 1 },
    ],
    hours: 1,
  },
  SGC: {
    id: 'SGC',
    name: 'Smart Grid Controller',
    short: 'Grid Controller',
    hsn: '8537 10 90',
    rodtep: 0.007,
    drawback: 0.01,
    bom: [
      { material: 'MCU', qty: 1 },
      { material: 'ENCL', qty: 1 },
    ],
    hours: 1.5,
  },
};

export const PRODUCT_IDS: ProductId[] = ['VALVE', 'SGC'];

// ── Vendors ──────────────────────────────────────────────────
export const VENDORS: Record<string, Vendor> = {
  V100: {
    id: 'V100',
    name: 'Deccan Precision Castings',
    city: 'Bhosari, Pune',
    country: 'India',
    state: 'MH',
    type: 'domestic',
    currency: 'INR',
    lane: 'DOM',
    prices: { BRASS: 420, SEAL: 180 },
    leadMin: 4,
    leadMax: 6,
    reliability: 0.97,
    defectRate: 0.01,
    vetted: true,
    msme: true,
    gstin: '27AAKCD4821M1Z6',
    gstValid: true,
    gstNote: 'Active – GSTR-1 filed monthly',
    advancePct: 0,
    netDays: 30,
    moq: 100,
    termsLabel: '1.5 % 10 days, net 30 (MSME)',
    cashDiscount: { pct: 0.015, days: 10 },
    invoiceError: 0.04,
    invoiceLag: [0, 4],
    invPrefix: 'DPC',
  },
  V110: {
    id: 'V110',
    name: 'Kovai Electro Components',
    city: 'Peelamedu, Coimbatore',
    country: 'India',
    state: 'TN',
    type: 'domestic',
    currency: 'INR',
    lane: 'DOM',
    prices: { MCU: 1350, ENCL: 520 },
    leadMin: 4,
    leadMax: 6,
    reliability: 0.95,
    defectRate: 0.015,
    vetted: true,
    msme: true,
    gstin: '33AAGCK7710P1ZQ',
    gstValid: true,
    gstNote: 'Active – GSTR-1 filed monthly',
    advancePct: 0,
    netDays: 30,
    moq: 100,
    termsLabel: '2 % 10 days, net 30 (MSME)',
    cashDiscount: { pct: 0.02, days: 10 },
    invoiceError: 0.05,
    invoiceLag: [1, 5],
    invPrefix: 'KEC',
  },
  V120: {
    id: 'V120',
    name: 'Shree Ganesh Engineering Works',
    city: 'Aji GIDC, Rajkot',
    country: 'India',
    state: 'GJ',
    type: 'domestic',
    currency: 'INR',
    lane: 'DOM',
    prices: { BRASS: 388, SEAL: 166 },
    leadMin: 5,
    leadMax: 7,
    reliability: 0.9,
    defectRate: 0.03,
    vetted: false,
    msme: true,
    gstin: '24ABEFS3921K1Z2',
    gstValid: false,
    gstNote: 'GSTIN suspended – returns not filed. ITC blocked (Sec 16(2)(c))',
    advancePct: 0,
    netDays: 15,
    moq: 100,
    termsLabel: 'Net 15',
    invoiceError: 0.15,
    invoiceLag: [2, 8],
    invPrefix: 'SGEW',
  },
  V200: {
    id: 'V200',
    name: 'Rotterdam Brass & Seals B.V.',
    city: 'Rotterdam',
    country: 'Netherlands',
    type: 'import',
    currency: 'EUR',
    lane: 'EU_IN',
    prices: { BRASS: 3.15, SEAL: 1.25 }, // landed ≈ 5–8 % below Indian suppliers: Europe is not a cheap source of brass
    leadMin: 28, // order-to-receipt: dispatch ~5 d + Rotterdam→Nhava Sheva ~20–24 d via Suez + customs ~3 d
    leadMax: 34,
    reliability: 0.92,
    defectRate: 0.01,
    vetted: true,
    msme: false,
    gstin: '— (foreign supplier)',
    gstValid: true,
    gstNote: 'IGST paid at customs is claimable as ITC',
    advancePct: 0,
    netDays: 30,
    moq: 1000,
    termsLabel: 'Net 30 after arrival (EUR)',
    invoiceError: 0.04,
    invoiceLag: [0, 0],
    invPrefix: 'RBS',
  },
  V210: {
    id: 'V210',
    name: 'Shenzhen HexaTech Electronics',
    city: 'Shenzhen',
    country: 'China',
    type: 'import',
    currency: 'USD',
    lane: 'CN_IN',
    prices: { MCU: 11.4, ENCL: 4.0 }, // landed ≈ 11–12 % below Kovai before the anti-dumping and budget duty changes
    leadMin: 20, // dispatch ~4 d + Shekou→Nhava Sheva 13–16 d + customs ~3 d
    leadMax: 26,
    reliability: 0.9,
    defectRate: 0.02,
    vetted: true,
    msme: false,
    gstin: '— (foreign supplier)',
    gstValid: true,
    gstNote: 'IGST paid at customs is claimable as ITC',
    advancePct: 0.3,
    netDays: 15,
    moq: 500,
    termsLabel: '30 % advance, balance Net 15 (USD)',
    invoiceError: 0.06,
    invoiceLag: [0, 0],
    invPrefix: 'HXT',
  },
  V220: {
    id: 'V220',
    name: 'Ningbo QuickParts Trading',
    city: 'Ningbo',
    country: 'China',
    type: 'import',
    currency: 'USD',
    lane: 'CN_IN',
    prices: { BRASS: 2.95, SEAL: 1.08, MCU: 10.6, ENCL: 3.7 },
    leadMin: 22,
    leadMax: 30,
    reliability: 0.8,
    defectRate: 0.05,
    vetted: false,
    msme: false,
    gstin: '— (foreign trader, unvetted)',
    gstValid: true,
    gstNote: 'IGST claimable; no supplier audit on file',
    advancePct: 1,
    netDays: 0,
    moq: 1000,
    termsLabel: '100 % advance T/T (USD)',
    invoiceError: 0.12,
    invoiceLag: [0, 0],
    invPrefix: 'NQP',
  },
};

export const VENDOR_IDS = Object.keys(VENDORS);

/** Domestic benchmark vendor per material – used to measure import savings. */
export const BENCHMARK_VENDOR: Record<MaterialId, string> = { BRASS: 'V100', SEAL: 'V100', MCU: 'V110', ENCL: 'V110' };

// ── Sales regions & customers ────────────────────────────────
export const REGIONS: Record<RegionId, Region> = {
  IN: {
    id: 'IN',
    name: 'India Domestic',
    short: 'India',
    currency: 'INR',
    customer: 'Bharat Industrial Distributors',
    city: 'Mumbai · Chennai · Delhi NCR',
    listPrice: { VALVE: 2150, SGC: 3700 },
    baseDemand: { VALVE: 40, SGC: 22 },
    elasticity: 1.8,
    orderWeekdays: [1, 2, 3, 4, 5, 6], // distributors order Mon–Sat
    lot: 5,
    dueDays: 4,
    shipWindow: 4,
    ldPerDay: 0.005,
    ldCap: 0.05,
    cancelAfter: 10,
    payDelayMax: 16,
    primaryHub: 'PUNE',
    secondaryHub: 'KOCHI',
    secondarySurcharge: 30,
    freightOut: 55,
    terms: [
      { id: 'ADV', label: 'Advance / cash on dispatch', days: 0, demandFactor: 0.85, extraDelay: 0, reliablePay: true, bankChargePct: 0, note: '−15 % demand, zero credit risk' },
      { id: 'NET30', label: 'Net 30 (GST invoice)', days: 30, demandFactor: 1, extraDelay: 0, reliablePay: false, bankChargePct: 0, note: 'Industry standard' },
      { id: 'NET45', label: 'Net 45', days: 45, demandFactor: 1.06, extraDelay: 2, reliablePay: false, bankChargePct: 0, note: '+6 % demand, slower cash' },
      { id: 'NET60', label: 'Net 60', days: 60, demandFactor: 1.1, extraDelay: 5, reliablePay: false, bankChargePct: 0, note: '+10 % demand, higher DSO & default risk' },
    ],
    defaultTerm: 'NET30',
    seasonality: [1.05, 0.98, 0.95, 0.9, 0.9, 1.0, 1.05, 1.05, 1.0, 1.0, 1.05, 1.12],
  },
  EU: {
    id: 'EU',
    name: 'EU Export (Germany)',
    short: 'EU',
    currency: 'EUR',
    customer: 'Südwerk Anlagentechnik GmbH',
    city: 'Stuttgart · Hamburg',
    listPrice: { VALVE: 28.5, SGC: 42 },
    baseDemand: { VALVE: 18, SGC: 14 },
    elasticity: 1.1,
    orderWeekdays: [3], // weekly call-off every Wednesday
    lot: 10,
    dueDays: 12,
    shipWindow: 5,
    ldPerDay: 0.01,
    ldCap: 0.1,
    cancelAfter: 15,
    payDelayMax: 3,
    primaryHub: 'PUNE',
    secondaryHub: 'KOCHI',
    secondarySurcharge: 20,
    freightOut: 160,
    terms: [
      { id: 'LC', label: 'Letter of Credit at sight', days: 10, demandFactor: 0.94, extraDelay: 0, reliablePay: true, bankChargePct: 0.003, note: 'Bank-guaranteed, 0.3 % LC charges, −6 % demand' },
      { id: 'NET60', label: 'Net 60 (open account)', days: 60, demandFactor: 1, extraDelay: 0, reliablePay: false, bankChargePct: 0, note: 'Standard for German OEMs' },
      { id: 'NET90', label: 'Net 90', days: 90, demandFactor: 1.07, extraDelay: 2, reliablePay: false, bankChargePct: 0, note: '+7 % demand, long FX exposure' },
    ],
    defaultTerm: 'NET60',
    seasonality: [1.0, 1.0, 0.95, 0.85, 0.8, 1.05, 1.12, 1.12, 0.9, 1.0, 1.05, 1.08],
  },
  GCC: {
    id: 'GCC',
    name: 'Gulf Export (UAE)',
    short: 'Gulf',
    currency: 'USD',
    customer: 'Al Noor Trading LLC',
    city: 'Dubai · Jebel Ali',
    listPrice: { VALVE: 27.5, SGC: 44 },
    baseDemand: { VALVE: 14, SGC: 10 },
    elasticity: 1.4,
    orderWeekdays: [1, 4], // Mondays & Thursdays
    lot: 10,
    dueDays: 8,
    shipWindow: 4,
    ldPerDay: 0.005,
    ldCap: 0.075,
    cancelAfter: 12,
    payDelayMax: 12,
    primaryHub: 'KOCHI',
    secondaryHub: 'PUNE',
    secondarySurcharge: 20,
    freightOut: 120,
    terms: [
      { id: 'ADV', label: 'Advance T/T before dispatch', days: 0, demandFactor: 0.88, extraDelay: 0, reliablePay: true, bankChargePct: 0, note: '−12 % demand, no risk' },
      { id: 'LC', label: 'Letter of Credit at sight', days: 10, demandFactor: 0.95, extraDelay: 0, reliablePay: true, bankChargePct: 0.003, note: '0.3 % LC charges, −5 % demand' },
      { id: 'NET60', label: 'Net 60 (open account)', days: 60, demandFactor: 1, extraDelay: 0, reliablePay: false, bankChargePct: 0, note: 'Common with UAE traders' },
      { id: 'NET90', label: 'Net 90', days: 90, demandFactor: 1.06, extraDelay: 4, reliablePay: false, bankChargePct: 0, note: '+6 % demand, slow & risky' },
    ],
    defaultTerm: 'NET60',
    seasonality: [1.0, 1.0, 0.9, 0.85, 0.85, 0.95, 1.05, 1.1, 1.1, 1.05, 1.0, 0.95],
  },
};

export const REGION_IDS: RegionId[] = ['IN', 'EU', 'GCC'];

/** Domestic distributor branches: ship-to state decides CGST+SGST vs IGST and the nearest plant. */
export const IN_DESTINATIONS: { state: StateCode; city: string; share: number; hub: HubId }[] = [
  { state: 'MH', city: 'Mumbai', share: 0.4, hub: 'PUNE' },
  { state: 'TN', city: 'Chennai', share: 0.35, hub: 'KOCHI' },
  { state: 'DL', city: 'Delhi NCR', share: 0.25, hub: 'PUNE' },
];

// ── Partner behaviour: customers, suppliers and rivals ───────
// Assumptions for teaching (see docs/calibration.md). Frequencies are per invoice / per order.
/** How each customer actually pays: Bharat in payment runs on the 10th and 25th, Südwerk in its Friday run, Al Noor whenever its cash allows */
export const PAY_HABITS: Record<RegionId, { runDays?: number[]; runWeekday?: number }> = { IN: { runDays: [10, 25] }, EU: { runWeekday: 5 }, GCC: {} };

/** Customers whose deliveries were late pay later: +1 day for every 4 reputation points below 80 (max +10) */
export const LATE_PAY_PER_REP = 0.25;

/** Chance that a customer deducts part of an open-account invoice when paying (LC and advance payments cannot be short-paid) */
export const CLAIM_RATE: Record<RegionId, number> = { IN: 0.006, EU: 0.01, GCC: 0.012 };
export const CLAIM_RATE_LATE = 0.05; // extra chance when the delivery was late
export const CLAIM_COOLDOWN = 21;

/** Chance that a customer asks for more time two days before an invoice (₹1.5 L or more) falls due */
export const EXTENSION_RATE: Record<RegionId, number> = { IN: 0.025, EU: 0.01, GCC: 0.04 };
export const EXTENSION_MIN_INR = 1_50_000;
export const EXTENSION_COOLDOWN = 25;

/** Chance that a customer cuts a new order a few days after placing it */
export const ORDER_CUT_RATE: Record<RegionId, number> = { IN: 0.002, EU: 0.015, GCC: 0.01 };

/** Opening relationship with each supplier (0–100) */
export const VENDOR_REL_OPEN: Record<string, number> = { V100: 76, V110: 72, V120: 58, V200: 70, V210: 66, V220: 50 };

/** Default reply window for a message, in days */
export const MSG_DAYS = 5;

// ── Opening position (Day 0) ─────────────────────────────────
export const OPENING = {
  cash: 1_40_00_000,
  shareCapital: 5_00_00_000,
  inventory: {
    KOCHI: { BRASS: 1700, SEAL: 850, MCU: 150, ENCL: 150, VALVE: 260, SGC: 120 },
    PUNE: { BRASS: 300, SEAL: 150, MCU: 600, ENCL: 600, VALVE: 180, SGC: 200 },
  } satisfies Record<HubId, Record<MaterialId | ProductId, number>>,
  // Open customer invoices: [region, amount in invoice currency, due day, pays on day]
  ar: [
    ['IN', 9_80_000, 3, 6],
    ['IN', 8_40_000, 9, 14],
    ['IN', 7_90_000, 14, 19],
    ['IN', 8_60_000, 19, 27],
    ['IN', 6_70_000, 24, 33],
    ['IN', 6_10_000, 28, 36],
    ['EU', 30_000, 20, 21],
    ['EU', 26_000, 45, 46],
    ['GCC', 22_000, 12, 18],
    ['GCC', 18_000, 38, 44],
  ] satisfies [RegionId, number, number, number][],
  // Open vendor invoices: [vendorId, amount in vendor currency, due day]
  ap: [
    ['V100', 9_50_000, 10],
    ['V110', 12_40_000, 18],
    ['V100', 6_20_000, 26],
    ['V210', 14_000, 15],
  ] satisfies [string, number, number][],
  // GST electronic ledgers per registration (March return due on 20 Apr)
  gst: {
    KL: { out: { IGST: 1_10_000, CGST: 0, SGST: 0 }, itc: { IGST: 1_60_000, CGST: 0, SGST: 0 } },
    MH: { out: { IGST: 1_20_000, CGST: 1_40_000, SGST: 1_40_000 }, itc: { IGST: 60_000, CGST: 50_000, SGST: 50_000 } },
  },
};

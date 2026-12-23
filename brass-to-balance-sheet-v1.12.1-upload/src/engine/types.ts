// ─────────────────────────────────────────────────────────────
// Core domain types for the Brass to Balance Sheet simulation engine (company: Malabar Precision & Exports).
// Everything in /engine is pure TypeScript (no React) so it can be
// unit-tested or reused (e.g. a CLI replay for faculty).
// ─────────────────────────────────────────────────────────────

export type Currency = 'INR' | 'USD' | 'EUR';

export type FxCurrency = 'USD' | 'EUR';

export type HubId = 'KOCHI' | 'PUNE';

export type MaterialId = 'BRASS' | 'SEAL' | 'MCU' | 'ENCL';

export type ProductId = 'VALVE' | 'SGC';

export type ItemId = MaterialId | ProductId;

export type RegionId = 'IN' | 'EU' | 'GCC';

/** Inbound freight lanes. DOM = domestic road freight. */
export type LaneId = 'EU_IN' | 'CN_IN' | 'DOM';

export type ModuleId = 'overview' | 'fico' | 'mm' | 'pp' | 'sd' | 'fx' | 'log';

export type PriorityRule = 'EDD' | 'EXPORT_FIRST' | 'DOMESTIC_FIRST' | 'MARGIN';

export type StateCode = 'KL' | 'MH' | 'TN' | 'GJ' | 'DL';

export type RegCode = 'KL' | 'MH';

export type TaxHead = 'IGST' | 'CGST' | 'SGST';

export interface GstLedger { out: Record<TaxHead, number>; itc: Record<TaxHead, number> }

export type AccountId =
  | 'CASH' | 'EEFC' | 'EXP_INC_RCV' | 'AR' | 'RM' | 'WIP' | 'FG' | 'GST_ITC' | 'GST_REFUND' | 'VENDOR_ADV' | 'DERIV' | 'FIXED_ASSETS'
  | 'AP' | 'GRIR' | 'GST_OUT' | 'TAX_PAY'
  | 'SHARE_CAP' | 'RET_EARN'
  | 'REV_DOM' | 'REV_EXP' | 'EXP_INCENTIVE' | 'SALES_LD' | 'SALES_CLAIMS'
  | 'COGS' | 'PRICE_DIFF' | 'IDLE' | 'FREIGHT_OUT' | 'HOLDING' | 'OVERFLOW' | 'QUALITY' | 'EXPEDITE' | 'STO' | 'BAD_DEBT'
  | 'OVERHEAD' | 'DEPR'
  | 'FX_REAL' | 'FX_UNREAL' | 'FX_HEDGE' | 'BANK_CHG' | 'INT_EXP' | 'INT_INC' | 'DISC_REC'
  | 'TAX_EXP' | 'ROUNDING';

export type CashCategory =
  | 'customers' | 'suppliers' | 'customs' | 'payroll' | 'opex' | 'gst' | 'tax' | 'finance' | 'fx' | 'incentives';

/** amt > 0 = debit, amt < 0 = credit */
export interface JournalLine { acc: AccountId; amt: number; cat?: CashCategory }

export interface JournalEntry { id: number; day: number; memo: string; ref?: string; lines: JournalLine[] }

// ── Master data ──────────────────────────────────────────────
export interface Material {
  id: MaterialId;
  name: string;
  unit: string;
  hsn: string;
  usedIn: ProductId;
  /** Basic Customs Duty rate at start (can be changed by Budget events). */
  bcd: number;
  /** Agriculture Infrastructure & Development Cess, as a share of BCD */
  aidc: number;
  /** Ocean freight per unit (₹) at freight index 1.0 */
  seaFreight: number;
  /** Air-freight premium per unit (₹) when expediting an import */
  airFreight: number;
}

export interface Product {
  id: ProductId;
  name: string;
  short: string;
  hsn: string;
  /** RoDTEP rate on FOB value (illustrative) */
  rodtep: number;
  /** All-Industry-Rate duty drawback on FOB value (illustrative) */
  drawback: number;
  bom: { material: MaterialId; qty: number }[];
  hours: number;
}

export interface Vendor {
  id: string;
  name: string;
  city: string;
  country: string;
  state?: StateCode;
  type: 'domestic' | 'import';
  currency: Currency;
  lane: LaneId;
  prices: Partial<Record<MaterialId, number>>; // vendor currency / unit
  leadMin: number;
  leadMax: number;
  reliability: number; // probability of on-time dispatch
  defectRate: number;
  vetted: boolean; // vetted vendors issue credit/debit notes for defects
  msme: boolean;
  gstin: string;
  gstValid: boolean;
  gstNote: string;
  advancePct: number;
  netDays: number;
  moq: number;
  termsLabel: string;
  /** early-payment (cash) discount offered on the invoice */
  cashDiscount?: { pct: number; days: number };
  /** probability that an invoice does not match the PO / goods receipt */
  invoiceError: number;
  /** days between goods receipt and the invoice reaching accounts payable */
  invoiceLag: [number, number];
  invPrefix: string;
}

export interface VendorInvoice {
  doc: string; // vendor's own invoice number
  miroDoc?: string; // SAP invoice document (MIRO)
  arrival: number;
  qty: number;
  price: number; // vendor currency
  status: 'expected' | 'blocked' | 'posted' | 'creditRequested' | 'credited';
  block?: 'PRICE' | 'QTY' | 'PRICE+QTY';
  reason?: string;
  varianceAcc?: 'RM' | 'PRICE_DIFF';
  varianceINR?: number;
  apId?: string;
  creditDue?: number;
  creditRejected?: boolean;
  creditINR?: number;
  postedDay?: number;
  je?: number;
}

export interface TermOption {
  id: string;
  label: string;
  days: number;
  demandFactor: number;
  extraDelay: number;
  /** LC / advance – customer pays exactly on due date */
  reliablePay: boolean;
  bankChargePct: number;
  note: string;
}

export interface Region {
  id: RegionId;
  name: string;
  short: string;
  currency: Currency;
  customer: string;
  city: string;
  listPrice: Record<ProductId, number>; // region currency, ex-tax
  baseDemand: Record<ProductId, number>; // units / day
  elasticity: number;
  /** Weekdays (0 = Sun) on which this market places orders */
  orderWeekdays: number[];
  lot: number;
  dueDays: number;
  shipWindow: number;
  ldPerDay: number;
  ldCap: number;
  cancelAfter: number;
  payDelayMax: number;
  primaryHub: HubId;
  secondaryHub: HubId;
  secondarySurcharge: number;
  freightOut: number;
  terms: TermOption[];
  defaultTerm: string;
  seasonality: number[]; // 12 months, Apr..Mar
}

export interface Hub {
  id: HubId;
  name: string;
  city: string;
  state: RegCode;
  port: string;
  workers: number;
  /** regular labour hours per working day */
  capacityHours: number;
  storageUnits: number;
}

// ── Transactions ─────────────────────────────────────────────
export interface PurchaseOrder {
  id: string;
  day: number;
  vendorId: string;
  materialId: MaterialId;
  qty: number;
  hub: HubId;
  currency: Currency;
  unitPrice: number; // vendor currency
  fxAtPO: number;
  advanceFC: number;
  advanceINR: number;
  promisedEta: number;
  eta: number;
  delayNotified: boolean;
  eventDelay: number;
  expedited: boolean;
  status: 'open' | 'received';
  receivedDay?: number;
  goodQty?: number;
  defectQty?: number;
  landedUnitCost?: number;
  auto?: boolean;
  advanceJe?: number;
  /** MIGO material document */
  grDoc?: string;
  grJe?: number;
  /** quantity accepted into stock (posted to GR/IR) */
  grQty?: number;
  /** open GR/IR balance for this PO in ₹ (credit positive = received, not yet invoiced) */
  grir: number;
  grirCleared?: number;
  invoice?: VendorInvoice;
  /** day on which a vetted vendor warns that this PO will be late */
  warnDay?: number;
  warned?: boolean;
}

export interface ProductionOrder {
  id: string;
  day: number;
  productId: ProductId;
  hub: HubId;
  qty: number;
  status: 'waiting' | 'running' | 'done';
  hoursApplied: number;
  unitsDone: number;
  wipValue: number;
  releasedDay?: number;
  doneDay?: number;
}

export interface StockTransfer {
  id: string;
  day: number;
  itemId: ItemId;
  from: HubId;
  to: HubId;
  qty: number;
  eta: number;
  status: 'transit' | 'done';
}

export interface SalesOrder {
  id: string;
  day: number;
  region: RegionId;
  productId: ProductId;
  qty: number;
  shipped: number;
  shippedOnTime: number;
  dueDay: number;
  priceFC: number;
  currency: Currency;
  termId: string;
  status: 'open' | 'closed' | 'cancelled';
  urgent?: boolean;
  /** domestic orders: ship-to state (decides CGST+SGST vs IGST) */
  shipTo?: StateCode;
  /** plant that normally serves this order */
  hub: HubId;
  lastShipDay?: number;
  revenueINR: number;
  ldINR: number;
  /** blocked by the automatic credit check (UKM_BP limit exceeded) */
  creditBlock?: boolean;
  creditReleased?: boolean;
  /** day on which the customer asks to cut this order (behaviour model) */
  cutDay?: number;
  /** extra days the customer will take to pay (after we refused an order change) */
  slowPay?: number;
  flow: { delivery: string; pgi: string; billing: string; day: number; qty: number; je: number; pgiJe?: number; arId: string }[];
}

export interface CustomerOffer {
  id: string;
  day: number;
  expires: number;
  region: RegionId;
  productId: ProductId;
  qty: number;
  priceFC: number;
  dueInDays: number;
  headline: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  soId?: string;
}

export interface OpenItem {
  id: string;
  kind: 'AR' | 'AP';
  day: number;
  partner: string;
  partnerId: string; // region id (AR) or vendor id (AP)
  ref: string;
  currency: Currency;
  fcAmount: number;
  fcOpen: number;
  bookedINR: number; // carrying value of the open part in ₹
  dueDay: number;
  payDay: number; // AR only: when customer will actually pay
  termId?: string;
  msme?: boolean;
  status: 'open' | 'cleared';
  clearedDay?: number;
  clearingJe?: number;
  blocked?: boolean;
  /** credit memo requested – a documented dispute, so no credit hold */
  disputed?: boolean;
  discountPct?: number;
  discountUntil?: number;
  poId?: string;
  docNo?: string;
  /** AR: the delivery behind this invoice was late */
  late?: boolean;
  /** AR: customer deducted part of this invoice – the message that handles it */
  claimMsg?: string;
  /** AR: a deduction or extension was already handled for this invoice */
  handled?: boolean;
}

export interface ForwardContract {
  id: string;
  day: number;
  currency: FxCurrency;
  direction: 'sell' | 'buy';
  amountFC: number;
  rate: number;
  maturity: number;
  carriedMTM: number;
  status: 'open' | 'settled';
  settleSpot?: number;
  result?: number;
}

export type NewsCategory = 'logistics' | 'fx' | 'demand' | 'quality' | 'cost' | 'credit' | 'policy' | 'system' | 'ops';

export type Severity = 'info' | 'positive' | 'warning' | 'critical';

export interface NewsItem {
  id: number;
  day: number;
  headline: string;
  detail?: string;
  category: NewsCategory;
  severity: Severity;
  /** set when the news comes from a scheduled disruption (scenario event) */
  event?: string;
  /** the event deserves a pop-up notification (events that open a message do not) */
  notify?: boolean;
}

// ── Effects & scenario ───────────────────────────────────────
export type Effect =
  | { kind: 'transitDelay'; lanes: LaneId[]; days: number; hub?: HubId }
  | { kind: 'freight'; lanes: LaneId[]; factor: number }
  | { kind: 'demand'; region: RegionId | 'ALL'; product: ProductId | 'ALL'; factor: number }
  | { kind: 'defect'; vendorId: string; add: number }
  | { kind: 'capacity'; hub: HubId; factor: number }
  | { kind: 'stoDelay'; days: number }
  | { kind: 'payDelay'; region: RegionId; days: number };

export interface ActiveEffect {
  id: string;
  eventId: string;
  label: string;
  start: number;
  end: number;
  effect: Effect;
}

export type EventOp =
  | { op: 'fx'; currency: FxCurrency; pct: number }
  | { op: 'effect'; effect: Effect; duration: number; applyToTransit?: boolean; label: string }
  | { op: 'price'; material: MaterialId; scope: 'domestic' | 'import' | 'all'; pct: number }
  | { op: 'bcd'; material: MaterialId; rate: number }
  | { op: 'rates'; repoDelta: number }
  | { op: 'antiDumping'; material: MaterialId; country: string; rate: number }
  | { op: 'offer'; region: RegionId; product: ProductId; qty: number; premiumPct: number; dueInDays: number; expiresIn: number }
  | { op: 'writeOff'; region: RegionId; pct: number }
  | { op: 'delayOpenAR'; region: RegionId; days: number }
  /** a supplier announces a price increase (inbox message) */
  | { op: 'vendorPrice'; vendorId: string; materials: MaterialId[]; pct: number; from: string; reason: string }
  /** a rival undercuts our list price in one market; the customer asks us to match (inbox message) */
  | { op: 'competitor'; rival: string; region: RegionId; product: ProductId; pct: number; duration: number }
  /** a customer asks for longer payment terms for a while (inbox message) */
  | { op: 'termsRequest'; region: RegionId; extraDays: number; duration: number; reason: string }
  /** a customer offers to pay all open invoices early against a discount (inbox message) */
  | { op: 'earlyPayOffer'; region: RegionId; pct: number };

export interface ScenarioEvent {
  id: string;
  date: string;
  day: number;
  /** a market move (FX, rates, freight, metal prices) – skipped when the real market is replayed */
  market?: boolean;
  category: NewsCategory;
  severity: Severity;
  headline: string;
  detail: string;
  ops: EventOp[];
  pause?: boolean;
}

// ── Messages from customers & suppliers (inbox) ──────────────
export type MessageKind =
  | 'supplierPrice'
  | 'competitor'
  | 'customerTerms'
  | 'earlyPay'
  | 'deduction'
  | 'payExtension'
  | 'supplierDelay'
  | 'msmeReminder'
  | 'orderCut'
  | 'info';

export interface MessageChoice {
  id: string;
  label: string;
  /** what the student can expect (qualitative – never the hidden odds) */
  note: string;
}

export interface InboxMessage {
  id: string;
  day: number;
  kind: MessageKind;
  from: { person: string; org: string; party: 'customer' | 'supplier' | 'internal'; partnerId?: string };
  subject: string;
  body: string[];
  /** a colleague's comment on the message (person id from story.ts) */
  note?: { who: string; text: string };
  choices: MessageChoice[];
  /** applied automatically if there is no reply by the deadline */
  defaultChoice?: string;
  deadline?: number;
  status: 'open' | 'answered' | 'expired' | 'info';
  read?: boolean;
  answer?: string;
  answeredDay?: number;
  outcome?: string;
  outcomeTone?: 'positive' | 'negative' | 'neutral';
  /** payload for the resolution (ids, amounts) */
  data: Record<string, string | number>;
}

export interface VendorRelation {
  /** relationship 0–100: on-time payment builds it; late payment, holds and hard refusals erode it */
  rel: number;
  /** agreed price changes: material, % change, effective day */
  priceSteps: { m: MaterialId; pct: number; from: number }[];
  /** the vendor serves other customers first until this day (on-time reliability lower) */
  slowUntil: number;
  /** grace agreed on overdue invoices – no credit hold until this day */
  graceUntil: number;
}

export interface CompetitorMove {
  id: string;
  rival: string;
  region: RegionId;
  product: ProductId;
  /** rival's price as a share of our list price */
  priceIdx: number;
  from: number;
  until: number;
  ended?: boolean;
}

export interface CustomerRelation {
  /** extra payment days agreed for invoices issued until `extraUntil` */
  extraDays: number;
  extraUntil: number;
  /** last day a deduction / extension request was raised (cool-down) */
  lastClaim: number;
  lastExtension: number;
}

// ── Stats & summaries ────────────────────────────────────────
export interface QuarterStats {
  ordersClosed: number;
  ordersOTIF: number;
  ordersLate: number;
  ordersCancelled: number;
  unitsOrdered: number;
  unitsOnTime: number;
  unitsShipped: number;
  lostUnits: number;
  lostRevenue: number;
  ldPaid: number;
  stockoutDays: Record<ProductId, number>;
  holdingCost: number;
  overflowCost: number;
  idleCost: number;
  payrollCost: number;
  overtimeHours: number;
  overtimePremium: number;
  hoursUsed: number;
  hoursAvailable: number;
  defectUnits: number;
  qualityLoss: number;
  importSavings: number;
  importReceiptsValue: number;
  domesticReceiptsValue: number;
  purchasesValue: number;
  itcBlocked: number;
  expediteCost: number;
  stoCost: number;
  fxRealised: number;
  fxUnrealised: number;
  fxHedge: number;
  odInterest: number;
  msmeInterest: number;
  daysInOD: number;
  daysOverLimit: number;
  minCash: number;
  gstPaid: number;
  gstRefundClaimed: number;
  exportTurnover: number;
  domesticTurnover: number;
  posCreated: number;
  autoPOs: number;
  prodOrders: number;
  forwardsBooked: number;
  eventsSeen: string[];
  offersAccepted: number;
  offersDeclined: number;
  eventDelayedPOs: number;
  expeditedPOs: number;
  badDebts: number;
  inventorySum: number; // Σ daily inventory value (for average)
  daysElapsed: number;
  incentivesEarned: number;
  scripsUsed: number;
  fxMargin: number;
  eefcRetainedINR: number;
  msmeDisallowance: number;
  otCapHit: string[];
  invoicesPosted: number;
  invoicesBlocked: number;
  varianceAccepted: number;
  creditMemos: number;
  discountsTaken: number;
  discountsMissed: number;
  creditBlocks: number;
  creditReleasesManual: number;
  grirCleared: number;
  /** early (discounted) payments whose net due date falls after the quarter end – counted back into DPO */
  earlyPaid: { amount: number; due: number }[];
  minDrawingPower: number;
  /** messages answered / left to their default */
  msgAnswered: number;
  msgMissed: number;
  /** customer deductions accepted as credit notes, and deductions recovered by insisting */
  claimsINR: number;
  claimsRecoveredINR: number;
  /** supplier price rises: accepted, negotiated down, refused */
  priceRises: { accepted: number; negotiated: number; failed: number; refused: number };
  /** competitor attacks: how we answered */
  rivalReplies: string[];
  turnoverByReg: Record<RegCode, { domestic: number; export: number }>;
}

export interface PLLine { key: string; label: string; value: number; level: 0 | 1 | 2; strong?: boolean }

export interface Insight { tone: 'positive' | 'negative' | 'neutral'; title: string; text: string }

export interface QuarterSummary {
  quarter: number;
  fromDay: number;
  toDay: number;
  revenue: number;
  grossProfit: number;
  ebit: number;
  pbt: number;
  pat: number;
  opMargin: number;
  closingCash: number;
  openingCash: number;
  workingCapital: number;
  inventoryValue: number;
  otif: number;
  fillRate: number;
  dso: number;
  dio: number;
  dpo: number;
  ccc: number;
  score: number;
  scoreParts: { profit: number; service: number; liquidity: number; efficiency: number };
  grade: string;
  stats: QuarterStats;
  cashFlow: Record<CashCategory, number>;
  pl: PLLine[];
  insights: Insight[];
  recommendations: string[];
  decisionsByModule: Record<string, number>;
}

export interface DecisionEntry {
  id: number;
  day: number;
  quarter: number;
  module: ModuleId;
  action: string;
  detail: string;
  cash: number;
  /** same key on the same day overwrites the entry (e.g. price nudges) */
  mergeKey?: string;
}

export interface ReorderRule {
  enabled: boolean;
  rop: number;
  qty: number;
  vendorId: string;
  hub: HubId;
}

export interface Settings {
  price: Record<RegionId, Record<ProductId, number>>; // price index (1 = list)
  terms: Record<RegionId, string>;
  priority: PriorityRule;
  partial: boolean;
  overtime: Record<HubId, boolean>;
  reorder: Record<MaterialId, ReorderRule>;
  /** share of EUR / USD export receipts kept in the EEFC account */
  eefcRetention: Record<FxCurrency, number>;
  /** F110 payment run: pay on net due date, or early when a cash discount is available */
  paymentStrategy: 'DUE' | 'DISCOUNT';
  /** UKM_BP customer credit limits (₹) */
  creditLimit: Record<RegionId, number>;
}

export type CloseTask = 'GRIR' | 'FX' | 'TAX' | 'TB';

export interface Closure { day: number; otif: boolean; qty: number; onTime: number }

export interface HistoryPoint {
  day: number;
  cash: number;
  usd: number;
  eur: number;
  inv: number;
  demand: number;
  shipped: number;
  otif30: number;
  limit: number;
}

export type MarketMode = 'SIM' | 'HISTORY';

export type MetalId = 'cu' | 'al' | 'zn';

export interface TrainingRecord {
  /** lesson ids the student has opened */
  read: string[];
  attempts: number;
  /** best knowledge-check score, out of `of` */
  best: number;
  of: number;
  last?: number;
  /** ISO time of the first passing attempt */
  passedAt?: string;
}

export interface SimState {
  version: number;
  seed: number;
  /** SIM = simulated market from the seed; HISTORY = replay of the real FY 2025-26 market */
  marketMode: MarketMode;
  /** the student has seen the opening briefing */
  briefed?: boolean;
  /** pre-game training: lessons opened and knowledge-check results (kept when a new year starts) */
  training?: TrainingRecord;
  rng: number;
  day: number;
  finished: boolean;
  pendingDebrief: number | null;
  pauseToken: number;
  fx: Record<FxCurrency, number>;
  fxAnchor: Record<FxCurrency, number>;
  market: {
    priceFactor: Record<MaterialId, { domestic: number; import: number }>;
    /** container-freight index per lane (1.00 = level at the start of the year) */
    freightIndex: Record<LaneId, number>;
    /** freight index a week ago (for news) */
    freightRef: number;
    /** last month's average metal prices, US$ per tonne */
    metals: Record<MetalId, number>;
    metalsMonth: string;
    /** metal-linked vendor price factor by material and invoice currency (monthly revision) */
    metalFactor: Record<MaterialId, Record<Currency, number>>;
    bcd: Record<MaterialId, number>;
    /** anti-dumping duty as % of assessable value, keyed "MATERIAL:Country" */
    antiDumping: Record<string, number>;
    repoRate: number;
    bankRate: number;
    odRate: number;
    /** sanctioned cash-credit limit */
    odLimit: number;
    /** drawing power from the latest monthly stock statement */
    drawingPower: number;
  };
  balances: Record<AccountId, number>;
  quarterOpening: Record<AccountId, number>;
  journal: JournalEntry[];
  nextJe: number;
  inventory: Record<HubId, Record<ItemId, number>>;
  map: Record<ItemId, number>; // moving average price (₹/unit)
  pos: PurchaseOrder[];
  prodOrders: ProductionOrder[];
  transfers: StockTransfer[];
  salesOrders: SalesOrder[];
  offers: CustomerOffer[];
  /** messages from customers and suppliers */
  inbox: InboxMessage[];
  partners: {
    vendors: Record<string, VendorRelation>;
    customers: Record<RegionId, CustomerRelation>;
    rivals: CompetitorMove[];
  };
  arItems: OpenItem[];
  apItems: OpenItem[];
  forwards: ForwardContract[];
  vendorHold: Record<string, boolean>;
  gst: {
    reg: Record<RegCode, GstLedger>;
    pending: { label: string; reg: Record<RegCode, GstLedger> } | null;
    refunds: { amount: number; day: number; reg: RegCode }[];
    refundClaimedQuarter: number | null;
  };
  eefc: Record<FxCurrency, { fc: number; bookedINR: number }>;
  incentives: { drawbackPending: { amount: number; day: number }[]; rodtepPending: { amount: number; day: number }[]; scrips: number };
  otUsedQ: Record<HubId, number>;
  advanceTaxPaid: number;
  effects: ActiveEffect[];
  firedEvents: string[];
  news: NewsItem[];
  nextNews: number;
  demandAcc: Record<RegionId, Record<ProductId, number>>;
  settings: Settings;
  reputation: Record<RegionId, number>;
  closures: Closure[];
  history: HistoryPoint[];
  today: { demand: number; shipped: number };
  stats: QuarterStats;
  cashFlow: Record<CashCategory, number>;
  quarterOpeningCash: number;
  quarters: QuarterSummary[];
  taxProvidedYTD: number;
  decisions: DecisionEntry[];
  counters: { po: number; so: number; prod: number; sto: number; fwd: number; item: number; offer: number; decision: number; gr: number; miro: number; dlv: number; pgi: number; bill: number; vinv: number; msg: number };
  /** quarter-end closing cockpit in progress */
  closing: { quarter: number; done: CloseTask[]; je: Partial<Record<CloseTask, number>> } | null;
  student: { name: string; roll: string; batch: string };
  tutorial: {
    enabled: boolean;
    visited: string[];
    /** guide steps the student chose to skip */
    skipped?: string[];
    /** hint id → snoozed until this day */
    snoozed?: Record<string, number>;
    /** number of clues the student opened (shown in the report) */
    clues?: number;
  };
  toast: { id: number; tone: 'success' | 'error' | 'info'; text: string } | null;
}

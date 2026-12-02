// ─────────────────────────────────────────────────────────────
// The story students step into: the company's history, the people
// they work with, the managing director's memos each quarter and a
// glossary. All people and companies are fictional.
// ─────────────────────────────────────────────────────────────
import type { ModuleId } from '../engine/types';

export interface Person {
  id: string;
  name: string;
  role: string;
  initials: string;
  module: ModuleId | null;
  color: string;
  says: string;
  watch: string;
}

export const MD: Person = {
  id: 'md',
  name: 'Leela Menon',
  role: 'Managing Director',
  initials: 'LM',
  module: null,
  color: '#354a5f',
  says: 'I built this company one customer at a time. I need someone who can see the whole chain – from a brass bar in Pune to a euro landing in our bank – and make it work as one.',
  watch: 'The quarterly board review: profit, on-time delivery, cash and working capital.',
};

export const TEAM: Person[] = [
  {
    id: 'fico',
    name: 'Arjun Nair',
    role: 'Finance Controller',
    initials: 'AN',
    module: 'fico',
    color: '#0a6ed1',
    says: 'Our bank will lend us ₹1.5 crore on paper, but only against paid stock and young receivables. Half our sales are in euros and dollars – and we have never hedged.',
    watch: 'Cash, the cash-credit limit, FX exposure, GST filings and closing the books each quarter.',
  },
  {
    id: 'mm',
    name: 'Fatima Shaikh',
    role: 'Purchase Manager',
    initials: 'FS',
    module: 'mm',
    color: '#2b7d2b',
    says: 'Imports are cheaper on paper. Add freight, duty, a month at sea and a 30 % advance to China, and the answer changes. And please – check supplier invoices before we pay them.',
    watch: 'Raw-material stock, supplier choice on landed cost, purchase orders and invoice verification.',
  },
  {
    id: 'pp-kochi',
    name: 'Joseph Varghese',
    role: 'Plant Head, Kochi',
    initials: 'JV',
    module: 'pp',
    color: '#c35500',
    says: 'Thirteen people, one shift, Monday to Saturday. If there is nothing to build, I still pay them. If you want more, overtime is double pay – and the law caps it.',
    watch: 'Production orders, capacity and overtime, stock transfers between plants.',
  },
  {
    id: 'pp-pune',
    name: 'Sneha Kulkarni',
    role: 'Plant Head, Pune',
    initials: 'SK',
    module: 'pp',
    color: '#c35500',
    says: 'Controllers need microcontrollers and enclosures in the same week. One missing part and the whole batch waits.',
    watch: 'Material requirements planning, batch sizes and the Pune warehouse.',
  },
  {
    id: 'sd',
    name: 'Rahul Mehta',
    role: 'Head of Sales & Exports',
    initials: 'RM',
    module: 'sd',
    color: '#7b3fbf',
    says: 'Germany and the Gulf will pay a good price – if we deliver on the date we promised. Customers can always buy from someone else.',
    watch: 'Prices, payment terms, customer credit limits and delivering on time.',
  },
];

export const TIMELINE: { year: string; text: string }[] = [
  { year: '2009', text: 'Leela Menon starts Malabar Precision in a rented shed in Kakkanad, Kochi, machining brass valves for spice and rubber processors in Kerala.' },
  { year: '2014', text: 'First export order: Südwerk Anlagentechnik GmbH in Germany buys the Apex Industrial Valve for process plants.' },
  { year: '2019', text: 'A second plant opens in Chakan MIDC, Pune, to assemble the Smart Grid Controller for power utilities.' },
  { year: '2023', text: 'Al Noor Trading LLC in Dubai becomes the Gulf distributor. Exports reach half of sales.' },
  { year: '2026-27', text: 'A difficult year. Sales grew, but deliveries were often late, an MSME supplier was paid after 45 days and claimed interest, and a euro slump wiped out the export margin. The bank asked for monthly stock statements.' },
  { year: 'FY 2027-28', text: 'The company moves its planning into SAP. You join as Planning & Finance Lead – and the board gives you the cockpit.' },
];

/** The MD's welcome letter, shown on day 0 */
export const WELCOME_LETTER: string[] = [
  'Welcome to Malabar. Our financial year starts on Thursday, 1 April 2027 – your first day with us.',
  'Last year taught us a hard lesson: a company can grow its sales and still run short of cash. We shipped late, paid suppliers late and left our foreign-currency income unprotected. The board has given us one year to show that we can plan properly.',
  'From today you are our Planning & Finance Lead. You will run the SAP cockpit for both plants: what we buy and from whom, what we build and where, what we charge, how we get paid and how we close the books. Every decision you take posts straight into our accounts.',
  'The board will review your results every quarter. Grow exports, deliver on time, stay inside the bank limit – and know why the numbers moved.',
];

export const BOARD_TARGETS: { title: string; weight: number; text: string }[] = [
  { title: 'Profitability', weight: 35, text: 'Operating margin (EBIT ÷ net revenue). Full marks at 18 %.' },
  { title: 'Service', weight: 30, text: 'On-time-in-full deliveries (OTIF). Full marks at 98 %, nothing below 70 %.' },
  { title: 'Liquidity', weight: 20, text: 'Points are lost for every day in the overdraft and – much more – every day above the usable bank limit, and for paying MSME suppliers late.' },
  { title: 'Working capital', weight: 15, text: 'Cash conversion cycle (inventory days + receivable days − payable days). Full marks at 45 days or less, nothing at 120.' },
];

export const FIRST_WEEK: { module: ModuleId; text: string }[] = [
  { module: 'overview', text: 'Read the situation inbox on Home – it lists what needs attention today.' },
  { module: 'mm', text: 'In Materials, check how many days of stock you have. Domestic parts arrive in 4–6 days, imports in 3–5 weeks.' },
  { module: 'pp', text: 'In Production, release the first production orders – there are only about two weeks of parts and a few days of finished goods.' },
  { module: 'sd', text: 'In Sales, look at prices, payment terms and credit limits for India, Germany and the Gulf before the first orders arrive.' },
  { module: 'fico', text: 'In Finance, look at the cash flow and the FX desk: how much of your income is in euros and dollars?' },
  { module: 'overview', text: 'Press Step +1d a few times and watch what happens. Nothing is irreversible on day 1 – but everything is recorded.' },
];

export interface QuarterMemo {
  title: string;
  ahead: string[];
}
/** The MD's memo after each quarter's board review, looking ahead to the next quarter */
export const QUARTER_MEMOS: Record<number, QuarterMemo> = {
  1: {
    title: 'Looking ahead to Q2 (July – September)',
    ahead: [
      'The monsoon arrives in Kerala: expect power cuts in Kochi and slower trucks between the plants.',
      'Container freight changes from week to week – check landed cost before every import order, not once a quarter.',
      'The festive season starts in late September and Diwali falls on 29 October. Indian customers order early – build stock before the rush, not during it.',
      'Watch the government’s trade notices on Chinese aluminium, and keep capacity in reserve for urgent export enquiries.',
    ],
  },
  2: {
    title: 'Looking ahead to Q3 (October – December)',
    ahead: [
      'The festive peak runs into November. The plants close for Diwali, but customers still expect their goods.',
      'A competitor is planning a push on valves in India. Decide now whether you will defend price or margin.',
      'There are rumours that one of our distributors is short of cash. Look at the age of your receivables and your credit limits – before it is too late.',
      'Ports get congested at the year end. Leave extra time on imports into Cochin.',
    ],
  },
  3: {
    title: 'Looking ahead to Q4 (January – March)',
    ahead: [
      'The Gulf construction season begins and Al Noor expects more orders. Kochi supplies the Gulf – plan its capacity.',
      'The Union Budget on 1 February may change customs duties on electronic parts. Know which of your costs depend on it.',
      'The RBI meets in February. Your cash-credit rate is linked to the repo rate.',
      'Year end: the last advance-tax instalment is due by 15 March, and the books close on 31 March. Leave the business in a state you would want to inherit.',
    ],
  },
};

export const MEMO_OPENING = (grade: string, quarter: number): string => {
  if (grade === 'A') return `An excellent quarter. The board noticed – and so did the bank. Q${quarter} shows what this company can do when it plans ahead. Keep the discipline.`;
  if (grade === 'B') return `A solid quarter. We are on the right road, but the debrief shows where money and service leaked. Fix those before they become habits.`;
  if (grade === 'C') return `A mixed quarter. Some decisions worked, others cost us. The board is patient, but not for ever – read the debrief carefully and change what did not work.`;
  return `A hard quarter. I will be honest: the board is worried, and so is the bank. Every problem in the debrief has a cause you can control. Start with cash and on-time delivery.`;
};

export const FINAL_MEMO = (grade: string): string =>
  grade === 'A' || grade === 'B'
    ? 'The year is closed. You took over a company that was growing into trouble and leave it with a plan, a process and numbers it can explain. Thank you – download your session report and keep it.'
    : 'The year is closed. It was not an easy one, and the numbers show it. What matters now is that you can explain why they moved and what you would do differently. Download your session report – your debriefs are the best part of it.';

// ── Glossary ────────────────────────────────────────────────
export interface GlossaryTerm {
  term: string;
  area: 'General' | 'Finance' | 'Purchasing' | 'Production' | 'Sales' | 'India tax & trade';
  meaning: string;
}

export const GLOSSARY: GlossaryTerm[] = [
  { term: 'ERP', area: 'General', meaning: 'Enterprise Resource Planning – one system and one database for purchasing, production, sales and accounting, so that every business event updates the books automatically.' },
  { term: 'SAP modules (FI/CO, MM, PP, SD)', area: 'General', meaning: 'Financial Accounting & Controlling, Materials Management, Production Planning and Sales & Distribution – the four areas of this cockpit.' },
  { term: 'Transaction code (T-code)', area: 'General', meaning: 'The short code an SAP user types to open a task, e.g. ME21N to create a purchase order. Shown on the dark chips in the cockpit.' },
  { term: 'Document flow', area: 'General', meaning: 'The chain of documents behind one order – e.g. order → delivery → goods issue → invoice → payment. Click any order number to see it.' },
  { term: 'OTIF', area: 'Sales', meaning: 'On time, in full: the share of orders delivered completely by the promised date.' },
  { term: 'Backlog', area: 'Sales', meaning: 'Customer orders received but not yet delivered.' },
  { term: 'Liquidated damages (LD)', area: 'Sales', meaning: 'A contractual penalty deducted by the customer for late delivery, usually a % of value per day or week.' },
  { term: 'Payment terms (Net 30, Net 60)', area: 'Sales', meaning: 'Days the customer has to pay after the invoice. Longer terms win orders but delay cash.' },
  { term: 'Credit limit & credit block', area: 'Sales', meaning: 'The most a customer may owe you (unpaid invoices + open orders). An order that would exceed it is blocked until the customer pays or you release it.' },
  { term: 'Goods issue & billing', area: 'Sales', meaning: 'Goods issue takes the goods out of stock (cost of goods sold); billing creates the customer invoice (revenue and receivable).' },
  { term: 'Bill of materials (BOM)', area: 'Production', meaning: 'The list of parts in one product – an Apex valve needs 2 brass cores and 1 seal kit.' },
  { term: 'MRP', area: 'Production', meaning: 'Material requirements planning: from the demand forecast and stock, work out what to build and what parts to buy, and when.' },
  { term: 'Capacity & overtime', area: 'Production', meaning: 'Labour hours available per day. Unused paid hours are idle cost; overtime costs double and is capped at 144 hours per worker per quarter.' },
  { term: 'Stock transport order (STO)', area: 'Production', meaning: 'Moving stock between your own plants – here Kochi ⇄ Pune, which under GST is a taxable inter-state supply.' },
  { term: 'Lead time', area: 'Purchasing', meaning: 'Days from placing a purchase order to having the goods in stock – including the supplier’s dispatch, transport and customs.' },
  { term: 'Reorder point & safety stock', area: 'Purchasing', meaning: 'Order again when stock falls to the usage during the lead time plus a buffer (safety stock) for delays and demand spikes.' },
  { term: 'Landed cost', area: 'Purchasing', meaning: 'The true cost of a part in your warehouse: price + freight + insurance + customs duty + clearing charges + FX conversion cost + cost of rejects.' },
  { term: 'Goods receipt (MIGO) & GR/IR', area: 'Purchasing', meaning: 'Receiving goods puts them into stock at the PO price against a GR/IR clearing account – a temporary liability until the supplier’s invoice arrives.' },
  { term: 'Three-way match (MIRO)', area: 'Purchasing', meaning: 'Checking the supplier invoice against the purchase order (price) and the goods receipt (quantity). Mismatches are blocked for payment.' },
  { term: 'Credit memo', area: 'Purchasing', meaning: 'A document from the supplier reducing what you owe – the usual fix for an over-billed invoice.' },
  { term: 'Payment run (F110)', area: 'Finance', meaning: 'The automatic job that pays due supplier invoices. It can pay early to earn a cash discount (e.g. 2 % if paid within 10 days).' },
  { term: 'Moving average price', area: 'Finance', meaning: 'Stock valuation that re-averages the unit cost after every receipt. Cost of goods sold uses it.' },
  { term: 'EBIT / operating margin', area: 'Finance', meaning: 'Earnings before interest and tax, and as a % of net revenue. EBITDA also adds back depreciation.' },
  { term: 'Cash conversion cycle', area: 'Finance', meaning: 'Inventory days + receivable days − payable days: how long cash is tied up between paying for parts and collecting from customers.' },
  { term: 'Cash credit & drawing power', area: 'Finance', meaning: 'An overdraft-style bank loan. You may draw only up to drawing power: 75 % of paid-for stock + 60 % of receivables under 90 days, reset monthly.' },
  { term: 'Repo-linked rate (EBLR)', area: 'Finance', meaning: 'The loan rate is the RBI repo rate plus a fixed spread, so it changes when the RBI changes the repo rate.' },
  { term: 'FX exposure & forward contract', area: 'Finance', meaning: 'Money you will receive or pay in euros/dollars is exposed to the exchange rate. A forward fixes the rate today for a future date.' },
  { term: 'EEFC account', area: 'Finance', meaning: 'Exchange Earners’ Foreign Currency account: an exporter can keep foreign currency and use it to pay imports without converting twice.' },
  { term: 'FX revaluation (Ind AS 21)', area: 'Finance', meaning: 'At period end, open foreign-currency receivables and payables are restated at the closing rate; the difference is an unrealised gain or loss.' },
  { term: 'Period-end close', area: 'Finance', meaning: 'The steps that finish a quarter’s books: clear GR/IR, revalue FX, provide tax, check the trial balance, close the period.' },
  { term: 'GST – CGST, SGST, IGST', area: 'India tax & trade', meaning: 'Goods and Services Tax at 18 % on these products: CGST + SGST within a state, IGST between states and on imports.' },
  { term: 'Input tax credit (ITC)', area: 'India tax & trade', meaning: 'GST paid on purchases, set off against GST collected on sales. Lost if the supplier’s GSTIN is not valid.' },
  { term: 'GSTR-3B', area: 'India tax & trade', meaning: 'The monthly GST return, filed by the 20th for each state registration (GSTIN).' },
  { term: 'Zero-rated export (LUT)', area: 'India tax & trade', meaning: 'Exports carry no GST under a Letter of Undertaking; unused input credit can be claimed back as a refund.' },
  { term: 'Customs duty (BCD, SWS, AIDC)', area: 'India tax & trade', meaning: 'Basic Customs Duty on imports, plus the Agriculture Infrastructure and Development Cess on some goods and a 10 % Social Welfare Surcharge on those duties. IGST paid on imports is claimable as input credit.' },
  { term: 'RoDTEP & duty drawback', area: 'India tax & trade', meaning: 'Export incentives that refund embedded taxes and duties as a % of export value – as transferable e-scrips (RoDTEP) or cash (drawback).' },
  { term: 'MSMED Act – 45-day rule', area: 'India tax & trade', meaning: 'Micro and small suppliers must be paid within the agreed days (max 45). Late payment carries compound interest at 3× the RBI Bank Rate, and unpaid dues are not tax-deductible (s.43B(h)).' },
];

// ── People at customers and suppliers who write to you (Messages) ──
export const CONTACTS: Record<string, { person: string; title: string }> = {
  IN: { person: 'Vikram Bhatia', title: 'Purchase Head, Bharat Industrial Distributors' },
  EU: { person: 'Katrin Vogel', title: 'Strategic Buyer, Südwerk Anlagentechnik' },
  GCC: { person: 'Yusuf Al Hashimi', title: 'Procurement Manager, Al Noor Trading' },
  V100: { person: 'Prakash Joshi', title: 'Sales Manager, Deccan Precision Castings' },
  V110: { person: 'R. Senthil Kumar', title: 'Director, Kovai Electro Components' },
  V120: { person: 'Mitesh Patel', title: 'Proprietor, Shree Ganesh Engineering Works' },
  V200: { person: 'Joris de Vries', title: 'Account Manager, Rotterdam Brass & Seals' },
  V210: { person: 'Lily Zhang', title: 'Export Sales, Shenzhen HexaTech' },
  V220: { person: 'Kevin Wu', title: 'Trading Manager, Ningbo QuickParts' },
};

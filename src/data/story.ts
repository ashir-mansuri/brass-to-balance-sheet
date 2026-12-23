// The story students step into: the company's history, the people
// they work with, the managing director's memos each quarter and a
// glossary. All people and companies are fictional.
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
  says: 'I built this company customer by customer. What we need now is one person who follows an order the whole way, from buying the brass to getting paid in euros.',
  watch: 'Profit, on-time delivery, cash and working capital at the quarterly board review.',
};

export const TEAM: Person[] = [
  {
    id: 'fico',
    name: 'Arjun Nair',
    role: 'Finance Controller',
    initials: 'AN',
    module: 'fico',
    color: '#0a6ed1',
    says: 'On paper we can borrow ₹1.5 crore. In practice the bank counts only stock we have paid for and invoices under 90 days old. And half our sales are in euros and dollars, which we have never hedged.',
    watch: 'Cash, the bank limit, currency exposure, GST and the quarterly close.',
  },
  {
    id: 'mm',
    name: 'Fatima Shaikh',
    role: 'Purchase Manager',
    initials: 'FS',
    module: 'mm',
    color: '#2b7d2b',
    says: 'Imports look cheaper until you add freight, duty, a month at sea and a 30 % advance to China. Also, please check the supplier invoices before we pay them. Some of them are wrong.',
    watch: 'Stock of parts, choice of supplier, purchase orders and supplier invoices.',
  },
  {
    id: 'pp-kochi',
    name: 'Joseph Varghese',
    role: 'Plant Head, Kochi',
    initials: 'JV',
    module: 'pp',
    color: '#c35500',
    says: 'I have thirteen people on one shift, Monday to Saturday, and I pay them even when there is nothing to build. Overtime costs double, and the law limits how much I can ask for.',
    watch: 'Production orders, capacity, overtime and stock transfers.',
  },
  {
    id: 'pp-pune',
    name: 'Sneha Kulkarni',
    role: 'Plant Head, Pune',
    initials: 'SK',
    module: 'pp',
    color: '#c35500',
    says: 'A controller needs one microcontroller and one enclosure. If either is missing, the whole batch waits.',
    watch: 'Planning of parts, batch sizes and the Pune warehouse.',
  },
  {
    id: 'sd',
    name: 'Rahul Mehta',
    role: 'Head of Sales & Exports',
    initials: 'RM',
    module: 'sd',
    color: '#7b3fbf',
    says: 'Germany and the Gulf pay well if we deliver on the day we promised. If we don’t, they have other suppliers.',
    watch: 'Prices, payment terms, credit limits and on-time delivery.',
  },
];

export const TIMELINE: { year: string; text: string }[] = [
  { year: '2009', text: 'Leela Menon rents a shed in Kakkanad, Kochi, and starts machining brass valves for spice and rubber processors in Kerala.' },
  { year: '2014', text: 'First export order. Südwerk Anlagentechnik GmbH in Germany buys the Apex Industrial Valve.' },
  { year: '2019', text: 'A second plant opens in Chakan MIDC, Pune, to assemble the Smart Grid Controller for power utilities.' },
  { year: '2023', text: 'Al Noor Trading LLC in Dubai becomes the Gulf distributor. Exports reach half of sales.' },
  { year: '2026-27', text: 'Sales grow, but many deliveries are late. An MSME supplier is paid after 45 days and claims interest. The euro falls and takes the export margin with it. The bank asks for a stock statement every month.' },
  { year: 'FY 2027-28', text: 'Planning moves to SAP, and you join as Planning & Finance Lead.' },
];

/** The MD's welcome letter, shown on day 0 */
export const WELCOME_LETTER: string[] = [
  'Welcome to Malabar. The new financial year starts tomorrow, Thursday 1 April 2027, and it is your first day with us.',
  'You should know how last year went. Sales grew, but we delivered late and paid some suppliers late. We also lost money when the euro fell, because we had not hedged. The bank now asks us for a stock statement every month.',
  'As Planning & Finance Lead you will run both plants from the SAP system. You decide what we buy and from whom, what each plant builds, what we charge and how we use our cash. You also close the books each quarter. Whatever you decide is posted to our accounts.',
  'The board meets at the end of every quarter. We want more exports, deliveries on time and no days above the bank limit. When a number moves, please be ready to tell us why.',
];

export const BOARD_TARGETS: { title: string; weight: number; text: string }[] = [
  { title: 'Profitability', weight: 35, text: 'Operating margin (EBIT ÷ net revenue). Full points at 18 %.' },
  { title: 'Service', weight: 30, text: 'Orders delivered on time in full (OTIF). Full points at 98 %, zero at 70 % or lower.' },
  { title: 'Liquidity', weight: 20, text: 'You lose 0.4 for each day in overdraft, 2 for each day above the usable bank limit, and 4 if interest on late MSME payments goes above ₹1,000.' },
  { title: 'Working capital', weight: 15, text: 'Cash conversion cycle (inventory days + receivable days − payable days). Full points at 45 days or less, zero at 120.' },
];

export const FIRST_WEEK: { module: ModuleId; text: string }[] = [
  { module: 'overview', text: 'Read the to-dos on My Home. They list what needs attention today.' },
  { module: 'mm', text: 'In Materials, check how many days of stock you have. Indian suppliers need 4 to 7 days, imports 3 to 5 weeks.' },
  { module: 'pp', text: 'In Production, release the first production orders. You have about two weeks of parts but only a few days of finished goods.' },
  { module: 'sd', text: 'In Sales, look at the prices, payment terms and credit limits for India, Germany and the Gulf before the first orders come in.' },
  { module: 'fico', text: 'In Finance, look at the cash flow. Then open Treasury & FX and see how much of your income is in euros and dollars.' },
  { module: 'overview', text: 'Press Step +1d a few times and see what happens. You can’t undo a decision, so start with small ones.' },
];

export interface QuarterMemo {
  title: string;
  ahead: string[];
}

/** The MD's memo after each quarter's board review, looking ahead to the next quarter */
export const QUARTER_MEMOS: Record<number, QuarterMemo> = {
  1: {
    title: 'Next quarter: Q2, July to September',
    ahead: [
      'The monsoon is coming to Kerala. Expect power cuts in Kochi and slower trucks between the plants.',
      'Container freight changes every week, so check the landed cost again before each import order.',
      'The festive season starts in late September, and Diwali is on 29 October. Indian customers order early, so build the stock before then.',
      'Watch the government’s trade notices on Chinese aluminium. Keep some capacity free for urgent export orders.',
    ],
  },
  2: {
    title: 'Next quarter: Q3, October to December',
    ahead: [
      'Festive demand runs into November. The plants close for Diwali, but customers will still want their goods.',
      'A competitor is planning a push on valves in India. Decide now whether you would cut the price or accept fewer orders.',
      'I hear that one of our distributors is short of cash. Check how old our receivables are and look at the credit limits.',
      'Ports are crowded at the end of the year. Allow extra time for imports into Cochin.',
    ],
  },
  3: {
    title: 'Next quarter: Q4, January to March',
    ahead: [
      'The construction season starts in the Gulf and Al Noor expects to order more. Kochi supplies the Gulf, so plan its capacity.',
      'The Union Budget on 1 February may change customs duty on electronic parts. Check which of our parts that would affect.',
      'The RBI meets in February. Our cash-credit rate moves with the repo rate.',
      'The last advance-tax instalment is due by 15 March, and the books close on 31 March. Please don’t leave unpaid bills and late orders for April.',
    ],
  },
};

export const MEMO_OPENING = (grade: string, quarter: number): string => {
  if (grade === 'A') return `Q${quarter} was a very good quarter. The board was pleased, and so was the bank. Please carry on planning this way.`;

  if (grade === 'B') return `A good quarter. The debrief shows where we still lost money or delivered late. Please fix those first.`;

  if (grade === 'C') return `A mixed quarter. Some decisions worked and some cost us money. Please read the debrief carefully, because the board will ask what has changed.`;

  return `This was a bad quarter. The board is worried, and so is the bank. Go through the debrief line by line, and start with cash and late deliveries.`;
};

export const FINAL_MEMO = (grade: string): string =>
  grade === 'A' || grade === 'B'
    ? 'The year is closed. When you joined, we were growing but short of cash. We are in better shape now, and I can explain our numbers to the board. Thank you. Please download your session report.'
    : 'The year is closed. It was a difficult one, and the numbers show it. The board will want to know what went wrong and what you would do differently. Your debriefs will help you answer that. Please download your session report.';

// Glossary
export interface GlossaryTerm {
  term: string;
  area: 'General' | 'Finance' | 'Purchasing' | 'Production' | 'Sales' | 'India tax & trade';
  meaning: string;
}

export const GLOSSARY: GlossaryTerm[] = [
  { term: 'ERP', area: 'General', meaning: 'Enterprise Resource Planning. One system and one database for purchasing, production, sales and accounting, so a goods receipt or an invoice updates the books by itself.' },
  { term: 'SAP modules (FI/CO, MM, PP, SD)', area: 'General', meaning: 'Financial Accounting & Controlling, Materials Management, Production Planning, and Sales & Distribution.' },
  { term: 'Transaction code (T-code)', area: 'General', meaning: 'The short code an SAP user types to open a screen, such as ME21N for a purchase order. You can type it in the search field at the top.' },
  { term: 'Document flow', area: 'General', meaning: 'All the documents that belong to one order, from the order itself to the payment. Click any order number to see it.' },
  { term: 'OTIF', area: 'Sales', meaning: 'On time, in full. The share of orders delivered complete by the promised date.' },
  { term: 'Backlog', area: 'Sales', meaning: 'Customer orders you have received but not delivered yet.' },
  { term: 'Liquidated damages (LD)', area: 'Sales', meaning: 'The penalty a customer deducts for late delivery, a percentage of the order value per day up to a cap.' },
  { term: 'Payment terms (Net 30, Net 60)', area: 'Sales', meaning: 'How many days the customer has to pay after the invoice. Longer terms bring more orders and later cash.' },
  { term: 'Credit limit & credit block', area: 'Sales', meaning: 'The most a customer may owe you, counting unpaid invoices and open orders. An order that goes over it is blocked until the customer pays, you raise the limit or you release the order.' },
  { term: 'Goods issue & billing', area: 'Sales', meaning: 'The goods issue takes the goods out of stock and books the cost of goods sold. Billing creates the customer’s invoice and books the revenue.' },
  { term: 'Bill of materials (BOM)', area: 'Production', meaning: 'The list of parts in one product. An Apex valve needs 2 brass cores and 1 seal kit.' },
  { term: 'MRP', area: 'Production', meaning: 'Material requirements planning. It compares the forecast with stock and open orders and works out what to build and which parts to buy.' },
  { term: 'Capacity & overtime', area: 'Production', meaning: 'Labour hours available per day. You pay for regular hours even if they are not used. Overtime costs double and is limited to 144 hours per worker per quarter.' },
  { term: 'Stock transport order (STO)', area: 'Production', meaning: 'Moving stock between Kochi and Pune. Under GST this is a taxable supply, because the plants are in different states.' },
  { term: 'Lead time', area: 'Purchasing', meaning: 'Days from placing a purchase order to having the goods in stock, including dispatch, transport and customs.' },
  { term: 'Reorder point & safety stock', area: 'Purchasing', meaning: 'The stock level at which you order again. It covers the use during the lead time, plus safety stock for delays and extra demand.' },
  { term: 'Landed cost', area: 'Purchasing', meaning: 'What a part costs by the time it is in your warehouse: price, freight, insurance, customs duty, clearing charges, currency conversion and rejects.' },
  { term: 'Goods receipt (MIGO) & GR/IR', area: 'Purchasing', meaning: 'The goods receipt puts parts into stock at the PO price. The other side of the entry goes to the GR/IR clearing account until the supplier’s invoice arrives.' },
  { term: 'Three-way match (MIRO)', area: 'Purchasing', meaning: 'Checking the supplier’s invoice against the purchase order for price and the goods receipt for quantity. If they don’t agree, the invoice is blocked for payment.' },
  { term: 'Credit memo', area: 'Purchasing', meaning: 'A document from the supplier that reduces what you owe, for example after an over-billed invoice.' },
  { term: 'Payment run (F110)', area: 'Finance', meaning: 'The automatic job that pays supplier invoices when they are due. It can also pay early to take a cash discount, for example 2 % within 10 days.' },
  { term: 'Moving average price', area: 'Finance', meaning: 'A way to value stock. The unit cost is averaged again after every receipt, and cost of goods sold uses that average.' },
  { term: 'EBIT / operating margin', area: 'Finance', meaning: 'Profit before interest and tax. Divided by net revenue it gives the operating margin. EBITDA also adds back depreciation.' },
  { term: 'Cash conversion cycle', area: 'Finance', meaning: 'Inventory days + receivable days − payable days. It is the time between paying for parts and being paid by customers.' },
  { term: 'Cash credit & drawing power', area: 'Finance', meaning: 'A bank overdraft. You can use it only up to the drawing power, which is 75 % of paid-for stock plus 60 % of receivables under 90 days. It is recalculated every month.' },
  { term: 'Repo-linked rate (EBLR)', area: 'Finance', meaning: 'The loan rate is the RBI repo rate plus a fixed spread, so it changes when the RBI changes the repo rate.' },
  { term: 'FX exposure & forward contract', area: 'Finance', meaning: 'Euros and dollars you will receive or pay are exposed to the exchange rate. A forward contract fixes the rate now for a later date.' },
  { term: 'EEFC account', area: 'Finance', meaning: 'Exchange Earners’ Foreign Currency account. An exporter can keep euros or dollars in it and pay for imports without converting twice.' },
  { term: 'FX revaluation (Ind AS 21)', area: 'Finance', meaning: 'At the end of the period, open foreign-currency items are valued at the closing rate. The difference is an unrealised gain or loss.' },
  { term: 'Period-end close', area: 'Finance', meaning: 'The steps that finish a quarter’s books: clear GR/IR, revalue foreign currency, provide for tax, check the trial balance and close the period.' },
  { term: 'GST (CGST, SGST, IGST)', area: 'India tax & trade', meaning: 'Goods and Services Tax, 18 % on these products. CGST and SGST apply within a state, IGST between states and on imports.' },
  { term: 'Input tax credit (ITC)', area: 'India tax & trade', meaning: 'GST you paid on purchases and can set off against GST on sales. You lose it if the supplier’s GSTIN is not valid.' },
  { term: 'GSTR-3B', area: 'India tax & trade', meaning: 'The monthly GST return, filed by the 20th for each state registration (GSTIN).' },
  { term: 'Zero-rated export (LUT)', area: 'India tax & trade', meaning: 'Exports carry no GST under a Letter of Undertaking. The unused input credit can be claimed back.' },
  { term: 'Customs duty (BCD, SWS, AIDC)', area: 'India tax & trade', meaning: 'Basic Customs Duty on imports, the Agriculture Infrastructure and Development Cess on some goods, and a 10 % Social Welfare Surcharge on both. The IGST paid on imports can be claimed as input credit.' },
  { term: 'RoDTEP & duty drawback', area: 'India tax & trade', meaning: 'Two export incentives that refund taxes and duties as a percentage of the export value. RoDTEP is paid in e-scrips that you can sell, drawback in cash.' },
  { term: 'MSMED Act, 45-day rule', area: 'India tax & trade', meaning: 'Micro and small suppliers must be paid by the agreed date, within 45 days at most. Late payment carries compound interest at 3× the RBI Bank Rate, and the amount can’t be deducted from taxable profit until it is paid (s.43B(h)).' },
];

// People at customers and suppliers who write to you (Messages)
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

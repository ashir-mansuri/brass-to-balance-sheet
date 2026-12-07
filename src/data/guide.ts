// ─────────────────────────────────────────────────────────────
// Guided mode: a step-by-step walk through the first quarter.
// Each step says who asks, why it matters, exactly what to do,
// and when it counts as done (checked automatically).
// ─────────────────────────────────────────────────────────────
import type { ModuleId, SimState } from '../engine/types';

export interface GuideStep {
  id: string;
  chapter: number;
  /** person id from story.ts */
  who: string;
  title: string;
  why: string;
  steps: string[];
  doneWhen: string;
  done: (s: SimState) => boolean;
  nav: { module: ModuleId; tab?: string; target?: string };
}

export const CHAPTERS = ['Get your bearings', 'Plan the first week', 'Run the business', 'Protect the money', 'Close the quarter'];

const did = (s: SimState, action: string) => s.decisions.some((d) => d.action === action);
const seen = (s: SimState, key: string) => s.tutorial.visited.includes(key);

export const GUIDE: GuideStep[] = [
  // ── Chapter 1 ──
  {
    id: 'cockpit',
    chapter: 1,
    who: 'md',
    title: 'Read My Home and your to-dos',
    why: 'Six numbers tell you whether the company is healthy. The inbox tells you what needs you today.',
    steps: [
      'Read the Insights cards on My Home: cash, board score, working capital, inventory, on-time delivery (OTIF), GST and operating margin.',
      'On My Home, move the mouse over a chart to read exact values.',
      'Read the To-Dos. Each card names the area (Materials, Production, Sales, Finance) where you act.',
    ],
    doneWhen: 'You have looked at My Home.',
    done: (s) => seen(s, 'overview'),
    nav: { module: 'overview', target: 'inbox' },
  },
  {
    id: 'stock',
    chapter: 1,
    who: 'mm',
    title: 'Count your days of stock',
    why: 'A plant without parts stands still – but every extra day of stock ties up cash and space.',
    steps: [
      'Open Materials › Stock & reorder points.',
      'For each part, note how many units each plant holds. Brass cores and seal kits are in Kochi; microcontrollers and enclosures in Pune.',
      'Compare with daily use (shown in Production › MRP) and with supplier lead times: domestic 4–6 days, imports 20–34 days.',
    ],
    doneWhen: 'You have opened Stock & reorder points.',
    done: (s) => seen(s, 'mm:stock'),
    nav: { module: 'mm', tab: 'stock', target: 'mm-stock' },
  },
  {
    id: 'vendors',
    chapter: 1,
    who: 'mm',
    title: 'Compare suppliers on landed cost',
    why: 'The cheapest price list is not always the cheapest part in your warehouse.',
    steps: [
      'Open Materials › Vendor comparison.',
      'Choose a material, an order quantity and the plant to deliver to.',
      'Read what each column adds to the price: freight, customs duty, bank FX margin, blocked GST credit, expected rejects.',
      'Then ask what the table does not show: lead time, advance payments, currency risk.',
    ],
    doneWhen: 'You have opened Vendor comparison.',
    done: (s) => seen(s, 'mm:vendors'),
    nav: { module: 'mm', tab: 'vendors', target: 'mm-vendors' },
  },
  // ── Chapter 2 ──
  {
    id: 'production',
    chapter: 2,
    who: 'pp-pune',
    title: 'Plan and release production',
    why: 'Build what customers will order, at the plant that has the parts – before finished goods run out.',
    steps: [
      'Open Production › MRP & demand forecast. Compare days of finished-goods cover with the forecast for each product.',
      'Open Production orders & capacity and use “Create production order”.',
      'Choose the product and the plant. Valves are usually built in Kochi and controllers in Pune, where their parts are stored.',
      'Pick a quantity your components and labour hours can support, then click Release order.',
    ],
    doneWhen: 'You have released a production order.',
    done: (s) => did(s, 'Create production order'),
    nav: { module: 'pp', tab: 'prod', target: 'pp-create' },
  },
  {
    id: 'po',
    chapter: 2,
    who: 'mm',
    title: 'Order parts before you run out',
    why: 'Parts ordered today arrive in about a week from India – or a month from abroad.',
    steps: [
      'Open Materials › Create purchase order.',
      'Choose the material, the supplier, the quantity (at least the minimum order) and the plant.',
      'Read the cost & cash preview: landed cost, any advance payment and the expected delivery date.',
      'Click Create purchase order.',
    ],
    doneWhen: 'You have created a purchase order.',
    done: (s) => did(s, 'Create purchase order'),
    nav: { module: 'mm', tab: 'po', target: 'mm-create-po' },
  },
  {
    id: 'rop',
    chapter: 2,
    who: 'mm',
    title: 'Automate routine reordering',
    why: 'A reorder point turns a daily worry into a rule – if the numbers behind it are right.',
    steps: [
      'Open Materials › Stock & reorder points and scroll to Reorder-point automation.',
      'For one material, set the reorder point: use during the lead time plus a few days of safety stock.',
      'Set a lot size, choose the supplier and plant, switch the rule on and click Save rule.',
      'The rule orders blindly. Review it when demand, prices or lead times change.',
    ],
    doneWhen: 'A reorder-point rule is switched on.',
    done: (s) => did(s, 'Reorder-point rule ON'),
    nav: { module: 'mm', tab: 'stock', target: 'mm-rop' },
  },
  {
    id: 'sales',
    chapter: 2,
    who: 'sd',
    title: 'Review prices, payment terms and credit limits',
    why: 'Price and terms drive demand – and decide how fast the money comes back.',
    steps: [
      'Open Sales › Pricing & demand. Each market reacts differently to price: India the most, Germany the least.',
      'Open Payment terms & delivery rules. Longer terms win orders but delay cash; LC terms are safer but cost fees.',
      'Open Credit management and compare each customer’s limit with what they owe and have on order.',
      'Change a setting only if you can explain why in one sentence.',
    ],
    doneWhen: 'You have looked at pricing and credit management.',
    done: (s) => seen(s, 'sd:pricing') && seen(s, 'sd:credit'),
    nav: { module: 'sd', tab: 'credit', target: 'sd-credit' },
  },
  // ── Chapter 3 ──
  {
    id: 'week1',
    chapter: 3,
    who: 'md',
    title: 'Run the first week',
    why: 'Plans meet reality: orders, deliveries, payments – and surprises.',
    steps: [
      'Press Step +1d in the bar at the bottom (or choose Skip 7 days in its speed menu). Watch your To-Dos – important news shows in the top-right corner and stays under the bell.',
      'After a few days, check whether orders are shipping (Sales › Open orders) and production is running (Production › Production orders).',
      'When something changes, stop and decide. The clock waits for you.',
    ],
    doneWhen: 'The calendar has reached day 7.',
    done: (s) => s.day >= 7,
    nav: { module: 'overview', target: 'clock' },
  },
  {
    id: 'docflow',
    chapter: 3,
    who: 'fico',
    title: 'Follow one order from start to cash',
    why: 'In an ERP every step is a document, and every document posts to the books.',
    steps: [
      'Open Sales › Open orders, switch the filter to “Closed / cancelled” and click a sales-order number.',
      'Read the document flow: order → delivery → goods issue → billing → payment.',
      'Keep “Show accounting entries” ticked to see the debit and credit behind each step.',
      'Try the same for a purchase order in Materials › Purchase orders.',
    ],
    doneWhen: 'You have opened the document flow of a sales order.',
    done: (s) => seen(s, 'docflow:SO'),
    nav: { module: 'sd', tab: 'orders', target: 'sd-orders' },
  },
  {
    id: 'miro',
    chapter: 3,
    who: 'mm',
    title: 'Check supplier invoices',
    why: 'Suppliers make mistakes – and a blocked invoice is not paid until someone decides.',
    steps: [
      'Open Materials › Invoice verification (MIRO).',
      'For a blocked invoice, compare the three lines: purchase order, goods receipt and invoice.',
      'Decide: request a credit memo (the supplier corrects it) or accept & release (you pay what was billed).',
      'No blocked invoices yet? Read “Goods received, invoice awaited” – that is your GR/IR balance.',
    ],
    doneWhen: 'You have opened Invoice verification.',
    done: (s) => seen(s, 'mm:miro'),
    nav: { module: 'mm', tab: 'miro', target: 'mm-miro' },
  },
  {
    id: 'messages',
    chapter: 3,
    who: 'sd',
    title: 'Answer a customer or supplier',
    why: 'Partners write when something changes – a price rise, a rival’s offer, a late shipment, a short payment. How you answer moves cost, cash and goodwill.',
    steps: [
      'When a message arrives the game pauses and Messages opens (top bar). The first one usually comes in late April.',
      'Read your colleague’s note under the message – it has the numbers you need.',
      'Use the link under the message to check the facts (stock, prices, what they owe us) before you decide.',
      'Choose a reply. Each one has a trade-off; there is rarely a perfect answer. Silence is an answer too – after the deadline the default applies.',
    ],
    doneWhen: 'You have replied to a message.',
    done: (s) => did(s, 'Reply to message'),
    nav: { module: 'overview', target: 'messages' },
  },
  {
    id: 'cash',
    chapter: 3,
    who: 'fico',
    title: 'Watch cash and the bank limit',
    why: 'If you reach the bank limit, supplier payments stop – and suppliers stop shipping.',
    steps: [
      'Open Finance › Cash flow.',
      'In the cash-credit card, compare the sanctioned limit with drawing power: 75 % of paid-for stock + 60 % of receivables under 90 days.',
      'In the automatic payment run, choose whether to pay on the due date or take cash discounts.',
    ],
    doneWhen: 'You have opened Cash flow.',
    done: (s) => seen(s, 'fico:cash'),
    nav: { module: 'fico', tab: 'cash', target: 'fi-credit' },
  },
  // ── Chapter 4 ──
  {
    id: 'fx',
    chapter: 4,
    who: 'fico',
    title: 'Decide on currency hedging',
    why: 'Half our income is in euros and dollars, and its rupee value changes every day.',
    steps: [
      'Open Treasury & FX in the top navigation.',
      'Read the open exposure per currency: receivables and expected orders, less what is already hedged.',
      'Book a forward for part of it (currency, amount, tenor) – or decide not to, and be able to say why.',
      'Forwards must be backed by real business (FEMA): you cannot hedge more than you are owed or expect.',
    ],
    doneWhen: 'You have booked a forward contract.',
    done: (s) => did(s, 'Book FX forward'),
    nav: { module: 'fx', target: 'fi-forward' },
  },
  {
    id: 'gst',
    chapter: 4,
    who: 'fico',
    title: 'Understand your GST position',
    why: 'Two state registrations mean two GST ledgers – and credit cannot move between them.',
    steps: [
      'Open Finance › GST & export incentives.',
      'Compare output tax and input credit for Kerala and Maharashtra.',
      'Note when GSTR-3B is due (the 20th) and whether an export refund can be claimed.',
      'Look at the export incentives earned so far: RoDTEP scrips and duty drawback.',
    ],
    doneWhen: 'You have opened GST & export incentives.',
    done: (s) => seen(s, 'fico:gst'),
    nav: { module: 'fico', tab: 'gst', target: 'fi-gst' },
  },
  // ── Chapter 5 ──
  {
    id: 'close',
    chapter: 5,
    who: 'fico',
    title: 'Close the books on 30 June',
    why: 'The results count only once the period is closed.',
    steps: [
      'Keep playing until 30 June. The clock stops and the closing cockpit opens.',
      'Run the four steps in order: GR/IR clearing, FX revaluation, tax provision, trial balance & period close.',
      'Read each preview before you post it. What will it do to profit?',
    ],
    doneWhen: 'Q1 is closed.',
    done: (s) => s.quarters.length > 0,
    nav: { module: 'overview', target: 'clock' },
  },
  {
    id: 'debrief',
    chapter: 5,
    who: 'md',
    title: 'Read the board’s verdict',
    why: 'The debrief explains why the numbers moved. The memo says what is coming next.',
    steps: [
      'Read the score breakdown and the “Why the numbers moved” cards.',
      'Read Leela Menon’s memo for Q2.',
      'Choose two things you will do differently, then continue to Q2.',
      'Fill in your name in the Decision log and download the session report.',
    ],
    doneWhen: 'You have continued to Q2.',
    done: (s) => s.quarters.length > 0 && s.pendingDebrief === null,
    nav: { module: 'log', target: 'log-report' },
  },
];

// Guided mode: a step-by-step walk through the first quarter.
// Each step says who asks, why it matters, exactly what to do,
// and when it counts as done (checked automatically).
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

export const CHAPTERS = ['Look around', 'Plan the first week', 'Run the business', 'Currency and tax', 'Close the quarter'];

const did = (s: SimState, action: string) => s.decisions.some((d) => d.action === action);
const seen = (s: SimState, key: string) => s.tutorial.visited.includes(key);

export const GUIDE: GuideStep[] = [
  // Chapter 1
  {
    id: 'cockpit',
    chapter: 1,
    who: 'md',
    title: 'Read My Home and your to-dos',
    why: 'It shows how the company is doing and what you have to deal with today.',
    steps: [
      'Look at the Insights cards on My Home for cash, board score, working capital, inventory, on-time delivery (OTIF), GST and operating margin.',
      'Move the mouse over a chart to see the exact values.',
      'Read the to-dos. Each card tells you which area to go to.',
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
    why: 'If a part runs out, the plant stops. If we hold too much, our cash is stuck in the store.',
    steps: [
      'Open Materials › Stock & reorder points.',
      'Note how many units of each part you have. Brass cores and seal kits are in Kochi, microcontrollers and enclosures in Pune.',
      'Compare that with the daily use, which you find in Production › MRP. Indian suppliers need 4 to 7 days to deliver, imports 20 to 34 days.',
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
    why: 'A supplier with a low price can still be the expensive one after freight, duty and rejects.',
    steps: [
      'Open Materials › Vendor comparison.',
      'Choose a material, an order quantity and the plant to deliver to.',
      'See what is added to the price: freight, customs duty, bank charges, lost GST credit and expected rejects.',
      'Also check the lead time and whether the supplier wants an advance.',
    ],
    doneWhen: 'You have opened Vendor comparison.',
    done: (s) => seen(s, 'mm:vendors'),
    nav: { module: 'mm', tab: 'vendors', target: 'mm-vendors' },
  },
  // Chapter 2
  {
    id: 'production',
    chapter: 2,
    who: 'pp-pune',
    title: 'Plan and release production',
    why: 'We have finished goods for only a few days, so the plants need work now.',
    steps: [
      'Open Production › MRP & demand forecast and check how many days of finished goods you have for each product.',
      'Open Production orders & capacity and go to “Create production order”.',
      'Choose the product and the plant. Build valves in Kochi and controllers in Pune, because their parts are there.',
      'Enter a quantity that you have the parts and labour hours for, and click Release order.',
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
    why: 'Parts from India take about a week. From abroad they take about a month.',
    steps: [
      'Open Materials › Create purchase order.',
      'Choose the material, the supplier, the quantity (at least the minimum order) and the plant.',
      'Check the landed cost, the advance and the delivery date in the preview.',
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
    title: 'Set up automatic orders',
    why: 'With a reorder point the system places the order for you when stock gets low.',
    steps: [
      'Open Materials › Stock & reorder points and scroll to Reorder-point automation.',
      'For one material, set the reorder point to the use during the lead time plus a few days of safety stock.',
      'Set a lot size, choose the supplier and plant, switch the rule on and click Save rule.',
      'The rule does not adjust itself. Check it again when demand, prices or lead times change.',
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
    why: 'They decide how much customers order and how soon they pay.',
    steps: [
      'Open Sales › Pricing & demand. India reacts most to a price change and Germany least.',
      'Open Payment terms & delivery rules. Longer terms bring more orders, but you wait longer for the money. A letter of credit is safer, but the bank charges for it.',
      'Open Credit management and compare each customer’s limit with what they owe and have on order.',
      'You don’t have to change anything yet.',
    ],
    doneWhen: 'You have looked at pricing and credit management.',
    done: (s) => seen(s, 'sd:pricing') && seen(s, 'sd:credit'),
    nav: { module: 'sd', tab: 'credit', target: 'sd-credit' },
  },
  // Chapter 3
  {
    id: 'week1',
    chapter: 3,
    who: 'md',
    title: 'Run the first week',
    why: 'Orders, deliveries and payments start now. Watch what they do to stock and cash.',
    steps: [
      'Press Step +1d in the bar at the bottom and watch the to-dos. Important news appears at the top right and stays under the bell.',
      'After a few days, check in Sales › Open orders that orders are shipping and in Production › Production orders that the plants are working.',
      'If something changes, stop the clock and decide what to do.',
    ],
    doneWhen: 'The calendar has reached day 7.',
    done: (s) => s.day >= 7,
    nav: { module: 'overview', target: 'clock' },
  },
  {
    id: 'docflow',
    chapter: 3,
    who: 'fico',
    title: 'Follow one order to the payment',
    why: 'In SAP each step of an order is a document, and most of them post to our accounts.',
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
    why: 'Some supplier invoices are wrong. Those are blocked, and nobody is paid until you decide.',
    steps: [
      'Open Materials › Invoice verification (MIRO).',
      'For a blocked invoice, compare the three lines: purchase order, goods receipt and invoice.',
      'Request a credit memo if the supplier should correct it, or accept and release it to pay what was billed.',
      'If no invoice is blocked yet, look at “Goods received, invoice awaited”. That is your GR/IR balance.',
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
    why: 'They write when a price goes up, a shipment is late or an invoice is not paid in full. Your answer affects cost, cash and how they treat us later.',
    steps: [
      'When a message arrives, the game pauses and Messages opens. The first one usually comes in late April.',
      'Read your colleague’s note under the message. It has the figures you need.',
      'Use the link under the message to check stock, prices or what they owe us.',
      'Choose a reply before the deadline. After that the default reply is used.',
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
    why: 'When we reach the bank limit, supplier payments stop. After that, suppliers won’t take new orders from us.',
    steps: [
      'Open Finance › Cash flow.',
      'Under Cash-credit facility, compare the sanctioned limit with the drawing power, which is 75 % of paid-for stock plus 60 % of receivables under 90 days.',
      'Under Automatic payment run, choose whether to pay on the due date or take cash discounts.',
    ],
    doneWhen: 'You have opened Cash flow.',
    done: (s) => seen(s, 'fico:cash'),
    nav: { module: 'fico', tab: 'cash', target: 'fi-credit' },
  },
  // Chapter 4
  {
    id: 'fx',
    chapter: 4,
    who: 'fico',
    title: 'Decide on currency hedging',
    why: 'Half our income is in euros and dollars. We lost money on that last year because we had not hedged.',
    steps: [
      'Open Treasury & FX in the top navigation.',
      'Look at the open exposure for euros and dollars. It is what you expect to receive, less what is already hedged.',
      'Book a forward for part of it. If you decide not to, skip this step.',
      'Under FEMA you can’t hedge more than you are owed or expect to receive.',
    ],
    doneWhen: 'You have booked a forward contract.',
    done: (s) => did(s, 'Book FX forward'),
    nav: { module: 'fx', target: 'fi-forward' },
  },
  {
    id: 'gst',
    chapter: 4,
    who: 'fico',
    title: 'Check the GST',
    why: 'We have separate GST registrations for Kerala and Maharashtra, and credit can’t be moved between them.',
    steps: [
      'Open Finance › GST & export incentives.',
      'Compare output tax and input credit for Kerala and Maharashtra.',
      'GSTR-3B is due on the 20th. Check if you can claim an export refund.',
      'Look at the RoDTEP scrips and duty drawback you have earned so far.',
    ],
    doneWhen: 'You have opened GST & export incentives.',
    done: (s) => seen(s, 'fico:gst'),
    nav: { module: 'fico', tab: 'gst', target: 'fi-gst' },
  },
  // Chapter 5
  {
    id: 'close',
    chapter: 5,
    who: 'fico',
    title: 'Close the books on 30 June',
    why: 'The board can’t score the quarter until the books are closed.',
    steps: [
      'Keep playing until 30 June. The clock stops and the closing steps open.',
      'Run the four steps in order: GR/IR clearing, FX revaluation, tax provision, then trial balance and period close.',
      'Before you post a step, read the preview to see what it does to profit.',
    ],
    doneWhen: 'Q1 is closed.',
    done: (s) => s.quarters.length > 0,
    nav: { module: 'overview', target: 'clock' },
  },
  {
    id: 'debrief',
    chapter: 5,
    who: 'md',
    title: 'Read the board debrief',
    why: 'It shows where you gained and lost points. My memo tells you what to expect next quarter.',
    steps: [
      'Read your score and the “Why the numbers moved” cards.',
      'Read Leela Menon’s memo for Q2.',
      'Decide on two things you will do differently and continue to Q2.',
      'Check your name in the Decision Log and download the session report.',
    ],
    doneWhen: 'You have continued to Q2.',
    done: (s) => s.quarters.length > 0 && s.pendingDebrief === null,
    nav: { module: 'log', target: 'log-report' },
  },
];

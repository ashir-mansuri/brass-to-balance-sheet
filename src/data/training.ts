// Pre-game training: the lesson list, one quick check per lesson and the
// ten-question knowledge check. Figures are worked out from the master data,
// so the questions stay in step with the game when rates or prices change.
import { scoreQuarter } from '../engine/debrief';
import { BANK_RATE, DP_DEBTOR_MARGIN, DP_DEBTOR_MAX_AGE, DP_STOCK_MARGIN, FWD_PREMIUM, FX_OPEN, HUBS, LABOUR_RATE, MSME_MULTIPLE, OD_SPREAD, PRODUCTS, REGIONS, REPO_RATE, VENDORS } from './masterData';

export type LessonId = 'money' | 'plan' | 'buy' | 'sell' | 'cash' | 'fx' | 'score';

export interface Lesson {
  id: LessonId;
  title: string;
  minutes: number;
  /** what the student can do after the lesson */
  goal: string;
}

export const LESSONS: Lesson[] = [
  { id: 'money', title: 'How Malabar makes money', minutes: 3, goal: 'Work out what one valve or controller earns, and why idle hours cost as much as busy ones.' },
  { id: 'plan', title: 'Planning production', minutes: 3, goal: 'Compare demand with plant capacity and decide when, where and how much to build.' },
  { id: 'buy', title: 'Buying parts', minutes: 3, goal: 'Set a reorder point, compare suppliers on landed cost and deal with blocked invoices.' },
  { id: 'sell', title: 'Selling: price, terms and credit', minutes: 3, goal: 'Predict what a price or payment-term change does to demand, cash and on-time delivery.' },
  { id: 'cash', title: 'Cash and working capital', minutes: 4, goal: 'Read the cash conversion cycle, stay inside the bank limit and pay suppliers at the right time.' },
  { id: 'fx', title: 'Exports, FX and the books', minutes: 3, goal: 'Explain currency exposure and forwards, the journal entries behind an order, and the quarter-end close.' },
  { id: 'score', title: 'How the board scores you', minutes: 3, goal: 'Calculate a quarter’s score and weigh one part of it against another.' },
];

export const TRAINING_MINUTES = LESSONS.reduce((a, l) => a + l.minutes, 0) + 5;

/** correct answers needed in the knowledge check to start the year */
export const PASS_MARK = 7;

export interface Question {
  id: string;
  lesson: LessonId;
  prompt: string;
  options: string[];
  /** index of the correct option */
  answer: number;
  explain: string;
}

const r0 = (n: number) => Math.round(n).toLocaleString('en-IN');
const p0 = (x: number) => `${Math.round(x * 100)} %`;
const p1 = (x: number) => `${(Math.round(x * 1000) / 10).toLocaleString('en-IN')} %`;
const partsCost = (p: keyof typeof PRODUCTS) => PRODUCTS[p].bom.reduce((a, b) => a + b.qty * (VENDORS.V100.prices[b.material] ?? VENDORS.V110.prices[b.material] ?? 0), 0);

/** INR earned over parts and outbound freight by one unit at list price and opening exchange rates */
export function unitContribution(region: keyof typeof REGIONS, product: keyof typeof PRODUCTS) {
  const g = REGIONS[region];
  const rate = g.currency === 'INR' ? 1 : FX_OPEN[g.currency];
  const price = g.listPrice[product] * rate;

  return { price, parts: partsCost(product), freight: g.freightOut, contribution: price - partsCost(product) - g.freightOut };
}

export function quickChecks(): Record<LessonId, Question> {
  const v = { IN: unitContribution('IN', 'VALVE'), EU: unitContribution('EU', 'VALVE'), GCC: unitContribution('GCC', 'VALVE') };
  const sgcHours = PRODUCTS.SGC.hours;
  const pune = HUBS.PUNE.capacityHours;

  return {
    money: {
      id: 'qc-money',
      lesson: 'money',
      prompt: 'At list prices and opening exchange rates, which single valve sale earns the most over its parts and freight?',
      options: [`A valve to India (₹${r0(v.IN.price)})`, `A valve to Germany (€${REGIONS.EU.listPrice.VALVE.toFixed(2)})`, `A valve to the Gulf ($${REGIONS.GCC.listPrice.VALVE.toFixed(2)})`, 'They all earn the same – the parts are the same'],
      answer: 1,
      explain: `Germany: ₹${r0(v.EU.contribution)} a valve, the Gulf ₹${r0(v.GCC.contribution)}, India ₹${r0(v.IN.contribution)}. Exports earn more per unit – but are paid later, in a foreign currency, and carry higher late-delivery penalties.`,
    },
    plan: {
      id: 'qc-plan',
      lesson: 'plan',
      prompt: `A Smart Grid Controller takes ${sgcHours} labour hours. Pune has ${pune} regular hours each working day. In the six weeks of India’s festive season demand rises by about a fifth, and Pune is already close to full. What is the best plan?`,
      options: ['Wait for the festive orders, then switch on overtime', 'Build extra controllers in the weeks before, with parts ordered early', 'Raise India prices by a fifth so demand stays flat', 'Move all controller production to Kochi'],
      answer: 1,
      explain: `Pune can build about ${r0(pune / sgcHours)} controllers a working day (${pune} ÷ ${sgcHours}). A peak above that cannot be met day by day – overtime adds only about a quarter more hours at double the wage. Build stock before the peak, using spare hours and parts that arrive in time.`,
    },
    buy: {
      id: 'qc-buy',
      lesson: 'buy',
      prompt: 'A supplier invoice is blocked in invoice verification: its price is higher than the price on your purchase order. What is usually the right first step?',
      options: ['Accept it so the supplier is paid on time', 'Ask the supplier for a credit memo for the difference', 'Cancel the purchase order', 'Pay it and raise your own selling prices'],
      answer: 1,
      explain: 'The three-way match compares the purchase order (price), the goods receipt (quantity) and the invoice. A vetted supplier usually sends a credit memo for an over-billed price. Accept only if it refuses – and watch the due date if it is an MSME.',
    },
    sell: {
      id: 'qc-sell',
      lesson: 'sell',
      prompt: 'A new order from the Indian distributor is credit-blocked: unpaid invoices plus open orders would go above its credit limit. What happens if you leave it?',
      options: ['It ships anyway the next day', `It waits. Once its delivery date passes it counts as late, earns penalties, and after ${REGIONS.IN.cancelAfter} days late it is cancelled`, 'The customer pays in advance automatically', 'Nothing – credit blocks only apply to exports'],
      answer: 1,
      explain: 'A blocked order does not ship until the customer pays or you raise the limit or release the order. If the customer pays reliably, a higher limit is cheaper than a late or lost order.',
    },
    cash: {
      id: 'qc-cash',
      lesson: 'cash',
      prompt: 'The bank sanctioned ₹1.5 Cr of cash credit, but on day 1 the cockpit shows a much lower usable limit. Why?',
      options: [`The bank lends only against drawing power: ${p0(1 - DP_STOCK_MARGIN)} of paid-for stock plus ${p0(1 - DP_DEBTOR_MARGIN)} of receivables under ${DP_DEBTOR_MAX_AGE} days`, 'GST is deducted from the limit every month', 'The limit falls every time you take a cash discount', 'Exporters only get half the sanctioned limit'],
      answer: 0,
      explain: 'Usable limit = the lower of the sanctioned limit and drawing power. Stock you have not yet paid for and receivables older than 90 days do not count, so slow collections shrink the limit just when you need it.',
    },
    fx: {
      id: 'qc-fx',
      lesson: 'fx',
      prompt: 'Brass cores worth ₹42,000 arrive from Deccan, but its invoice has not come yet. What does the goods receipt post?',
      options: ['Debit raw-material stock, credit GR/IR clearing', 'Debit purchases expense, credit bank', 'Debit the supplier, credit bank', 'Nothing until the invoice arrives'],
      answer: 0,
      explain: 'The goods are yours, so stock goes up. Because there is no invoice yet, the other side goes to GR/IR – goods received, invoice to come – a temporary liability that the invoice clears.',
    },
    score: {
      id: 'qc-score',
      lesson: 'score',
      prompt: 'You decide to hold an extra week of finished goods all year. What does that do to the board score?',
      options: ['Only good things: fewer late orders', 'Service usually improves, working capital gets worse (more inventory days), and holding costs eat a little margin', 'Only bad things: more stock is always waste', 'Nothing – stock is not part of the score'],
      answer: 1,
      explain: 'Almost every decision moves one part of the score up and another down. A buffer that saves late orders is worth it while service is below 98 %; beyond that it only ties up cash.',
    },
  };
}

export function knowledgeCheck(): Question[] {
  const kochi = HUBS.KOCHI.capacityHours;
  const released = 70;
  const idle = kochi - released;
  const valvesPerDay = Object.values(REGIONS).reduce((a, g) => a + g.baseDemand.VALVE, 0);
  const coresPerDay = Math.round((valvesPerDay * (PRODUCTS.VALVE.bom.find((b) => b.material === 'BRASS')?.qty ?? 2)) / 5) * 5;
  const deccan = VENDORS.V100;
  const ganesh = VENDORS.V120;
  const coverNeed = coresPerDay * deccan.leadMax;
  const position = Math.round((coverNeed * 0.8) / 50) * 50;
  const elasticity = REGIONS.IN.elasticity;
  const unitsFactor = Math.pow(1.05, -elasticity);
  const net90 = REGIONS.EU.terms.find((t) => t.id === 'NET90');
  const kovai = VENDORS.V110;
  const disc = kovai.cashDiscount ?? { pct: 0.02, days: 10 };
  const discAnnual = (disc.pct / (1 - disc.pct)) * (365 / (kovai.netDays - disc.days));
  const odRate = REPO_RATE + OD_SPREAD;
  const fwd = FX_OPEN.EUR * (1 + (FWD_PREMIUM.EUR * 60) / 365);
  const eur = 60_000;
  const ccc = (d: number) => scoreQuarter(0.18, 0.98, 0, 0, 0, d).parts.efficiency;
  const qa = scoreQuarter(0.14, 0.97, 0, 0, 0, 40);
  const qb = scoreQuarter(0.18, 0.8, 10, 10, 0, 90);

  return [
    {
      id: 'k-idle',
      lesson: 'money',
      prompt: `On a normal working day Kochi has ${kochi} paid labour hours, but only ${released} hours of released production work. What happens to the other ${idle} hours?`,
      options: ['They are not paid, so they cost nothing', 'They carry over to tomorrow as extra capacity', `They are paid anyway and booked as idle labour – about ₹${r0(idle * LABOUR_RATE)} straight off operating profit`, 'They are used automatically to build controllers'],
      answer: 2,
      explain: `Regular wages are a fixed cost: the plant pays for ${kochi} hours a working day whether or not there is work (₹${LABOUR_RATE} an hour). Keep both plants a few days ahead with released production orders.`,
    },
    {
      id: 'k-rop',
      lesson: 'buy',
      prompt: `Kochi uses about ${coresPerDay} brass cores a day. ${deccan.name} delivers in ${deccan.leadMin}–${deccan.leadMax} days. Cores in stock plus cores already on order: ${r0(position)}. What should you do?`,
      options: [`Wait – ${r0(position)} cores is several days of stock`, `Order now: you need about ${r0(coverNeed)} cores just to cover the lead time, plus a safety buffer`, 'Order only when stock reaches zero, to keep inventory low', 'Order from Rotterdam instead – it is cheaper'],
      answer: 1,
      explain: `Reorder point = daily use × lead time + safety stock. With the longest lead time: ${coresPerDay} × ${deccan.leadMax} ≈ ${r0(coverNeed)}, plus two or three days of safety stock. ${r0(position)} is already below that, so this order is late. Rotterdam would take ${VENDORS.V200.leadMin}–${VENDORS.V200.leadMax} days.`,
    },
    {
      id: 'k-landed',
      lesson: 'buy',
      prompt: `${ganesh.name} quotes brass cores at ₹${ganesh.prices.BRASS}, ${deccan.name} at ₹${deccan.prices.BRASS}. Why does the supplier comparison show ${ganesh.name.split(' ')[0]} ${ganesh.name.split(' ')[1]} as the more expensive choice?`,
      options: ['Its prices are in US dollars', 'Its GSTIN is suspended, so the 18 % GST on its invoices cannot be claimed back – and it is not vetted, so more parts are rejected', 'Domestic suppliers always charge more than they quote', 'The board deducts points for every unvetted supplier'],
      answer: 1,
      explain: `Landed cost decides, not the quoted price. Without a valid GSTIN the 18 % GST becomes a cost: a ₹${ganesh.prices.BRASS} core really costs about ₹${r0((ganesh.prices.BRASS ?? 0) * 1.18)} before rejects, against ₹${deccan.prices.BRASS} from Deccan, whose GST you claim back.`,
    },
    {
      id: 'k-elastic',
      lesson: 'sell',
      prompt: `Price elasticity in India is ${elasticity}. You raise the India valve price by 5 %. Roughly how many fewer valves will Indian customers order?`,
      options: [`About ${elasticity} % fewer`, 'About 5 % fewer', `About ${p0(1 - unitsFactor)} fewer`, 'None – the distributor is loyal'],
      answer: 2,
      explain: `Demand moves with price to the power of −elasticity: 1.05 ^ −${elasticity} ≈ ${(Math.round(unitsFactor * 100) / 100).toFixed(2)}, so about ${p0(1 - unitsFactor)} fewer units. Each valve earns more, so profit hardly changes in India – but in Germany (elasticity ${REGIONS.EU.elasticity}) the same rise pays.`,
    },
    {
      id: 'k-terms',
      lesson: 'sell',
      prompt: `Moving the German customer from Net 60 to Net 90 adds about ${p0((net90?.demandFactor ?? 1.07) - 1)} to its orders. Which part of the board score does it hurt most directly?`,
      options: ['Service – orders ship later', 'Working capital – the customer takes 30 days longer to pay, so receivable days and the cash conversion cycle rise', 'Profitability – the price falls', 'None – payment terms are not part of the score'],
      answer: 1,
      explain: 'Longer terms win orders but leave the money with the customer for longer. Receivable days (DSO) go up, so the cash conversion cycle does too – and the euros stay exposed to the exchange rate for longer.',
    },
    {
      id: 'k-ccc',
      lesson: 'cash',
      prompt: 'A quarter ends with inventory days 25, receivable days 50 and payable days 20. What is the cash conversion cycle, and how many of the 15 working-capital points does it earn?',
      options: [`95 days – ${ccc(95)} points`, `55 days – ${ccc(55)} points`, `45 days – ${ccc(45)} points`, `75 days – ${ccc(75)} points`],
      answer: 1,
      explain: `CCC = inventory days + receivable days − payable days = 25 + 50 − 20 = 55. Points = 15 × (120 − 55) ÷ 75 ≈ ${ccc(55)}. Full marks need 45 days or less; nothing is left at 120.`,
    },
    {
      id: 'k-discount',
      lesson: 'cash',
      prompt: `${kovai.name} offers ${p1(disc.pct)} off if you pay within ${disc.days} days, otherwise net ${kovai.netDays}. Your cash credit costs about ${p1(odRate)} a year. Should the payment run take the discount?`,
      options: ['No – paying early always hurts cash', `Yes – giving up ${p1(disc.pct)} to keep the money ${kovai.netDays - disc.days} more days costs about ${p0(discAnnual)} a year, far more than the bank charges`, 'Only if the invoice is in dollars', 'No – it lowers payable days and the working-capital score'],
      answer: 1,
      explain: `${p1(disc.pct)} for ${kovai.netDays - disc.days} days ≈ ${p0(discAnnual)} a year. In this game an invoice paid early for a discount counts as open until its due date, so the cash conversion cycle is not hurt – just stay inside the bank limit.`,
    },
    {
      id: 'k-msme',
      lesson: 'cash',
      prompt: `${deccan.name}, an MSME supplier, has an invoice that is 50 days old. Why should it be paid now?`,
      options: [`Under the MSMED Act, dues past 45 days carry interest at ${MSME_MULTIPLE} × the RBI Bank Rate (${(MSME_MULTIPLE * BANK_RATE * 100).toFixed(2)} %), compounded monthly; the amount is also disallowed for tax, and the board deducts liquidity points`, 'Deccan stops all deliveries on day 46', 'It is not urgent – MSME suppliers allow 90 days', 'Late payment only matters for import suppliers'],
      answer: 0,
      explain: 'Small suppliers are protected by law. Pay MSMEs within 45 days even when cash is tight – the interest is far above your bank rate and it also costs board points.',
    },
    {
      id: 'k-forward',
      lesson: 'fx',
      prompt: `You will receive €${r0(eur)} from Südwerk in 60 days. Spot is ${FX_OPEN.EUR.toFixed(2)} and the 60-day forward is ${fwd.toFixed(2)}. What does booking the forward do?`,
      options: [`It fixes the rupee value at about ₹${(Math.round((eur * fwd) / 1e4) / 10).toFixed(1)} lakh whatever the euro does – no loss if it falls, no gain if it rises`, `It converts the euros today at ${FX_OPEN.EUR.toFixed(2)}`, 'It makes sure the customer pays on time', 'It removes the need to revalue at quarter end'],
      answer: 0,
      explain: 'A forward is a contract with the bank to sell the euros at a fixed rate on a future date. It removes the risk in both directions. It does not speed up payment, and open forwards are still marked to market at quarter end.',
    },
    {
      id: 'k-score',
      lesson: 'score',
      prompt: 'Which quarter earns the higher board score? Quarter A: operating margin 14 %, OTIF 97 %, never in overdraft, cash conversion cycle 40 days. Quarter B: margin 18 %, OTIF 80 %, 10 days above the usable bank limit, cycle 90 days.',
      options: [`Quarter A – about ${qa.score} (grade ${qa.grade}) against ${qb.score} (grade ${qb.grade})`, 'Quarter B – the highest margin always wins', 'They score the same', 'Quarter B – profit carries the most points'],
      answer: 0,
      explain: `A: profit ${qa.parts.profit} + service ${qa.parts.service} + liquidity ${qa.parts.liquidity} + working capital ${qa.parts.efficiency} = ${qa.score}. B: ${qb.parts.profit} + ${qb.parts.service} + ${qb.parts.liquidity} + ${qb.parts.efficiency} = ${qb.score}. Ten days over the bank limit wipe out all 20 liquidity points. Balance beats a single high number.`,
    },
  ];
}

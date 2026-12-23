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
  /** what the lesson covers */
  goal: string;
}

export const LESSONS: Lesson[] = [
  { id: 'money', title: 'How Malabar makes money', minutes: 3, goal: 'What one valve or controller earns, and what idle hours cost.' },
  { id: 'plan', title: 'Planning production', minutes: 3, goal: 'Comparing demand with capacity, and deciding how much to build and when.' },
  { id: 'buy', title: 'Buying parts', minutes: 3, goal: 'Reorder points, landed cost and blocked invoices.' },
  { id: 'sell', title: 'Selling: price, terms and credit', minutes: 3, goal: 'What happens to orders and cash when you change a price or payment terms.' },
  { id: 'cash', title: 'Cash and working capital', minutes: 4, goal: 'The cash conversion cycle, the bank limit and when to pay suppliers.' },
  { id: 'fx', title: 'Exports, FX and the books', minutes: 3, goal: 'Currency exposure, forward contracts, journal entries and the quarter close.' },
  { id: 'score', title: 'How the board scores you', minutes: 3, goal: 'How a quarter’s score is worked out, with a calculator to try.' },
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
      prompt: 'At list prices and opening exchange rates, which valve sale has the highest contribution?',
      options: [`A valve to India (₹${r0(v.IN.price)})`, `A valve to Germany (€${REGIONS.EU.listPrice.VALVE.toFixed(2)})`, `A valve to the Gulf ($${REGIONS.GCC.listPrice.VALVE.toFixed(2)})`, 'They are all the same, because the parts are the same'],
      answer: 1,
      explain: `Germany: ₹${r0(v.EU.contribution)} a valve, the Gulf ₹${r0(v.GCC.contribution)}, India ₹${r0(v.IN.contribution)}. Exports earn more per unit, but the customer pays later and in a foreign currency.`,
    },
    plan: {
      id: 'qc-plan',
      lesson: 'plan',
      prompt: `A Smart Grid Controller takes ${sgcHours} labour hours. Pune has ${pune} regular hours each working day. In India’s festive season demand goes up by about a fifth for six weeks, and Pune is already almost full. What is the cheapest way to keep delivering on time?`,
      options: ['Wait for the festive orders and then switch on overtime', 'Order parts early and build extra controllers in the weeks before', 'Raise India prices by a fifth so demand stays flat', 'Move all controller production to Kochi'],
      answer: 1,
      explain: `Pune can build about ${r0(pune / sgcHours)} controllers a working day (${pune} ÷ ${sgcHours}). Overtime would add about a quarter more hours, but at double the wage. Holding a few weeks of extra stock costs much less.`,
    },
    buy: {
      id: 'qc-buy',
      lesson: 'buy',
      prompt: 'A supplier invoice is blocked because its price is higher than on your purchase order. What do you do first?',
      options: ['Accept it so the supplier is paid on time', 'Ask the supplier for a credit memo for the difference', 'Cancel the purchase order', 'Pay it and raise your selling prices'],
      answer: 1,
      explain: 'A vetted supplier will send a credit memo for the difference. Accept the higher price only if the supplier refuses. If it is an MSME, check the due date while you wait.',
    },
    sell: {
      id: 'qc-sell',
      lesson: 'sell',
      prompt: 'A new order from the Indian distributor is blocked because it would go over the credit limit. What happens if you leave it?',
      options: ['It ships the next day anyway', `It waits, becomes late and costs you penalties. After ${REGIONS.IN.cancelAfter} days late it is cancelled`, 'The customer pays in advance automatically', 'Nothing, because credit blocks apply only to exports'],
      answer: 1,
      explain: 'It ships only when the customer pays, you raise the limit or you release the order. If the customer usually pays on time, raising the limit costs less than losing the order.',
    },
    cash: {
      id: 'qc-cash',
      lesson: 'cash',
      prompt: 'The bank has sanctioned ₹1.5 Cr of cash credit, but on day 1 the usable limit is much lower. Why?',
      options: [`The bank lends only up to ${p0(1 - DP_STOCK_MARGIN)} of paid-for stock plus ${p0(1 - DP_DEBTOR_MARGIN)} of receivables under ${DP_DEBTOR_MAX_AGE} days`, 'GST is deducted from the limit every month', 'The limit falls every time you take a cash discount', 'Exporters get only half of the sanctioned limit'],
      answer: 0,
      explain: 'This is called drawing power. The usable limit is the sanctioned limit or the drawing power, whichever is lower. Stock you have not paid for and receivables older than 90 days don’t count.',
    },
    fx: {
      id: 'qc-fx',
      lesson: 'fx',
      prompt: 'Brass cores worth ₹42,000 arrive from Deccan, but its invoice has not come yet. What is posted at the goods receipt?',
      options: ['Debit raw-material stock, credit GR/IR clearing', 'Debit purchases expense, credit bank', 'Debit the supplier, credit bank', 'Nothing until the invoice arrives'],
      answer: 0,
      explain: 'Stock goes up because the parts are now yours. There is no invoice yet, so the credit goes to the GR/IR clearing account. The invoice clears it later.',
    },
    score: {
      id: 'qc-score',
      lesson: 'score',
      prompt: 'You keep an extra week of finished goods all year. What does that do to the board score?',
      options: ['It only goes up, because fewer orders are late', 'Service usually goes up, but working capital goes down and holding costs reduce the profit a little', 'It only goes down, because more stock is always waste', 'Nothing, because stock is not part of the score'],
      answer: 1,
      explain: 'The extra stock is useful while it prevents late orders. Once service is at 98 % you get no more points for it, but your cash is still in the stock.',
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
      prompt: `Kochi has ${kochi} paid labour hours a day but only ${released} hours of released work. What happens to the other ${idle} hours?`,
      options: ['They are not paid, so they cost nothing', 'They are added to tomorrow’s capacity', `They are paid and booked as idle labour, about ₹${r0(idle * LABOUR_RATE)} less operating profit`, 'They are used automatically to build controllers'],
      answer: 2,
      explain: `Regular wages are a fixed cost. The plant pays for ${kochi} hours every working day at ₹${LABOUR_RATE} an hour, even if there is no work. That is why you keep a few days of released production orders at each plant.`,
    },
    {
      id: 'k-rop',
      lesson: 'buy',
      prompt: `Kochi uses about ${coresPerDay} brass cores a day. ${deccan.name} delivers in ${deccan.leadMin}–${deccan.leadMax} days. You have ${r0(position)} cores in stock and on order together. What should you do?`,
      options: [`Wait, because ${r0(position)} cores will last several days`, `Order now. You need about ${r0(coverNeed)} cores for the lead time, plus safety stock`, 'Wait until stock is zero, to keep inventory low', 'Order from Rotterdam, because it is cheaper'],
      answer: 1,
      explain: `Reorder point = daily use × lead time + safety stock. With the longest lead time: ${coresPerDay} × ${deccan.leadMax} = ${r0(coverNeed)}, plus two or three days of safety stock. ${r0(position)} is already below that. Rotterdam would take ${VENDORS.V200.leadMin}–${VENDORS.V200.leadMax} days.`,
    },
    {
      id: 'k-landed',
      lesson: 'buy',
      prompt: `${ganesh.name} quotes brass cores at ₹${ganesh.prices.BRASS}, ${deccan.name} at ₹${deccan.prices.BRASS}. Why is ${ganesh.name.split(' ')[0]} ${ganesh.name.split(' ')[1]} still more expensive in the supplier comparison?`,
      options: ['Its prices are in US dollars', 'Its GSTIN is suspended, so you can’t claim back the 18 % GST, and more of its parts are rejected', 'Indian suppliers always charge more than they quote', 'The board takes off points for suppliers that are not vetted'],
      answer: 1,
      explain: `Without a valid GSTIN the 18 % GST is a cost to you. A core at ₹${ganesh.prices.BRASS} then costs about ₹${r0((ganesh.prices.BRASS ?? 0) * 1.18)} before rejects. From Deccan it costs ₹${deccan.prices.BRASS}, because you can claim that GST back.`,
    },
    {
      id: 'k-elastic',
      lesson: 'sell',
      prompt: `Price elasticity in India is ${elasticity}. You raise the India valve price by 5 %. About how many fewer valves will Indian customers order?`,
      options: [`About ${elasticity} % fewer`, 'About 5 % fewer', `About ${p0(1 - unitsFactor)} fewer`, 'None, because the distributor is loyal'],
      answer: 2,
      explain: `Demand changes with price ^ −elasticity. 1.05 ^ −${elasticity} ≈ ${(Math.round(unitsFactor * 100) / 100).toFixed(2)}, so about ${p0(1 - unitsFactor)} fewer units. In India the higher price and the lost orders almost cancel out. In Germany (elasticity ${REGIONS.EU.elasticity}) the same rise increases your profit.`,
    },
    {
      id: 'k-terms',
      lesson: 'sell',
      prompt: `Moving the German customer from Net 60 to Net 90 adds about ${p0((net90?.demandFactor ?? 1.07) - 1)} to its orders. Which part of the board score goes down?`,
      options: ['Service, because orders ship later', 'Working capital, because the customer takes 30 days longer to pay', 'Profitability, because the price falls', 'None, because payment terms are not part of the score'],
      answer: 1,
      explain: 'Receivable days (DSO) go up, and so does the cash conversion cycle. The euros are also exposed to the exchange rate for 30 days more.',
    },
    {
      id: 'k-ccc',
      lesson: 'cash',
      prompt: 'A quarter ends with inventory days 25, receivable days 50 and payable days 20. What is the cash conversion cycle, and how many of the 15 working-capital points does it earn?',
      options: [`95 days, ${ccc(95)} points`, `55 days, ${ccc(55)} points`, `45 days, ${ccc(45)} points`, `75 days, ${ccc(75)} points`],
      answer: 1,
      explain: `CCC = inventory days + receivable days − payable days = 25 + 50 − 20 = 55. Points = 15 × (120 − 55) ÷ 75 ≈ ${ccc(55)}. You get all 15 points at 45 days or less and none at 120.`,
    },
    {
      id: 'k-discount',
      lesson: 'cash',
      prompt: `${kovai.name} offers ${p1(disc.pct)} off if you pay within ${disc.days} days, otherwise net ${kovai.netDays}. Your cash credit costs about ${p1(odRate)} a year. Should the payment run take the discount?`,
      options: ['No, because paying early always hurts cash', `Yes, because the discount is worth about ${p0(discAnnual)} a year, much more than the bank charges`, 'Only if the invoice is in dollars', 'No, because it lowers payable days and the working capital score'],
      answer: 1,
      explain: `${p1(disc.pct)} for ${kovai.netDays - disc.days} days ≈ ${p0(discAnnual)} a year. The game counts an invoice paid early for a discount as open until its due date, so your cash conversion cycle does not get worse. Check the bank limit before you do it.`,
    },
    {
      id: 'k-msme',
      lesson: 'cash',
      prompt: `${deccan.name}, an MSME supplier, has an invoice that is 50 days old. Why should it be paid now?`,
      options: [`After 45 days you pay interest at ${MSME_MULTIPLE} × the RBI Bank Rate (${(MSME_MULTIPLE * BANK_RATE * 100).toFixed(2)} %), can’t deduct the amount for tax and lose liquidity points`, 'Deccan stops all deliveries on day 46', 'It is not urgent, because MSME suppliers allow 90 days', 'Late payment only matters for import suppliers'],
      answer: 0,
      explain: 'The MSMED Act protects small suppliers. The interest is much higher than your bank rate, so pay them within 45 days even when cash is tight.',
    },
    {
      id: 'k-forward',
      lesson: 'fx',
      prompt: `You will receive €${r0(eur)} from Südwerk in 60 days. Spot is ${FX_OPEN.EUR.toFixed(2)} and the 60-day forward is ${fwd.toFixed(2)}. What does booking the forward do?`,
      options: [`It fixes the rupee value at about ₹${(Math.round((eur * fwd) / 1e4) / 10).toFixed(1)} lakh, whether the euro falls or rises`, `It converts the euros today at ${FX_OPEN.EUR.toFixed(2)}`, 'It makes sure the customer pays on time', 'It removes the need to revalue at quarter end'],
      answer: 0,
      explain: 'You agree now to sell the euros to the bank at a fixed rate on a later date. You don’t lose if the euro falls and you don’t gain if it rises. Open forwards are still revalued at the end of the quarter.',
    },
    {
      id: 'k-score',
      lesson: 'score',
      prompt: 'Which quarter gets the higher score? Quarter A has a margin of 14 %, OTIF of 97 %, no overdraft and a cash conversion cycle of 40 days. Quarter B has a margin of 18 %, OTIF of 80 %, 10 days above the usable bank limit and a cycle of 90 days.',
      options: [`Quarter A, with ${qa.score} (grade ${qa.grade}) against ${qb.score} (grade ${qb.grade})`, 'Quarter B, because it has the higher margin', 'Both get the same score', 'Quarter B, because profit has the most points'],
      answer: 0,
      explain: `A: profit ${qa.parts.profit} + service ${qa.parts.service} + liquidity ${qa.parts.liquidity} + working capital ${qa.parts.efficiency} = ${qa.score}. B: ${qb.parts.profit} + ${qb.parts.service} + ${qb.parts.liquidity} + ${qb.parts.efficiency} = ${qb.score}. Ten days above the bank limit cost quarter B all 20 liquidity points.`,
    },
  ];
}

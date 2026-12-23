// Quarter post-mortem: KPIs, balanced score and plain-language
// "why did this happen" insights built from what the student did.
import { PRODUCTS, REGIONS, VENDORS } from '../data/masterData';
import { QUARTER_END, quarterLength, quarterStart } from '../data/calendar';
import { SCENARIO } from '../data/scenario';
import { inrShort, num, pct } from '../lib/format';
import { clamp } from './calc';
import { fxExposure, inventoryValue, plQTD, workingCapital } from './selectors';
import type { Insight, QuarterSummary, SimState } from './types';

export function scoreQuarter(opMargin: number | null, otif: number | null, daysInOD: number, daysOverLimit: number, msmeInterest: number, ccc: number) {
  const profit = Math.round(clamp((opMargin ?? 0) / 0.18, 0, 1) * 35);
  const service = Math.round(clamp(((otif ?? 1) - 0.7) / 0.28, 0, 1) * 30);
  const liquidity = Math.round(clamp(20 - daysInOD * 0.4 - daysOverLimit * 2 - (msmeInterest > 1000 ? 4 : 0), 0, 20));
  const efficiency = Math.round(clamp((120 - ccc) / 75, 0, 1) * 15);
  const score = profit + service + liquidity + efficiency;

  return { score, parts: { profit, service, liquidity, efficiency }, grade: gradeOf(score) };
}

/** The board's score for the quarter so far (same rules as the quarter-end debrief) */
export function liveScore(s: SimState) {
  const st = s.stats;
  const pl = plQTD(s);
  const days = Math.max(1, st.daysElapsed);
  const otif = st.ordersClosed ? st.ordersOTIF / st.ordersClosed : null;
  const avgInv = st.inventorySum / days;
  const dso = pl.netRevenue > 0 ? s.balances.AR / (pl.netRevenue / days) : 0;
  const dio = pl.cogs > 0 ? avgInv / (pl.cogs / days) : 0;
  const earlyOpen = st.earlyPaid.filter((x) => x.due > s.day).reduce((a, x) => a + x.amount, 0);
  const dpo = st.purchasesValue > 0 ? (-s.balances.AP + earlyOpen) / (st.purchasesValue / days) : 0;
  const ccc = dio + dso - dpo;

  return { ...scoreQuarter(pl.opMargin, otif, st.daysInOD, st.daysOverLimit, st.msmeInterest, ccc), opMargin: pl.opMargin, otif, ccc, started: st.daysElapsed > 0 };
}

export const gradeOf = (score: number) => (score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : score >= 35 ? 'D' : 'E');

export function buildQuarterSummary(s: SimState, q: number): QuarterSummary {
  const st = s.stats;
  const pl = plQTD(s);
  const days = Math.max(1, st.daysElapsed || quarterLength(q));
  const otif = st.ordersClosed ? st.ordersOTIF / st.ordersClosed : null;
  const fillRate = st.unitsOrdered ? st.unitsOnTime / st.unitsOrdered : null;
  const avgInv = st.inventorySum / days;
  const dso = pl.netRevenue > 0 ? s.balances.AR / (pl.netRevenue / days) : 0;
  const dio = pl.cogs > 0 ? avgInv / (pl.cogs / days) : 0;
  // payments made early to earn a cash discount count as still open until their net due date
  const earlyOpen = st.earlyPaid.filter((x) => x.due > s.day).reduce((a, x) => a + x.amount, 0);
  const dpo = st.purchasesValue > 0 ? (-s.balances.AP + earlyOpen) / (st.purchasesValue / days) : 0;
  const ccc = dio + dso - dpo;
  const sc = scoreQuarter(pl.opMargin, otif, st.daysInOD, st.daysOverLimit, st.msmeInterest, ccc);
  const prev = s.quarters[s.quarters.length - 1];

  const insights: Insight[] = [];
  const rec: string[] = [];

  // 1. Headline
  const vsPrev = prev ? ` Operating profit is ${pl.ebit >= prev.ebit ? 'up' : 'down'} ${inrShort(Math.abs(pl.ebit - prev.ebit))} from Q${prev.quarter}.` : '';
  insights.push({
    tone: pl.ebit > 0 ? (pl.opMargin! >= 0.12 ? 'positive' : 'neutral') : 'negative',
    title: `Operating profit ${inrShort(pl.ebit)} · margin ${pct(pl.opMargin)}`,
    text: `Net revenue: ${inrShort(pl.netRevenue)} (exports ${pct(pl.netRevenue ? pl.revExp / (pl.revDom + pl.revExp) : 0, 0)}). Gross margin: ${pct(pl.grossMargin)}. Profit after tax: ${inrShort(pl.pat)}.${vsPrev}`,
  });

  // 2. Service level
  const so = st.stockoutDays;

  if (st.lostUnits > 0) {
    insights.push({
      tone: 'negative',
      title: `You lost ${num(st.lostUnits)} units of sales to stock-outs (${inrShort(st.lostRevenue)})`,
      text: `Orders cancelled because customers waited too long: ${num(st.ordersCancelled)}. Days when orders could not ship for lack of stock: ${PRODUCTS.VALVE.short} ${so.VALVE}, ${PRODUCTS.SGC.short} ${so.SGC}. Each cancellation also lowers your reputation in that market, so customers order less later.`,
    });
    rec.push('Check MRP at least once a week and keep about 5 days of finished goods for each product. Switch on overtime when a plant can’t keep up.');
  }

  if (st.ldPaid > 0) {
    insights.push({
      tone: 'negative',
      title: `Late deliveries cost ${inrShort(st.ldPaid)} in penalties (LD)`,
      text: `Orders shipped after the requested date: ${num(st.ordersLate)}. The penalty is highest in the EU, at 1 % per day up to 10 %. OTIF was ${pct(otif)} and the unit fill rate ${pct(fillRate)}.`,
    });
  }

  if ((otif ?? 0) >= 0.95 && st.lostUnits === 0)
    insights.push({ tone: 'positive', title: `Very good service: OTIF ${pct(otif)}`, text: 'Customers got complete orders on time. That improves your reputation, and customers order more next quarter.' });

  // 3. Inventory & capacity
  if (dio > 45 || st.overflowCost > 0) {
    insights.push({
      tone: 'negative',
      title: `Inventory averaged ${inrShort(avgInv)}, or ${num(dio)} days of COGS`,
      text: `Holding it cost ${inrShort(st.holdingCost)}${st.overflowCost ? `, plus ${inrShort(st.overflowCost)} for outside storage` : ''}. With less stock you would have more cash and need less from the bank.`,
    });
    rec.push('Order smaller lots more often. For imports, compare the fixed ₹38,000 charge per order with the holding cost (EOQ). Watch the storage limit at each plant.');
  } else if (dio < 12 && st.lostUnits > 0) {
    insights.push({ tone: 'neutral', title: `You held too little stock (${num(dio)} days)`, text: 'Low stock saved some holding cost, but you lost sales and reputation because of the stock-outs.' });
  }

  const idleShare = st.payrollCost ? st.idleCost / st.payrollCost : 0;

  if (idleShare > 0.12) {
    insights.push({
      tone: 'negative',
      title: `${inrShort(st.idleCost)} of wages went to idle hours (${pct(idleShare, 0)})`,
      text: `The plants used ${pct(st.hoursAvailable ? st.hoursUsed / st.hoursAvailable : 0, 0)} of their regular hours. Workers are paid either way, and the unused hours go straight to the P&L as a cost.`,
    });
    rec.push('Keep at least two days of released orders at each plant. Check that the parts are at the same plant before you release an order.');
  }

  if (st.overtimeHours > 0)
    insights.push({ tone: 'neutral', title: `Overtime: ${num(st.overtimeHours)} hours`, text: `This cost ${inrShort(st.overtimePremium)} more than regular hours. It was worth it if the extra orders earned more than that.` });

  // 4. Sourcing
  const recv = st.importReceiptsValue + st.domesticReceiptsValue;

  if (recv > 0 && (st.importReceiptsValue > 0 || Math.abs(st.importSavings) > 1)) {
    insights.push({
      tone: st.importSavings >= 0 ? 'positive' : 'negative',
      title: st.importSavings >= 0 ? `Your choice of suppliers saved ${inrShort(st.importSavings)}` : `Your choice of suppliers cost ${inrShort(-st.importSavings)} extra`,
      text: `This compares what you paid with Deccan and Kovai prices, including duty, freight and rejected parts. Imports were ${pct(st.importReceiptsValue / recv, 0)} of the material you received.${st.qualityLoss ? ` Rejected parts cost ${inrShort(st.qualityLoss)} (${num(st.defectUnits)} units).` : ''}`,
    });
  }

  if (st.itcBlocked > 0) {
    insights.push({ tone: 'negative', title: `You lost ${inrShort(st.itcBlocked)} of GST input credit`, text: "Shree Ganesh Engineering's GSTIN is suspended, so you could not claim the 18 % GST you paid. It was added to the material cost." });
    rec.push('Check the GSTIN status before you choose a supplier. If you can’t claim the GST, you pay 18 % more.');
  }

  if (st.qualityLoss > 0.01 * pl.cogs) rec.push('Use the cost per good unit when you compare suppliers. Unvetted suppliers give no credit for rejects.');

  if (st.expediteCost > 0) insights.push({ tone: 'neutral', title: `Expediting cost ${inrShort(st.expediteCost)}`, text: `Purchase orders sent by air or express: ${num(st.expeditedPOs)}. This helps in a shortage, but ordering earlier is usually cheaper.` });

  // 5. FX
  const ex = (['EUR', 'USD'] as const).map((c) => fxExposure(s, c));
  const unhedged = ex.reduce((a, e) => a + Math.abs(e.netINR), 0);
  insights.push({
    tone: pl.fx >= 0 ? 'positive' : 'negative',
    title: `FX result ${inrShort(pl.fx)}`,
    text: `Settled payments ${inrShort(st.fxRealised)}, quarter-end revaluation ${inrShort(st.fxUnrealised)}, forward contracts ${inrShort(st.fxHedge)}. At quarter end about ${inrShort(unhedged)} was not hedged (EUR ${num(ex[0].net)}, USD ${num(ex[1].net)}).`,
  });

  if (st.forwardsBooked === 0 && unhedged > 40_00_000) rec.push('Hedge 50–80 % of confirmed EUR and USD receivables with 60 to 90-day forwards in Treasury & FX.');

  // 6. Liquidity & credit
  if (st.daysOverLimit > 0) {
    insights.push({
      tone: 'negative',
      title: `Days over the cash-credit limit: ${st.daysOverLimit}`,
      text: `Supplier payments were postponed. Suppliers who wait too long put you on credit hold.${st.msmeInterest ? ` You also paid ${inrShort(st.msmeInterest)} of interest to MSME suppliers for paying late (3× Bank Rate).` : ''} Total interest was ${inrShort(st.odInterest + st.msmeInterest)}.`,
    });
    rec.push('Pay large import advances after big customer payments have come in. Don’t give long credit terms while you are building up stock.');
  } else if (st.daysInOD > 0) {
    insights.push({ tone: 'neutral', title: `Days on cash credit: ${st.daysInOD}`, text: `You paid ${inrShort(st.odInterest)} of interest, and the lowest balance was ${inrShort(st.minCash)}. DSO was ${num(dso)} days and DPO ${num(dpo)} days.` });
  } else if (s.balances.CASH > 2_00_00_000) {
    insights.push({ tone: 'neutral', title: `${inrShort(s.balances.CASH)} in the bank`, text: 'Cash in the bank earns only 3.5 %. You could use some of it for larger import orders at a lower cost per unit.' });
  }

  if (dso > 55) rec.push(`Your DSO is ${num(dso)} days. Offer LC or Net 30/45 to slow payers. You may get slightly fewer orders, but the cash comes sooner.`);

  if (st.badDebts > 0) insights.push({ tone: 'negative', title: `Bad debts ${inrShort(st.badDebts)}`, text: 'A distributor in India became insolvent and did not pay part of its invoices. The more credit you have given, the more you lose.' });

  // 6b. Treasury details: conversion margin, EEFC, drawing power, MSME / 43B(h), incentives, overtime cap
  if (st.fxMargin > 0)
    insights.push({
      tone: 'neutral',
      title: `Currency conversion cost ${inrShort(st.fxMargin)}`,
      text: `The bank charges about 0.25 % on every conversion.${st.eefcRetainedINR > 0 ? ` You kept ${inrShort(st.eefcRetainedINR)} of export receipts in EEFC accounts, so you saved this charge on imports paid from there.` : ' If you keep USD receipts in an EEFC account, you can pay USD imports from it without converting twice.'}`,
    });

  if (st.minDrawingPower < 0.7 * s.market.odLimit)
    insights.push({
      tone: 'neutral',
      title: `Drawing power fell to ${inrShort(st.minDrawingPower)} (sanctioned limit ${inrShort(s.market.odLimit)})`,
      text: 'The bank lends 75 % of the stock you have paid for and 60 % of receivables under 90 days. Older receivables and unpaid stock don’t count.',
    });

  if (st.msmeDisallowance > 0) {
    insights.push({
      tone: 'negative',
      title: `${inrShort(st.msmeDisallowance)} to MSME suppliers was overdue at quarter end`,
      text: `You pay interest on it at 3× the Bank Rate, compounded monthly. Under s.43B(h) of the Income-tax Act you can’t deduct it until you pay, so your tax provision went up by about ${inrShort(st.msmeDisallowance * 0.2517)}.`,
    });
    rec.push('Pay MSME suppliers by the agreed date, within 45 days at most. Paying late costs interest and raises your tax.');
  }

  if (st.incentivesEarned > 0)
    insights.push({
      tone: 'positive',
      title: `You earned ${inrShort(st.incentivesEarned)} of export incentives`,
      text: `These are RoDTEP e-scrips and duty drawback on your exports, and they count as revenue. You paid ${inrShort(st.scripsUsed)} of customs duty with scrips and had ${inrShort(s.incentives.scrips)} left at quarter end.`,
    });

  if (st.otCapHit.length)
    insights.push({
      tone: 'negative',
      title: `Overtime ran out in ${st.otCapHit.map((h) => (h === 'KOCHI' ? 'Kochi' : 'Pune')).join(' and ')}`,
      text: 'The OSH Code allows 144 overtime hours per worker per quarter, at twice the normal wage. After that you can only use the other plant or stock you built earlier.',
    });

  // 6c. Document flow: invoice verification, payment run, credit management, GR/IR
  if (st.invoicesBlocked > 0) {
    const open = s.pos.filter((p) => p.invoice && (p.invoice.status === 'blocked' || p.invoice.status === 'creditRequested')).length;
    insights.push({
      tone: st.varianceAccepted > st.creditMemos ? 'negative' : 'neutral',
      title: `Supplier invoices blocked: ${st.invoicesBlocked} of ${st.invoicesPosted}`,
      text: `They did not match the purchase order or the goods receipt. Credit memos brought back ${inrShort(st.creditMemos)}.${st.varianceAccepted ? ` You accepted and paid ${inrShort(st.varianceAccepted)} of differences.` : ''}${open ? ` ${open} invoice${open > 1 ? 's are' : ' is'} still blocked. We don’t pay blocked invoices, but an MSME supplier still has to be paid within 45 days.` : ''}`,
    });
  }

  if (st.discountsTaken > 0 || st.discountsMissed > 0) {
    insights.push({
      tone: st.discountsMissed > st.discountsTaken ? 'neutral' : 'positive',
      title: st.discountsTaken > 0 ? `Cash discounts earned: ${inrShort(st.discountsTaken)}` : `Cash discounts missed: ${inrShort(st.discountsMissed)}`,
      text: `Deccan gives 1.5 % and Kovai 2 % if you pay within 10 days. Paying 20 days early for that is worth about 28–37 % a year, and the cash credit costs ${pct(s.market.odRate, 1)}.${st.discountsMissed > 0 ? ` Discounts not taken this quarter: ${inrShort(st.discountsMissed)}.` : ''} For DPO, these early payments count as open until their due date.`,
    });

    if (st.discountsMissed > 50_000 && s.settings.paymentStrategy === 'DUE') rec.push('Set the payment run to “Take cash discounts” in Finance › Cash flow. The discount is worth more than the interest on the cash credit.');
  }

  if (st.creditBlocks > 0) {
    insights.push({
      tone: 'neutral',
      title: `Sales orders on credit block: ${st.creditBlocks}`,
      text: `These orders took the customer over the credit limit (UKM_BP), which covers unpaid invoices and open orders.${st.creditReleasesManual ? ` You released ${st.creditReleasesManual} yourself (UKM_CASE).` : ''} If you release an order late, it is delivered late. If you raise the limit, you can lose more when a customer does not pay.`,
    });
  }

  let grni = 0;

  for (const p of s.pos) if (p.grir > 0) grni += p.grir;

  if (grni > 0 || st.grirCleared > 0)
    insights.push({
      tone: 'neutral',
      title: `GR/IR at quarter end: ${inrShort(grni)} received but not invoiced`,
      text: `The stock is already in your balance sheet, but the supplier has not billed it yet. Until then it is an accrued liability.${st.grirCleared > 0 ? ` MR11 cleared ${inrShort(st.grirCleared)} of leftover differences on orders with a final invoice.` : ''}`,
    });

  // 6d. Customers, suppliers and rivals (Messages)
  if (st.msgAnswered + st.msgMissed > 0) {
    const bits: string[] = [];
    const pr = st.priceRises;

    if (pr.accepted + pr.negotiated + pr.failed + pr.refused > 0)
      bits.push(`Supplier price rises: ${[pr.accepted && `${pr.accepted} accepted`, pr.negotiated && `${pr.negotiated} negotiated down`, pr.failed && `${pr.failed} negotiation${pr.failed > 1 ? 's' : ''} failed`, pr.refused && `${pr.refused} refused (that supplier delivers late more often for about two months)`].filter(Boolean).join(', ')}.`);

    if (st.rivalReplies.length) {
      const word: Record<string, string> = { match: 'matched', half: 'met halfway', hold: 'kept our price' };
      const cut = st.rivalReplies.some((x) => !x.endsWith(':hold'));
      // SAFETY: partners.ts writes each reply as `${RegionId}:${choice}`, so the part before ':' is a region id.
      bits.push(`Rivals' price cuts: ${st.rivalReplies.map((x) => `${REGIONS[x.split(':')[0] as keyof typeof REGIONS].short} (${word[x.split(':')[1]] ?? x})`).join(', ')}.${cut ? ' A lower price stays until you raise it again.' : ' You kept the margin, but some orders went to the rival while the offer lasted.'}`);
    }

    if (st.claimsINR > 0 || st.claimsRecoveredINR > 0)
      bits.push(`Customer deductions and early-payment discounts: ${[st.claimsINR > 0 && `${inrShort(st.claimsINR)} given as credit notes`, st.claimsRecoveredINR > 0 && `${inrShort(st.claimsRecoveredINR)} recovered`].filter(Boolean).join(', ')}.`);

    if (st.msgMissed) bits.push(`You did not answer ${st.msgMissed} message${st.msgMissed > 1 ? 's' : ''}. The default reply was used and you lost some goodwill.`);
    insights.push({
      tone: st.msgMissed > st.msgAnswered ? 'negative' : 'neutral',
      title: `Messages from customers and suppliers: ${st.msgAnswered} answered${st.msgMissed ? `, ${st.msgMissed} missed` : ''}`,
      text: bits.join(' ') || 'You can read your replies again in the Decision Log.',
    });

    if (st.msgMissed) rec.push('Answer messages before the deadline. Otherwise the default reply is used and you lose some goodwill.');
  }

  const strained = Object.entries(s.partners?.vendors ?? {}).filter(([, v]) => v.rel < 45);

  if (strained.length)
    insights.push({
      tone: 'negative',
      title: `Poor relationship with ${strained.map(([id, v]) => `${VENDORS[id].name} (${Math.round(v.rel)}/100)`).join(', ')}`,
      text: 'This happens when you pay late, end up on credit hold or refuse a price rise. These suppliers deliver late more often and rarely come down in price. It gets better slowly if you pay on time.',
    });

  // 7. GST
  const itc = s.balances.GST_ITC;
  insights.push({
    tone: 'neutral',
    title: `GST: ${inrShort(st.gstPaid)} paid in cash, ${inrShort(itc)} of input credit left`,
    text: `Kerala and Maharashtra have separate GST registrations, so credit in Kochi can’t pay tax in Pune. Exports under LUT are zero-rated.${st.gstRefundClaimed ? ` You claimed a refund of ${inrShort(st.gstRefundClaimed)} this quarter.` : ''}`,
  });

  if (itc > 15_00_000 && st.exportTurnover > 0 && !st.gstRefundClaimed) rec.push(`You have ₹${num(itc / 1e5, 1)} L of unused input credit. File an export refund claim in Finance › GST & export incentives.`);

  // 8. Disruptions
  const evs = SCENARIO.filter((e) => st.eventsSeen.includes(e.id) && e.ops.length);

  if (evs.length) {
    const bits = evs.map((e) => `• ${e.headline}`);
    const offers = s.offers.filter((o) => o.day >= quarterStart(q) && o.day <= s.day);

    for (const o of offers) {
      const so2 = o.soId ? s.salesOrders.find((x) => x.id === o.soId) : undefined;

      const outcome =
        o.status === 'accepted'
          ? so2
            ? so2.status === 'closed' && so2.shippedOnTime >= so2.qty
              ? 'accepted and delivered on time'
              : so2.status === 'open'
                ? `accepted, ${num(so2.shipped)} of ${num(so2.qty)} shipped so far`
                : 'accepted, but delivered late or incomplete'
            : 'accepted'
          : o.status === 'declined'
            ? 'declined'
            : o.status === 'expired'
              ? 'not answered in time'
              : 'still pending';

      bits.push(`• ${REGIONS[o.region].customer} request (${num(o.qty)} × ${PRODUCTS[o.productId].short}): ${outcome}.`);
    }

    if (st.eventDelayedPOs) bits.push(`• Purchase orders delayed by these events: ${st.eventDelayedPOs}.`);
    insights.push({ tone: 'neutral', title: `Events this quarter: ${evs.length}`, text: bits.join('\n') });
  }

  if (!rec.length) rec.push('Good quarter. You could try a small price increase in the EU, where customers react least to price, or longer terms in the Gulf.');

  const decisionsByModule: Record<string, number> = {};

  for (const d of s.decisions) if (d.quarter === q) decisionsByModule[d.module] = (decisionsByModule[d.module] ?? 0) + 1;

  return {
    quarter: q,
    fromDay: quarterStart(q),
    toDay: QUARTER_END[q - 1],
    revenue: pl.netRevenue,
    grossProfit: pl.grossProfit,
    ebit: pl.ebit,
    pbt: pl.pbt,
    pat: pl.pat,
    opMargin: pl.opMargin ?? 0,
    closingCash: s.balances.CASH,
    openingCash: s.quarterOpeningCash,
    workingCapital: workingCapital(s),
    inventoryValue: inventoryValue(s),
    otif: otif ?? 0,
    fillRate: fillRate ?? 0,
    dso,
    dio,
    dpo,
    ccc,
    score: sc.score,
    scoreParts: sc.parts,
    grade: sc.grade,
    stats: { ...st, minCash: Number.isFinite(st.minCash) ? st.minCash : s.balances.CASH, stockoutDays: { ...st.stockoutDays }, eventsSeen: [...st.eventsSeen] },
    cashFlow: { ...s.cashFlow },
    pl: pl.lines,
    insights,
    recommendations: rec.slice(0, 4),
    decisionsByModule,
  };
}

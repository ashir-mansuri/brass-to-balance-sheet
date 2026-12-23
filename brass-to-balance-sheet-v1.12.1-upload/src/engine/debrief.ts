// ─────────────────────────────────────────────────────────────
// Quarter post-mortem: KPIs, balanced score and plain-language
// "why did this happen" insights built from what the student did.
// ─────────────────────────────────────────────────────────────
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

  // 1 ─ Headline
  const vsPrev = prev ? ` (${pl.ebit >= prev.ebit ? 'up' : 'down'} ${inrShort(Math.abs(pl.ebit - prev.ebit))} vs Q${prev.quarter})` : '';
  insights.push({
    tone: pl.ebit > 0 ? (pl.opMargin! >= 0.12 ? 'positive' : 'neutral') : 'negative',
    title: `Operating profit ${inrShort(pl.ebit)} · margin ${pct(pl.opMargin)}`,
    text: `Net revenue ${inrShort(pl.netRevenue)} (exports ${pct(pl.netRevenue ? pl.revExp / (pl.revDom + pl.revExp) : 0, 0)}), gross margin ${pct(pl.grossMargin)}${vsPrev}. Profit after tax ${inrShort(pl.pat)}.`,
  });

  // 2 ─ Service level
  const so = st.stockoutDays;

  if (st.lostUnits > 0) {
    insights.push({
      tone: 'negative',
      title: `Stock-outs cost ${num(st.lostUnits)} units of sales (${inrShort(st.lostRevenue)})`,
      text: `${num(st.ordersCancelled)} orders were cancelled after customers waited past their tolerance. Days with unfilled shippable orders: ${PRODUCTS.VALVE.short} ${so.VALVE}, ${PRODUCTS.SGC.short} ${so.SGC}. Each cancellation also cut regional reputation, which lowers future demand.`,
    });
    rec.push('Run MRP at least weekly and keep ~5 days of finished-goods safety stock per product; switch on overtime when the queue runs short.');
  }

  if (st.ldPaid > 0) {
    insights.push({
      tone: 'negative',
      title: `Late deliveries triggered ${inrShort(st.ldPaid)} of LD penalties`,
      text: `${num(st.ordersLate)} orders shipped after the requested date. Export contracts carry up to 1 % per day (EU, max 10 %). OTIF this quarter: ${pct(otif)}; unit fill rate ${pct(fillRate)}.`,
    });
  }

  if ((otif ?? 0) >= 0.95 && st.lostUnits === 0)
    insights.push({ tone: 'positive', title: `Service level excellent – OTIF ${pct(otif)}`, text: 'Customers received complete orders on time. Reputation rises, supporting demand next quarter.' });

  // 3 ─ Inventory & capacity
  if (dio > 45 || st.overflowCost > 0) {
    insights.push({
      tone: 'negative',
      title: `Inventory averaged ${inrShort(avgInv)} – ${num(dio)} days of COGS`,
      text: `Holding cost ${inrShort(st.holdingCost)}${st.overflowCost ? ` plus ${inrShort(st.overflowCost)} for 3PL overflow storage` : ''}. Excess stock ties up working capital that could have avoided overdraft interest.`,
    });
    rec.push('Order smaller lots more often (balance the fixed ₹38,000 import charge against holding cost – think EOQ) and watch hub storage limits.');
  } else if (dio < 12 && st.lostUnits > 0) {
    insights.push({ tone: 'neutral', title: `Very lean inventory (${num(dio)} days) – but too lean`, text: 'Low stock kept holding cost down, yet the stock-outs above cost far more in lost margin and reputation.' });
  }

  const idleShare = st.payrollCost ? st.idleCost / st.payrollCost : 0;

  if (idleShare > 0.12) {
    insights.push({
      tone: 'negative',
      title: `${inrShort(st.idleCost)} of payroll paid for idle hours (${pct(idleShare, 0)})`,
      text: `Plants used ${pct(st.hoursAvailable ? st.hoursUsed / st.hoursAvailable : 0, 0)} of regular capacity. Regular wages are fixed, so unused hours are expensed as unabsorbed labour instead of being built into inventory.`,
    });
    rec.push('Keep at least two days of released production at each plant, and make sure components are at the right hub before releasing.');
  }

  if (st.overtimeHours > 0)
    insights.push({ tone: 'neutral', title: `Overtime: ${num(st.overtimeHours)} hours`, text: `Overtime premium of ${inrShort(st.overtimePremium)} over regular rates bought extra output. Worth it when the margin on saved orders exceeds the premium.` });

  // 4 ─ Sourcing
  const recv = st.importReceiptsValue + st.domesticReceiptsValue;

  if (recv > 0 && (st.importReceiptsValue > 0 || Math.abs(st.importSavings) > 1)) {
    insights.push({
      tone: st.importSavings >= 0 ? 'positive' : 'negative',
      title: st.importSavings >= 0 ? `Sourcing mix saved ${inrShort(st.importSavings)} vs domestic benchmark` : `Sourcing choices cost ${inrShort(-st.importSavings)} more than the benchmark`,
      text: `Imports were ${pct(st.importReceiptsValue / recv, 0)} of material receipts. Benchmark = Deccan (Pune) / Kovai (Coimbatore) prices. Savings are net of duty, freight and rejected parts${st.qualityLoss ? `; ${num(st.defectUnits)} rejected units cost ${inrShort(st.qualityLoss)}` : ''}.`,
    });
  }

  if (st.itcBlocked > 0) {
    insights.push({ tone: 'negative', title: `${inrShort(st.itcBlocked)} of GST input credit was blocked`, text: "Shree Ganesh Engineering's GSTIN is suspended, so the 18 % GST you paid could not be claimed and became part of material cost – the 'cheapest' vendor was the dearest." });
    rec.push('Check GSTIN status before choosing a vendor: blocked ITC adds 18 % to the effective price.');
  }

  if (st.qualityLoss > 0.01 * pl.cogs) rec.push('Compare vendors on effective cost per GOOD unit, not list price – unvetted vendors give no credit for rejects.');

  if (st.expediteCost > 0) insights.push({ tone: 'neutral', title: `Expediting cost ${inrShort(st.expediteCost)}`, text: `${num(st.expeditedPOs)} purchase orders were air-freighted or rushed. Expediting fixes a shortage, but planning earlier is usually cheaper.` });

  // 5 ─ FX
  const ex = (['EUR', 'USD'] as const).map((c) => fxExposure(s, c));
  const unhedged = ex.reduce((a, e) => a + Math.abs(e.netINR), 0);
  insights.push({
    tone: pl.fx >= 0 ? 'positive' : 'negative',
    title: `FX result ${inrShort(pl.fx)}`,
    text: `Realised on settlements ${inrShort(st.fxRealised)}, quarter-end revaluation of open EUR/USD items ${inrShort(st.fxUnrealised)}, forward contracts ${inrShort(st.fxHedge)}. Carrying ≈${inrShort(unhedged)} of net unhedged exposure into next quarter (EUR ${num(ex[0].net)} · USD ${num(ex[1].net)}).`,
  });

  if (st.forwardsBooked === 0 && unhedged > 40_00_000) rec.push('Hedge 50–80 % of confirmed EUR/USD receivables with 60–90-day forwards (Finance › FX Hedging) to lock in margins.');

  // 6 ─ Liquidity & credit
  if (st.daysOverLimit > 0) {
    insights.push({
      tone: 'negative',
      title: `Liquidity crunch: cash-credit limit breached on ${st.daysOverLimit} days`,
      text: `Vendor payments were deferred, triggering credit holds${st.msmeInterest ? ` and ${inrShort(st.msmeInterest)} of MSMED Act interest (3× bank rate on dues beyond 45 days)` : ''}. Total interest ${inrShort(st.odInterest + st.msmeInterest)}.`,
    });
    rec.push('Time large import advances after big customer collections, and avoid stacking long credit terms with heavy stock builds.');
  } else if (st.daysInOD > 0) {
    insights.push({ tone: 'neutral', title: `Cash credit used on ${st.daysInOD} days`, text: `Overdraft interest ${inrShort(st.odInterest)}. Lowest balance ${inrShort(st.minCash)}. DSO ${num(dso)} days vs DPO ${num(dpo)} days.` });
  } else if (s.balances.CASH > 2_00_00_000) {
    insights.push({ tone: 'neutral', title: `Comfortable liquidity – ${inrShort(s.balances.CASH)} in the bank`, text: 'Idle cash only earns 3.5 %. It could fund larger, cheaper import batches or a growth push.' });
  }

  if (dso > 55) rec.push(`DSO is ${num(dso)} days – consider LC or Net 30/45 for slower payers, or accept slightly lower demand for faster cash.`);

  if (st.badDebts > 0) insights.push({ tone: 'negative', title: `Bad debts ${inrShort(st.badDebts)}`, text: 'A distributor insolvency wiped out part of open domestic receivables. The larger the credit exposure, the larger the loss.' });

  // 6b ─ Treasury details: conversion margin, EEFC, drawing power, MSME / 43B(h), incentives, overtime cap
  if (st.fxMargin > 0)
    insights.push({
      tone: 'neutral',
      title: `Bank FX conversion margin cost ${inrShort(st.fxMargin)}`,
      text: `Every conversion at the bank's card rate costs about 0.25 %.${st.eefcRetainedINR > 0 ? ` You kept ${inrShort(st.eefcRetainedINR)} of export receipts in EEFC accounts, avoiding the margin on imports paid in the same currency.` : ' Keeping USD receipts in an EEFC account to pay USD import bills avoids converting twice.'}`,
    });

  if (st.minDrawingPower < 0.7 * s.market.odLimit)
    insights.push({
      tone: 'neutral',
      title: `Drawing power fell to ${inrShort(st.minDrawingPower)} (sanctioned ${inrShort(s.market.odLimit)})`,
      text: 'The bank lends only 75 % of paid stock (stock not owed to suppliers) and 60 % of receivables under 90 days. Old receivables and stock bought on credit do not count.',
    });

  if (st.msmeDisallowance > 0) {
    insights.push({
      tone: 'negative',
      title: `${inrShort(st.msmeDisallowance)} owed to MSME suppliers past the agreed date at quarter end`,
      text: `Besides MSMED Act interest (3× Bank Rate, compounded monthly), s.43B(h) of the Income-tax Act disallows this amount until paid – your tax provision rose by about ${inrShort(st.msmeDisallowance * 0.2517)}.`,
    });
    rec.push('Pay MSME suppliers within the agreed credit period (max 45 days) – late payment costs interest AND a higher tax bill.');
  }

  if (st.incentivesEarned > 0)
    insights.push({
      tone: 'positive',
      title: `Export incentives earned ${inrShort(st.incentivesEarned)}`,
      text: `RoDTEP e-scrips and duty drawback on export shipments (counted in revenue from operations). Scrips used to pay customs duty: ${inrShort(st.scripsUsed)}; unused scrips at quarter end: ${inrShort(s.incentives.scrips)}.`,
    });

  if (st.otCapHit.length)
    insights.push({
      tone: 'negative',
      title: `Overtime cap reached at ${st.otCapHit.map((h) => (h === 'KOCHI' ? 'Kochi' : 'Pune')).join(' & ')}`,
      text: 'The OSH Code limits overtime to 144 hours per worker per quarter, paid at twice the normal rate. Once the cap is reached, the only extra capacity is the other plant or stock built earlier.',
    });

  // 6c ─ Document flow: invoice verification, payment run, credit management, GR/IR
  if (st.invoicesBlocked > 0) {
    const open = s.pos.filter((p) => p.invoice && (p.invoice.status === 'blocked' || p.invoice.status === 'creditRequested')).length;
    insights.push({
      tone: st.varianceAccepted > st.creditMemos ? 'negative' : 'neutral',
      title: `Invoice verification blocked ${st.invoicesBlocked} of ${st.invoicesPosted} vendor invoices`,
      text: `The three-way match (PO ↔ goods receipt ↔ invoice) caught over-billing. Credit memos recovered ${inrShort(st.creditMemos)}${st.varianceAccepted ? `; ${inrShort(st.varianceAccepted)} of differences were accepted and paid` : ''}.${open ? ` ${open} invoice${open > 1 ? 's are' : ' is'} still blocked – blocked invoices are not paid, and an MSME supplier's clock keeps running.` : ''}`,
    });
  }

  if (st.discountsTaken > 0 || st.discountsMissed > 0) {
    insights.push({
      tone: st.discountsMissed > st.discountsTaken ? 'neutral' : 'positive',
      title: st.discountsTaken > 0 ? `Cash discounts earned: ${inrShort(st.discountsTaken)}` : `Cash discounts missed: ${inrShort(st.discountsMissed)}`,
      text: `Deccan (1.5 % within 10 days) and Kovai (2 % within 10 days) reward early payment. Paying 20 days early for 1.5–2 % is an annual return of about 28–37 %, far above the ${pct(s.market.odRate, 1)} cash-credit rate.${st.discountsMissed > 0 ? ` Discounts not taken this quarter: ${inrShort(st.discountsMissed)}.` : ''} Early discounted payments are counted as open until their due date in DPO.`,
    });

    if (st.discountsMissed > 50_000 && s.settings.paymentStrategy === 'DUE') rec.push('Switch the F110 payment run to "take cash discounts" (Finance › Cash flow) – the discount is worth more than the interest on the cash credit.');
  }

  if (st.creditBlocks > 0) {
    insights.push({
      tone: 'neutral',
      title: `Credit management blocked ${st.creditBlocks} sales order${st.creditBlocks > 1 ? 's' : ''}`,
      text: `Orders that push a customer's exposure (open receivables + open orders) above the UKM_BP limit are blocked and not delivered.${st.creditReleasesManual ? ` You released ${st.creditReleasesManual} manually (UKM_CASE), taking on extra credit risk.` : ''} Late releases cost on-time delivery; a higher limit raises exposure to a slow payer or a default.`,
    });
  }

  let grni = 0;

  for (const p of s.pos) if (p.grir > 0) grni += p.grir;

  if (grni > 0 || st.grirCleared > 0)
    insights.push({
      tone: 'neutral',
      title: `GR/IR at quarter end: ${inrShort(grni)} goods received, not yet invoiced`,
      text: `This is an accrued liability – the stock is in your balance sheet, the vendor bill has not arrived yet.${st.grirCleared > 0 ? ` MR11 cleared ${inrShort(st.grirCleared)} of residues on purchase orders with a final invoice.` : ''}`,
    });

  // 6d ─ Customers, suppliers and rivals (Messages)
  if (st.msgAnswered + st.msgMissed > 0) {
    const bits: string[] = [];
    const pr = st.priceRises;

    if (pr.accepted + pr.negotiated + pr.failed + pr.refused > 0)
      bits.push(`Supplier price rises: ${[pr.accepted && `${pr.accepted} accepted`, pr.negotiated && `${pr.negotiated} negotiated down`, pr.failed && `${pr.failed} negotiation${pr.failed > 1 ? 's' : ''} failed`, pr.refused && `${pr.refused} refused (that supplier now delivers less reliably for a while)`].filter(Boolean).join(', ')}.`);

    if (st.rivalReplies.length) {
      const word: Record<string, string> = { match: 'matched', half: 'met halfway', hold: 'held our price' };
      const cut = st.rivalReplies.some((x) => !x.endsWith(':hold'));
      // SAFETY: partners.ts writes each reply as `${RegionId}:${choice}`, so the part before ':' is a region id.
      bits.push(`Rivals' price cuts: ${st.rivalReplies.map((x) => `${REGIONS[x.split(':')[0] as keyof typeof REGIONS].short} – ${word[x.split(':')[1]] ?? x}`).join('; ')}.${cut ? ' A cut price stays in force until you raise it again.' : ' Holding the price keeps the margin; some orders go to the rival while the offer lasts.'}`);
    }

    if (st.claimsINR > 0 || st.claimsRecoveredINR > 0)
      bits.push(`Customer deductions and early-payment discounts: ${[st.claimsINR > 0 && `${inrShort(st.claimsINR)} given as credit notes`, st.claimsRecoveredINR > 0 && `${inrShort(st.claimsRecoveredINR)} recovered by insisting or splitting`].filter(Boolean).join(', ')}.`);

    if (st.msgMissed) bits.push(`${st.msgMissed} message${st.msgMissed > 1 ? 's' : ''} went unanswered – the default applied each time, and silence cost goodwill.`);
    insights.push({
      tone: st.msgMissed > st.msgAnswered ? 'negative' : 'neutral',
      title: `Customers & suppliers: ${st.msgAnswered} message${st.msgAnswered === 1 ? '' : 's'} answered${st.msgMissed ? `, ${st.msgMissed} missed` : ''}`,
      text: bits.join(' ') || 'Every reply changes cost, cash or goodwill – the decision log keeps each one.',
    });

    if (st.msgMissed) rec.push('Answer Messages before their deadline – when you stay silent, the customer or supplier decides for you.');
  }

  const strained = Object.entries(s.partners?.vendors ?? {}).filter(([, v]) => v.rel < 45);

  if (strained.length)
    insights.push({
      tone: 'negative',
      title: `Strained supplier relationship${strained.length > 1 ? 's' : ''}: ${strained.map(([id, v]) => `${VENDORS[id].name} (${Math.round(v.rel)}/100)`).join(', ')}`,
      text: 'Late payments, credit holds and hard refusals make a supplier serve other customers first: their on-time delivery drops and they rarely give way in a negotiation. Paying on time rebuilds trust slowly.',
    });

  // 7 ─ GST
  const itc = s.balances.GST_ITC;
  insights.push({
    tone: 'neutral',
    title: `GST: ${inrShort(st.gstPaid)} paid in cash, ITC balance ${inrShort(itc)}`,
    text: `Kerala and Maharashtra are separate GST registrations: credit piling up in Kochi (imports, exports, branch transfers) cannot pay tax owed in Pune. Exports under LUT are zero-rated.${st.gstRefundClaimed ? ` Refund claimed this quarter: ${inrShort(st.gstRefundClaimed)}.` : ''}`,
  });

  if (itc > 15_00_000 && st.exportTurnover > 0 && !st.gstRefundClaimed) rec.push(`₹${num(itc / 1e5, 1)} L of ITC is idle in the credit ledger – file an export refund claim in Finance › GST.`);

  // 8 ─ Disruptions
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
                ? `accepted – ${num(so2.shipped)} of ${num(so2.qty)} shipped so far`
                : 'accepted but delivered late / incomplete'
            : 'accepted'
          : o.status === 'declined'
            ? 'declined'
            : o.status === 'expired'
              ? 'left to expire (customer annoyed)'
              : 'still pending';

      bits.push(`• ${REGIONS[o.region].customer} request (${num(o.qty)} × ${PRODUCTS[o.productId].short}): ${outcome}.`);
    }

    if (st.eventDelayedPOs) bits.push(`• ${st.eventDelayedPOs} open purchase orders were delayed by disruptions.`);
    insights.push({ tone: 'neutral', title: `Disruptions this quarter (${evs.length})`, text: bits.join('\n') });
  }

  if (!rec.length) rec.push('Strong quarter. Try a small EU price increase (EU demand is least price-sensitive) or longer Gulf terms to grow profitably.');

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

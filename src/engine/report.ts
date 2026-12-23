// Session report for faculty submission (JSON + CSV).
import { COMPANY, TOTAL_DAYS } from '../data/masterData';
import { marketLabel } from './market';
import { quarterOf } from './calc';
import { gradeOf } from './debrief';
import { LESSONS, PASS_MARK } from '../data/training';
import { buildBalanceSheet, kpis, plYTD } from './selectors';
import type { SimState } from './types';

export const APP_VERSION = '1.12.1';

export function overallScore(s: SimState): number | null {
  if (!s.quarters.length) return null;

  return Math.round(s.quarters.reduce((a, q) => a + q.score, 0) / s.quarters.length);
}

/** Whole-year figures from the closed quarters (null until a quarter is closed) */
export function yearTotals(s: SimState) {
  const qs = s.quarters;

  if (!qs.length) return null;
  const sum = (f: (q: (typeof qs)[number]) => number) => qs.reduce((a, q) => a + f(q), 0);
  const revenue = sum((q) => q.revenue);
  const ebit = sum((q) => q.ebit);
  const closed = sum((q) => q.stats.ordersClosed);
  const score = overallScore(s)!;

  return {
    revenue,
    ebit,
    pat: sum((q) => q.pat),
    margin: revenue > 0 ? ebit / revenue : 0,
    otif: closed ? sum((q) => q.stats.ordersOTIF) / closed : null,
    ordersClosed: closed,
    ordersOTIF: sum((q) => q.stats.ordersOTIF),
    /** average of the quarters' score parts, same scale as one quarter */
    parts: {
      profit: Math.round(sum((q) => q.scoreParts.profit) / qs.length),
      service: Math.round(sum((q) => q.scoreParts.service) / qs.length),
      liquidity: Math.round(sum((q) => q.scoreParts.liquidity) / qs.length),
      efficiency: Math.round(sum((q) => q.scoreParts.efficiency) / qs.length),
    },
    openingCash: qs[0].openingCash,
    closingCash: qs.at(-1)!.closingCash,
    score,
    grade: gradeOf(score),
  };
}

/** Small FNV-1a fingerprint of the decision log – lets faculty spot edited files. */
export function fingerprint(s: SimState): string {
  const text = JSON.stringify([s.seed, s.marketMode, s.day, s.decisions.map((d) => [d.day, d.action, d.detail])]);
  let h = 0x811c9dc5;

  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }

  return (h >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

function trainingLabel(t: { lessonsOpened: number; lessons: number; attempts: number; bestScore: string | null; passed: boolean; passedAt: string | null }): string {
  if (!t.attempts && !t.lessonsOpened) return 'not started';
  const lessons = `${t.lessonsOpened}/${t.lessons} lessons opened`;

  if (!t.attempts) return `${lessons}, knowledge check not taken`;

  return `${t.passed ? `passed (pass mark ${PASS_MARK})` : 'not passed yet'}, best ${t.bestScore} in ${t.attempts} attempt${t.attempts === 1 ? '' : 's'}, ${lessons}${t.passedAt ? `, first passed ${t.passedAt.slice(0, 10)}` : ''}`;
}

export function buildReport(s: SimState) {
  const k = kpis(s);
  const ytd = plYTD(s);
  const bs = buildBalanceSheet(s);
  const score = overallScore(s);

  return {
    app: 'Brass to Balance Sheet – An ERP simulation (Malabar Precision & Exports)',
    version: APP_VERSION,
    generatedAt: new Date().toISOString(),
    company: COMPANY.name,
    student: s.student,
    scenarioSeed: s.seed,
    market: marketLabel(s.marketMode ?? 'SIM'),
    guidedMode: s.tutorial.enabled,
    hintCluesOpened: s.tutorial.clues ?? 0,
    training: {
      lessonsOpened: s.training?.read.length ?? 0,
      lessons: LESSONS.length,
      attempts: s.training?.attempts ?? 0,
      bestScore: s.training?.attempts ? `${s.training.best}/${s.training.of}` : null,
      passed: !!s.training?.passedAt,
      passedAt: s.training?.passedAt ?? null,
    },
    messages: {
      received: s.inbox.filter((m) => m.status !== 'info').length,
      answered: s.inbox.filter((m) => m.status === 'answered').length,
      unanswered: s.inbox.filter((m) => m.status === 'expired').length,
      waiting: s.inbox.filter((m) => m.status === 'open').length,
    },
    supplierRelationships: Object.fromEntries(Object.entries(s.partners.vendors).map(([id, v]) => [id, Math.round(v.rel)])),
    progress: { day: s.day, of: TOTAL_DAYS, quarter: quarterOf(s.day), finished: s.finished },
    overall: { score, grade: score === null ? null : gradeOf(score) },
    fingerprint: fingerprint(s),
    currentKpis: {
      cash: Math.round(k.cash),
      workingCapital: Math.round(k.workingCapital),
      inventoryValue: Math.round(k.inventory),
      otifQTD: k.otif,
      fillRateQTD: k.fill,
      netGstPayable: Math.round(k.netGst),
      operatingMarginQTD: k.opMargin,
      fx: s.fx,
      reputation: s.reputation,
    },
    profitAndLossYTD: ytd.lines.map((l) => ({ line: l.label, inr: Math.round(l.value) })),
    balanceSheet: {
      assets: bs.assets.map((l) => ({ line: l.label, inr: Math.round(l.value) })),
      liabilities: bs.liabilities.map((l) => ({ line: l.label, inr: Math.round(l.value) })),
      equity: bs.equity.map((l) => ({ line: l.label, inr: Math.round(l.value) })),
      check: bs.diff,
    },
    quarters: s.quarters.map((q) => ({
      quarter: q.quarter,
      revenue: Math.round(q.revenue),
      grossProfit: Math.round(q.grossProfit),
      ebit: Math.round(q.ebit),
      pat: Math.round(q.pat),
      operatingMargin: q.opMargin,
      closingCash: Math.round(q.closingCash),
      inventoryValue: Math.round(q.inventoryValue),
      otif: q.otif,
      fillRate: q.fillRate,
      dso: Math.round(q.dso),
      dio: Math.round(q.dio),
      dpo: Math.round(q.dpo),
      ccc: Math.round(q.ccc),
      score: q.score,
      grade: q.grade,
      scoreParts: q.scoreParts,
      lostUnits: q.stats.lostUnits,
      ldPenalties: Math.round(q.stats.ldPaid),
      fxRealised: Math.round(q.stats.fxRealised),
      fxUnrealised: Math.round(q.stats.fxUnrealised),
      fxHedge: Math.round(q.stats.fxHedge),
      interest: Math.round(q.stats.odInterest + q.stats.msmeInterest),
      invoicesBlocked: q.stats.invoicesBlocked,
      creditMemos: Math.round(q.stats.creditMemos),
      discountsTaken: Math.round(q.stats.discountsTaken),
      discountsMissed: Math.round(q.stats.discountsMissed),
      creditBlocks: q.stats.creditBlocks,
      grirCleared: Math.round(q.stats.grirCleared),
      insights: q.insights.map((i) => `${i.title}: ${i.text}`),
      recommendations: q.recommendations,
    })),
    decisions: s.decisions.map((d) => ({ day: d.day, quarter: d.quarter, module: d.module.toUpperCase(), action: d.action, detail: d.detail, cashAtDecision: Math.round(d.cash) })),
  };
}

type Cell = string | number | boolean | null | undefined;

const esc = (v: Cell) => {
  const t = v === null || v === undefined ? '' : String(v);

  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

const row = (...cells: Cell[]) => cells.map(esc).join(',');

export function reportToCSV(s: SimState): string {
  const r = buildReport(s);
  const out: string[] = [];
  out.push(row('BRASS TO BALANCE SHEET – SESSION REPORT'));
  out.push(row('Student name', r.student.name), row('Roll no.', r.student.roll), row('Batch / section', r.student.batch));
  out.push(row('Generated', r.generatedAt), row('Scenario seed', r.scenarioSeed), row('Market', r.market), row('Guided mode', r.guidedMode ? 'on' : 'off'), row('Hint clues opened', r.hintCluesOpened), row('Pre-game training', trainingLabel(r.training)), row('Progress', `Day ${r.progress.day} of ${r.progress.of}`));
  out.push(row('Messages received', r.messages.received), row('Messages answered', r.messages.answered), row('Messages left unanswered', r.messages.unanswered));
  out.push(row('Supplier relationships (0–100)', Object.entries(r.supplierRelationships).map(([id, v]) => `${id} ${v}`).join(' · ')));
  out.push(row('Overall score', r.overall.score ?? 'n/a'), row('Grade', r.overall.grade ?? 'n/a'), row('Fingerprint', r.fingerprint));
  out.push('');
  out.push(row('QUARTER RESULTS'));
  out.push(row('Quarter', 'Revenue ₹', 'Gross profit ₹', 'EBIT ₹', 'PAT ₹', 'Op. margin %', 'Closing cash ₹', 'Inventory ₹', 'OTIF %', 'Fill rate %', 'DSO', 'DIO', 'DPO', 'CCC', 'Lost units', 'LD ₹', 'FX total ₹', 'Interest ₹', 'Invoices blocked', 'Credit memos ₹', 'Cash discounts ₹', 'Discounts missed ₹', 'Credit blocks', 'GR/IR cleared ₹', 'Score', 'Grade'));

  for (const q of r.quarters)
    out.push(
      row(
        `Q${q.quarter}`, q.revenue, q.grossProfit, q.ebit, q.pat, (q.operatingMargin * 100).toFixed(1), q.closingCash, q.inventoryValue,
        (q.otif * 100).toFixed(1), (q.fillRate * 100).toFixed(1), q.dso, q.dio, q.dpo, q.ccc, q.lostUnits, q.ldPenalties,
        q.fxRealised + q.fxUnrealised + q.fxHedge, q.interest, q.invoicesBlocked, q.creditMemos, q.discountsTaken, q.discountsMissed, q.creditBlocks, q.grirCleared, q.score, q.grade,
      ),
    );
  out.push('');
  out.push(row('PROFIT & LOSS – YEAR TO DATE'), row('Line', '₹'));

  for (const l of r.profitAndLossYTD) out.push(row(l.line, l.inr));
  out.push('');
  out.push(row('BALANCE SHEET'), row('Section', 'Line', '₹'));

  for (const l of r.balanceSheet.assets) out.push(row('Assets', l.line, l.inr));

  for (const l of r.balanceSheet.liabilities) out.push(row('Liabilities', l.line, l.inr));

  for (const l of r.balanceSheet.equity) out.push(row('Equity', l.line, l.inr));
  out.push(row('Check (should be 0)', '', r.balanceSheet.check));
  out.push('');
  out.push(row('DECISION LOG'), row('Day', 'Quarter', 'Module', 'Action', 'Detail', 'Cash at decision ₹'));

  for (const d of r.decisions) out.push(row(d.day, `Q${d.quarter}`, d.module, d.action, d.detail, d.cashAtDecision));
  out.push('');
  out.push(row('QUARTER DEBRIEF NOTES'));

  for (const q of r.quarters) {
    for (const i of q.insights) out.push(row(`Q${q.quarter}`, i));

    for (const x of q.recommendations) out.push(row(`Q${q.quarter} – next step`, x));
  }

  return '﻿' + out.join('\r\n');
}

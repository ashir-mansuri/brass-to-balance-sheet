// ─────────────────────────────────────────────────────────────
// Quarter-end closing cockpit, run by the student step by step:
//   1. MR11 / F.19  GR/IR clearing & regrouping
//   2. FAGL_FCV     foreign-currency revaluation + forward MTM
//   3. Tax          income-tax provision (incl. s.43B(h))
//   4. OB52         trial balance check & close the posting period
// ─────────────────────────────────────────────────────────────
import { TAX_RATE, TOTAL_DAYS, VENDORS } from '../data/masterData';
import { num } from '../lib/format';
import { fxOf, quarterOf } from './calc';
import { buildQuarterSummary } from './debrief';
import { emptyCashFlow, emptyStats } from './initialState';
import { ACCOUNT_IDS, ACCOUNTS, JE, post, r2 } from './ledger';
import { addNews } from './ops';
import { buildBalanceSheet, forwardMTM, msmeDisallowance, plYTD } from './selectors';
import type { AccountId, CloseTask, FxCurrency, PurchaseOrder, SimState } from './types';

export const CLOSE_STEPS: { id: CloseTask; tcode: string; title: string; what: string }[] = [
  { id: 'GRIR', tcode: 'MR11 · F.19', title: 'GR/IR clearing & regrouping', what: 'Write off GR/IR residues on purchase orders whose invoice is final, then split the remaining balance into goods received but not invoiced (an accrued liability) and invoiced but not received.' },
  { id: 'FX', tcode: 'FAGL_FCV', title: 'Foreign-currency revaluation', what: 'Revalue open EUR/USD receivables, payables and EEFC balances at the closing rate (Ind AS 21) and mark forward contracts to market (Ind AS 109).' },
  { id: 'TAX', tcode: 'F-02', title: 'Income-tax provision', what: 'Provide current tax at 25.17 % (s.115BAA) on year-to-date taxable profit, adding back MSME dues unpaid beyond the agreed date (s.43B(h)).' },
  { id: 'TB', tcode: 'OB52', title: 'Trial balance & close period', what: 'Check that debits equal credits and the balance sheet balances, then close the posting period. The quarter debrief follows.' },
];

export function startClosing(s: SimState) {
  const q = quarterOf(s.day);
  s.closing = { quarter: q, done: [], je: {} };
  s.pauseToken++;
  addNews(s, `Period-end: Q${q} closing cockpit is open – run the four closing steps to close the books`, 'system', 'info', 'GR/IR clearing → FX revaluation → tax provision → trial balance & period close.');
}

export const nextStep = (s: SimState): CloseTask | null => (s.closing ? (CLOSE_STEPS.find((c) => !s.closing!.done.includes(c.id))?.id ?? null) : null);

// ── 1. GR/IR ────────────────────────────────────────────────
export interface GrirRow {
  po: PurchaseOrder;
  vendor: string;
  balance: number; // credit positive
  kind: 'GRNI' | 'IRNR';
  clearable: boolean;
  note: string;
}

export function grirRows(s: SimState): GrirRow[] {
  return s.pos
    .filter((p) => Math.abs(p.grir) >= 0.01)
    .map((p) => {
      const inv = p.invoice;
      const final = !!inv && (inv.status === 'posted' || inv.status === 'credited');

      const note = !inv || inv.status === 'expected'
        ? 'Invoice not yet received – accrual stays open'
        : inv.status === 'blocked' || inv.status === 'creditRequested'
          ? 'Invoice in dispute – resolve before clearing'
          : p.grir < 0
            ? 'Invoiced quantity above goods received, accepted – write off'
            : 'Residual after final invoice – write off';

      return { po: p, vendor: VENDORS[p.vendorId].name, balance: p.grir, kind: p.grir > 0 ? 'GRNI' : 'IRNR', clearable: final, note } satisfies GrirRow;
    })
    .sort((a, b) => Number(b.clearable) - Number(a.clearable) || Math.abs(b.balance) - Math.abs(a.balance));
}

export function grirSplit(s: SimState) {
  let grni = 0;
  let irnr = 0;

  for (const p of s.pos) {
    if (p.grir > 0) grni += p.grir;
    else if (p.grir < 0) irnr -= p.grir;
  }

  return { grni: r2(grni), irnr: r2(irnr) };
}

function runGrir(s: SimState): number {
  const rows = grirRows(s).filter((r) => r.clearable);
  const je = new JE(`Q${s.closing!.quarter} close · MR11 GR/IR account maintenance (${rows.length} PO${rows.length === 1 ? '' : 's'})`, `MR11-Q${s.closing!.quarter}`);
  let total = 0;

  for (const r of rows) {
    if (r.balance > 0) je.dr('GRIR', r.balance).cr('PRICE_DIFF', r.balance);
    else je.dr('PRICE_DIFF', -r.balance).cr('GRIR', -r.balance);
    r.po.grirCleared = r2((r.po.grirCleared ?? 0) + r.balance);
    r.po.grir = 0;
    total += Math.abs(r.balance);
  }

  s.stats.grirCleared += total;

  return post(s, je);
}

// ── 2. FX revaluation ───────────────────────────────────────
export interface FxRow {
  label: string;
  account: AccountId;
  currency: FxCurrency;
  fc: number;
  booked: number;
  now: number;
  diff: number; // effect on profit (+ = gain)
}

export function fxRows(s: SimState): FxRow[] {
  const rows: FxRow[] = [];

  for (const it of [...s.arItems, ...s.apItems]) {
    if (it.status !== 'open' || it.currency === 'INR') continue;
    const now = r2(it.fcOpen * fxOf(s, it.currency));
    const diff = r2(now - it.bookedINR);
    rows.push({ label: `${it.kind} ${it.ref} · ${it.partner}`, account: it.kind, currency: it.currency, fc: it.fcOpen, booked: it.bookedINR, now, diff: it.kind === 'AR' ? diff : -diff });
  }

  for (const c of (['USD', 'EUR'] satisfies FxCurrency[])) {
    const e = s.eefc[c];

    if (e.fc <= 0) continue;
    const now = r2(e.fc * s.fx[c]);
    rows.push({ label: `EEFC account (${c})`, account: 'EEFC', currency: c, fc: e.fc, booked: e.bookedINR, now, diff: r2(now - e.bookedINR) });
  }

  for (const f of s.forwards) {
    if (f.status !== 'open') continue;
    const mtm = forwardMTM(s, f);
    rows.push({ label: `Forward ${f.id} (${f.direction} ${f.currency})`, account: 'DERIV', currency: f.currency, fc: f.amountFC, booked: f.carriedMTM, now: mtm, diff: r2(mtm - f.carriedMTM) });
  }

  return rows;
}

function runFx(s: SimState): number {
  const q = s.closing!.quarter;
  const je = new JE(`Q${q} close · FAGL_FCV revaluation of EUR/USD items, EEFC balances & forward MTM`, `FCV-Q${q}`);
  let unreal = 0;

  for (const it of [...s.arItems, ...s.apItems]) {
    if (it.status !== 'open' || it.currency === 'INR') continue;
    const now = r2(it.fcOpen * fxOf(s, it.currency));
    const diff = r2(now - it.bookedINR);

    if (!diff) continue;

    if (it.kind === 'AR') {
      je.dr('AR', diff).cr('FX_UNREAL', diff);
      unreal += diff;
    } else {
      je.cr('AP', diff).dr('FX_UNREAL', diff);
      unreal -= diff;
    }

    it.bookedINR = now;
  }

  for (const c of (['USD', 'EUR'] satisfies FxCurrency[])) {
    const e = s.eefc[c];

    if (e.fc <= 0) continue;
    const now = r2(e.fc * s.fx[c]);
    const diff = r2(now - e.bookedINR);

    if (diff) {
      je.dr('EEFC', diff).cr('FX_UNREAL', diff);
      unreal += diff;
      e.bookedINR = now;
    }
  }

  let hedge = 0;

  for (const f of s.forwards) {
    if (f.status !== 'open') continue;
    const mtm = forwardMTM(s, f);
    const delta = r2(mtm - f.carriedMTM);

    if (delta) {
      je.dr('DERIV', delta).cr('FX_HEDGE', delta);
      hedge += delta;
    }

    f.carriedMTM = mtm;
  }

  s.stats.fxUnrealised += unreal;
  s.stats.fxHedge += hedge;

  return post(s, je);
}

// ── 3. Tax ──────────────────────────────────────────────────
export function taxPreview(s: SimState) {
  const disallow = msmeDisallowance(s);
  const pbt = plYTD(s).pbt;
  const taxable = pbt + disallow;
  const target = r2(Math.max(0, taxable) * TAX_RATE);

  return { pbt, disallow, taxable, target, provided: s.taxProvidedYTD, delta: r2(target - s.taxProvidedYTD) };
}

function runTax(s: SimState): number {
  const t = taxPreview(s);
  s.stats.msmeDisallowance = t.disallow;
  const q = s.closing!.quarter;
  const id = t.delta ? post(s, new JE(`Q${q} close · income-tax provision (YTD taxable profit ${num(t.taxable)})`, `TAX-Q${q}`).dr('TAX_EXP', t.delta).cr('TAX_PAY', t.delta)) : 0;
  s.taxProvidedYTD = t.target;

  return id;
}

// ── 4. Trial balance & period close ─────────────────────────
export function trialBalance(s: SimState) {
  let dr = 0;
  let cr = 0;

  const rows = ACCOUNT_IDS
    .map((id) => ({ id, ...ACCOUNTS[id], balance: s.balances[id] ?? 0 }))
    .filter((r) => Math.abs(r.balance) >= 0.5);

  for (const r of rows) {
    if (r.balance > 0) dr += r.balance;
    else cr -= r.balance;
  }

  const bs = buildBalanceSheet(s);

  return { rows, dr: r2(dr), cr: r2(cr), diff: r2(dr - cr), bsDiff: bs.diff };
}

function finalize(s: SimState) {
  const q = s.closing!.quarter;
  const summary = buildQuarterSummary(s, q);
  s.quarters.push(summary);
  s.quarterOpening = { ...s.balances };
  s.stats = emptyStats();
  s.cashFlow = emptyCashFlow();
  s.quarterOpeningCash = s.balances.CASH;
  s.otUsedQ = { KOCHI: 0, PUNE: 0 };
  s.closing = null;
  s.pendingDebrief = q;
  s.toast = null; // an earlier closing-step confirmation must not sit on top of the debrief
  s.pauseToken++;

  if (s.day >= TOTAL_DAYS) {
    s.finished = true;
    addNews(s, `FY 2027-28 closed. Final score: ${Math.round(s.quarters.reduce((a, x) => a + x.score, 0) / s.quarters.length)} / 100 – download your session report`, 'system', 'positive');
  } else addNews(s, `OB52: period Q${q} closed – read the debrief, then plan Q${q + 1}`, 'system', 'info');
}

/** Run one closing step; returns an error message if it is out of order. */
export function runCloseStep(s: SimState, step: CloseTask): string | null {
  if (!s.closing) return 'No period-end close is in progress';
  const next = nextStep(s);

  if (step !== next) return next ? `Run the steps in order – next is ${CLOSE_STEPS.find((c) => c.id === next)!.title}` : 'All steps done';

  if (step === 'GRIR') s.closing.je.GRIR = runGrir(s);
  else if (step === 'FX') s.closing.je.FX = runFx(s);
  else if (step === 'TAX') s.closing.je.TAX = runTax(s);
  else {
    const tb = trialBalance(s);

    if (Math.abs(tb.diff) > 1 || Math.abs(tb.bsDiff) > 1) return `Trial balance does not balance (difference ${num(tb.diff)}) – contact your instructor`;
    s.closing.done.push('TB');
    finalize(s);

    return null;
  }

  s.closing.done.push(step);

  return null;
}

export function closeAll(s: SimState) {
  let guard = 0;

  while (s.closing && guard++ < 5) {
    const n = nextStep(s);

    if (!n || runCloseStep(s, n)) break;
  }
}

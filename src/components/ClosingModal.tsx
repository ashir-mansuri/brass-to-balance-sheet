// Quarter-end closing cockpit: the student runs the closing steps in order,
// sees what each one will post, and closes the period (OB52).
import { useState } from 'react';
import { QUARTER_END } from '../data/calendar';
import { TAX_RATE } from '../data/masterData';
import { dateLabel, longDate } from '../engine/calc';
import { CLOSE_STEPS, fxRows, grirRows, grirSplit, nextStep, taxPreview, trialBalance } from '../engine/closing';
import { ACCOUNTS } from '../engine/ledger';
import type { CloseTask } from '../engine/types';
import { useSim } from '../hooks/useSimulation';
import { inr, inrShort, money, num, signedShort } from '../lib/format';
import { DocLink } from './DocFlow';
import { Icon } from './icons';
import { Badge, Button, cx, Modal, Table, td, tdR, th, thR } from './ui';

export function ClosingModal({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useSim();
  const c = state.closing;
  const [peek, setPeek] = useState<CloseTask | null>(null);

  if (!c) return null;
  const next = nextStep(state);
  const shown = peek ?? next ?? 'TB';

  const run = (step: CloseTask) => {
    dispatch({ type: 'CLOSE_STEP', step });
    setPeek(null);
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Icon name="book" /> Period-end closing · Q{c.quarter} · {longDate(QUARTER_END[c.quarter - 1])}
        </span>
      }
      footer={
        <Button variant="ghost" onClick={onClose}>
          Minimise – resolve open items first
        </Button>
      }
    >
      <p className="mb-3 text-[13px] text-muted">
        The quarter has ended and the clock is frozen. Close the books in the order a finance team would. You can minimise this window to clear blocked invoices or check reports, then reopen it from the <b>Close Q{c.quarter}</b> button.
      </p>
      <div className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <ol className="space-y-2">
          {CLOSE_STEPS.map((st, i) => {
            const done = c.done.includes(st.id);
            const isNext = st.id === next;

            return (
              <li key={st.id}>
                <button
                  onClick={() => setPeek(st.id)}
                  className={cx(
                    'flex w-full items-start gap-2 rounded-md border px-3 py-2 text-left',
                    shown === st.id ? 'border-brand bg-brand-soft' : 'border-line bg-surface hover:bg-canvas',
                  )}
                >
                  <span className={cx('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[12px] font-semibold', done ? 'bg-good-strong text-white' : isNext ? 'bg-brand text-white' : 'bg-line text-muted')}>
                    {done ? <Icon name="check" size={12} /> : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-mono text-[12px] font-semibold text-muted">{st.tcode}</span>
                    <span className="block text-[13px] font-semibold leading-snug">{st.title}</span>
                    {done && c.je[st.id] ? <span className="block text-[12px] text-muted">FI doc #{c.je[st.id]}</span> : done ? <span className="block text-[12px] text-muted">Nothing to post</span> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="min-w-0">
          <div className="mb-2 text-[13px] text-muted">{CLOSE_STEPS.find((x) => x.id === shown)!.what}</div>
          {shown === 'GRIR' && <GrirStep />}
          {shown === 'FX' && <FxStep />}
          {shown === 'TAX' && <TaxStep />}
          {shown === 'TB' && <TbStep />}
          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            {c.done.includes(shown) ? (
              <Badge tone="good">Done</Badge>
            ) : shown === next ? (
              <Button variant="primary" onClick={() => run(shown)}>
                {shown === 'GRIR' ? 'Run MR11 & regroup' : shown === 'FX' ? 'Run FAGL_FCV revaluation' : shown === 'TAX' ? 'Post tax provision' : `Close period Q${c.quarter} (OB52)`}
              </Button>
            ) : (
              <span className="text-xs text-muted">Run the earlier steps first.</span>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function GrirStep() {
  const { state } = useSim();
  const rows = grirRows(state);
  const split = grirSplit(state);
  const clear = rows.filter((r) => r.clearable).reduce((a, r) => a + r.balance, 0);
  const disputed = state.pos.filter((p) => p.invoice?.status === 'blocked' || p.invoice?.status === 'creditRequested').length;

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <Box label="Goods received, not invoiced (liability)" value={inrShort(split.grni)} />
        <Box label="Invoiced, not received (asset)" value={inrShort(split.irnr)} />
        <Box label="MR11 write-off – profit effect" value={signedShort(clear)} sub={clear > 0 ? 'gain (accrual no longer needed)' : clear < 0 ? 'expense (paid for goods not received)' : 'nothing to clear'} />
      </div>
      {disputed > 0 && (
        <div className="rounded-md border border-warn/40 bg-warn/5 px-3 py-2 text-[12px]">
          {disputed} invoice{disputed > 1 ? 's are' : ' is'} still blocked or awaiting a credit memo. Its GR/IR stays open – resolve it in Materials › Invoice verification, or carry it into the next quarter.
        </div>
      )}
      {rows.length ? (
        <Table>
          <thead>
            <tr>
              <th className={th}>PO</th>
              <th className={th}>Vendor</th>
              <th className={thR}>GR/IR balance</th>
              <th className={th}>Regrouped as</th>
              <th className={th}>MR11</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 14).map((r) => (
              <tr key={r.po.id}>
                <td className={td}>
                  <DocLink kind="PO" id={r.po.id} />
                </td>
                <td className={td}>{r.vendor}</td>
                <td className={tdR}>{r.balance > 0 ? `Cr ${inr(r.balance)}` : `Dr ${inr(-r.balance)}`}</td>
                <td className={td}>{r.kind === 'GRNI' ? 'Accrued liability' : 'Asset'}</td>
                <td className={cx(td, 'text-[12px]')}>{r.clearable ? <Badge tone="warn">Write off</Badge> : <span className="text-muted">{r.note}</span>}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <p className="text-[13px] text-muted">The GR/IR account is empty – every goods receipt has been matched by its invoice.</p>
      )}
    </div>
  );
}

function FxStep() {
  const { state } = useSim();
  const rows = fxRows(state);
  const total = rows.reduce((a, r) => a + r.diff, 0);

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <Box label="Closing rate USD" value={`₹${state.fx.USD.toFixed(2)}`} />
        <Box label="Closing rate EUR" value={`₹${state.fx.EUR.toFixed(2)}`} />
        <Box label="Unrealised gain / (loss)" value={signedShort(total)} tone={total < 0 ? 'bad' : total > 0 ? 'good' : undefined} />
      </div>
      {rows.length ? (
        <Table className="max-h-[320px] overflow-y-auto">
          <thead className="sticky top-0">
            <tr>
              <th className={th}>Item</th>
              <th className={thR}>Foreign currency</th>
              <th className={thR}>Book value</th>
              <th className={thR}>At closing rate</th>
              <th className={thR}>Gain / (loss)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td className={td}>
                  <span className="mr-1.5 text-[12px] text-muted">{ACCOUNTS[r.account].gl}</span>
                  {r.label}
                </td>
                <td className={tdR}>{money(r.fc, r.currency)}</td>
                <td className={tdR}>{inr(r.booked)}</td>
                <td className={tdR}>{inr(r.now)}</td>
                <td className={cx(tdR, r.diff < 0 ? 'text-bad' : r.diff > 0 ? 'text-good' : '')}>{signedShort(r.diff)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <p className="text-[13px] text-muted">No open foreign-currency items.</p>
      )}
    </div>
  );
}

function TaxStep() {
  const { state } = useSim();
  const t = taxPreview(state);

  const rows: [string, number, boolean?][] = [
    ['Profit before tax, year to date', t.pbt],
    ['Add: MSME dues unpaid past the agreed date (s.43B(h))', t.disallow],
    ['Taxable profit (estimate)', t.taxable, true],
    [`Tax for the year to date at ${(TAX_RATE * 100).toFixed(2)} %`, t.target],
    ['Less: provided in earlier quarters', -t.provided],
    ['Provision to post now', t.delta, true],
  ];

  return (
    <div className="space-y-2">
      <Table>
        <tbody>
          {rows.map(([l, v, strong]) => (
            <tr key={l}>
              <td className={cx(td, strong && 'font-semibold')}>{l}</td>
              <td className={cx(tdR, strong && 'font-semibold')}>{inr(v)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="text-xs text-muted">
        Advance tax paid so far: {inrShort(state.advanceTaxPaid)}. The provision is netted against it on the balance sheet. A loss year-to-date gives no provision (and no deferred-tax asset in this simulation).
      </p>
    </div>
  );
}

function TbStep() {
  const { state } = useSim();
  const tb = trialBalance(state);
  const ok = Math.abs(tb.diff) <= 1 && Math.abs(tb.bsDiff) <= 1;

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <Box label="Σ debit balances" value={inr(tb.dr)} />
        <Box label="Σ credit balances" value={inr(tb.cr)} />
        <Box label="Difference" value={num(tb.diff)} tone={ok ? 'good' : 'bad'} sub={ok ? 'Trial balance agrees' : 'Out of balance'} />
      </div>
      <Table className="max-h-[300px] overflow-y-auto">
        <thead className="sticky top-0">
          <tr>
            <th className={th}>GL</th>
            <th className={th}>Account</th>
            <th className={thR}>Debit</th>
            <th className={thR}>Credit</th>
          </tr>
        </thead>
        <tbody>
          {tb.rows.map((r) => (
            <tr key={r.id}>
              <td className={cx(td, 'tabular text-muted')}>{r.gl}</td>
              <td className={td}>{r.name}</td>
              <td className={tdR}>{r.balance > 0 ? inr(r.balance) : ''}</td>
              <td className={tdR}>{r.balance < 0 ? inr(-r.balance) : ''}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="text-xs text-muted">Closing the period (OB52) locks Q{state.closing!.quarter} postings, rolls the P&L counters and opens the quarter debrief. Next posting date: {dateLabel(state.day + 1)}.</p>
    </div>
  );
}

function Box({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-md border border-line bg-subtle px-3 py-2">
      <div className="text-[12px] text-muted">{label}</div>
      <div className={cx('tabular text-base font-semibold', tone === 'bad' ? 'text-bad' : tone === 'good' ? 'text-good' : 'text-ink')}>{value}</div>
      {sub && <div className="text-[12px] text-muted">{sub}</div>}
    </div>
  );
}

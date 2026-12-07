import { useEffect, useState } from 'react';
import { ADVANCE_TAX } from '../../data/calendar';
import { BANK_RATE, DP_DEBTOR_MARGIN, DP_STOCK_MARGIN, FWD_BANK_FEE, FWD_PREMIUM, FX_MARGIN, REGISTRATIONS, SCRIP_SALE_DISCOUNT, TOTAL_DAYS } from '../../data/masterData';
import { creditLimit, dateLabel, dayOfMonth, forwardRate, msmeRate, quarterOf } from '../../engine/calc';
import { HEADS, REGS, settle, sumHeads } from '../../engine/gst';
import { ACCOUNT_IDS, ACCOUNTS } from '../../engine/ledger';
import { aging, buildBalanceSheet, forwardMTM, fxExposure, msmeDisallowance, plQTD, plYTD, type BSLine } from '../../engine/selectors';
import type { CashCategory, FxCurrency, OpenItem } from '../../engine/types';
import { takeTab, useTabRequest } from '../../hooks/guideNav';
import { useSim } from '../../hooks/useSimulation';
import { inr, inrShort, money, num, pct } from '../../lib/format';
import { BarRow, LineChart, SERIES } from '../charts';
import { Icon } from '../icons';
import { ModuleHint } from '../layout/TutorialPanel';
import { Badge, Button, Card, cx, Empty, Field, Input, SectionTitle, Select, Stat, Table, Tabs, TCode, td, tdR, th, thR } from '../ui';
import { FinanceHeadlines, MARGIN_FROM } from './headlines';
import { keysOf, oneOf } from '../../lib/ids';

const TABS = ['pl', 'bs', 'cash', 'aging', 'gst', 'gl'] as const;

type Tab = (typeof TABS)[number];

export function FinanceWorkspace() {
  const { state, dispatch } = useSim();
  const [tab, setTab] = useState<Tab>(() => takeTab('fico', TABS, 'pl'));
  useTabRequest('fico', TABS, setTab);
  useEffect(() => {
    dispatch({ type: 'VISIT', key: `fico:${tab}` });
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const holds = Object.keys(state.vendorHold).length;

  const setT = (t: Tab) => {
    setTab(t);
    dispatch({ type: 'VISIT', key: `fico:${t}` });
  };

  return (
    <div>
      <ModuleHint module="fico" />
      <FinanceHeadlines onTab={setT} />
      <Tabs<Tab>
        value={tab}
        onChange={setT}
        tabs={[
          { id: 'pl', label: 'Profit & loss' },
          { id: 'bs', label: 'Balance sheet' },
          { id: 'cash', label: 'Cash flow' },
          { id: 'aging', label: 'AR / AP aging', badge: holds || undefined, badgeTone: 'bad' },
          { id: 'gst', label: 'GST & export incentives' },
          { id: 'gl', label: 'Journal & trial balance' },
        ]}
      />
      {tab === 'pl' && <PLView />}
      {tab === 'bs' && <BSView />}
      {tab === 'cash' && <CashView />}
      {tab === 'aging' && <AgingView />}
      {tab === 'gst' && <GstView />}
      {tab === 'gl' && <GlView />}
    </div>
  );
}

// ── P&L ──────────────────────────────────────────────────────
function PLView() {
  const { state } = useSim();
  const q = plQTD(state);
  const y = plYTD(state);
  const prev = state.quarters[state.quarters.length - 1];
  const cq = quarterOf(state.day || 1);

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Card guide="fi-pl" title={<span>Statement of profit and loss <TCode>F.01</TCode></span>} subtitle="Ind AS-style layout · all amounts in ₹ · posted live from the general ledger" bodyClass="p-0">
        <Table className="rounded-none border-0">
          <thead>
            <tr>
              <th className={th}>Line item</th>
              <th className={thR}>Q{cq} to date</th>
              <th className={thR}>% of revenue</th>
              {prev && <th className={thR}>Q{prev.quarter} (closed)</th>}
              <th className={thR}>Year to date</th>
            </tr>
          </thead>
          <tbody>
            {q.lines.map((l, i) => {
              const pv = prev?.pl.find((x) => x.key === l.key)?.value;

              return (
                <tr key={l.key} className={cx(l.strong && 'bg-sunken')}>
                  <td className={cx(td, l.strong && 'font-semibold', l.level === 2 && 'pl-7 text-muted', l.level === 1 && 'pl-5')}>{l.label}</td>
                  <td className={cx(tdR, l.strong && 'font-semibold', l.value < 0 && 'text-bad')}>{inr(l.value)}</td>
                  <td className={cx(tdR, 'text-muted')}>{q.netRevenue > 0 ? pct(l.value / q.netRevenue) : '—'}</td>
                  {prev && <td className={cx(tdR, l.strong && 'font-semibold', (pv ?? 0) < 0 && 'text-bad')}>{pv === undefined ? '—' : inr(pv)}</td>}
                  <td className={cx(tdR, l.strong && 'font-semibold', y.lines[i].value < 0 && 'text-bad')}>{inr(y.lines[i].value)}</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Net revenue QTD" value={inrShort(q.netRevenue)} sub={`Exports ${pct(q.revDom + q.revExp ? q.revExp / (q.revDom + q.revExp) : 0, 0)}`} />
          <Stat label="Gross margin" value={pct(q.grossMargin)} sub={`COGS ${inrShort(q.cogs)}`} />
          {q.netRevenue < MARGIN_FROM ? (
            <Stat label="Operating margin" value="Too early" sub={`EBIT ${inrShort(q.ebit)} · shown after ${inrShort(MARGIN_FROM)} of sales`} />
          ) : (
            <Stat label="Operating margin" value={pct(q.opMargin)} tone={q.ebit < 0 ? 'bad' : 'good'} sub={`EBIT ${inrShort(q.ebit)}`} />
          )}
          <Stat label="FX & finance" value={inrShort(q.finance)} tone={q.finance < 0 ? 'bad' : undefined} sub={`of which FX ${inrShort(q.fx)}`} />
        </div>
        <Card title="Controlling notes">
          <ul className="list-disc space-y-2 pl-4 text-[13px] text-muted">
            <li>COGS uses moving-average cost (material + absorbed labour at ₹300/h; overtime ₹480/h).</li>
            <li>Unused regular hours are not inventoried – they appear as <b>idle labour</b>.</li>
            <li>LD penalties are deducted from revenue at delivery (credit note).</li>
            <li>Open EUR/USD receivables & payables, EEFC balances and FX forwards are revalued at each quarter end.</li>
            <li>
              Tax: 25.17 % provided on year-to-date profit plus MSME dues unpaid beyond the agreed date (s.43B(h): {inrShort(msmeDisallowance(state))} now). Advance tax paid so far {inrShort(state.advanceTaxPaid)}; instalments{' '}
              {ADVANCE_TAX.map((a) => `${dateLabel(a.day)} ${Math.round(a.cum * 100)} %`).join(' · ')}.
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

// ── Balance sheet ────────────────────────────────────────────
function BSView() {
  const { state } = useSim();
  const bs = buildBalanceSheet(state);

  const Block = ({ title, lines, total }: { title: string; lines: BSLine[]; total: number }) => (
    <>
      <tr className="bg-sunken">
        <td className={cx(td, 'font-semibold')} colSpan={2}>
          {title}
        </td>
      </tr>
      {lines
        .filter((l) => Math.abs(l.value) >= 1 || !l.label.includes('–'))
        .map((l) => (
          <tr key={l.label}>
            <td className={cx(td, l.indent ? 'pl-8 text-muted' : 'pl-5')}>{l.indent ? `Inventories – ${l.label.toLowerCase()}` : l.label}</td>
            <td className={cx(tdR, l.value < 0 && 'text-bad')}>{inr(l.value)}</td>
          </tr>
        ))}
      <tr>
        <td className={cx(td, 'pl-5 font-semibold')}>Total {title.toLowerCase()}</td>
        <td className={cx(tdR, 'font-semibold')}>{inr(total)}</td>
      </tr>
    </>
  );

  return (
    <div>
      <div className={cx('mb-4 flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm', Math.abs(bs.diff) < 1 ? 'border-good/30 bg-good-soft text-good' : 'border-bad/30 bg-bad-soft text-bad')}>
        <span className="inline-flex items-center gap-1.5 font-semibold"><Icon name={Math.abs(bs.diff) < 1 ? 'check' : 'alert'} size={16} />{Math.abs(bs.diff) < 1 ? 'Balanced' : 'Out of balance'}</span>
        <span className="text-ink">
          Assets {inr(bs.totalAssets)} = Liabilities {inr(bs.totalLiabilities)} + Equity {inr(bs.totalEquity)}
        </span>
        <span className="text-muted">Snapshot as of day {state.day} ({dateLabel(state.day)})</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card bodyClass="p-0">
          <Table className="rounded-none border-0">
            <tbody>
              <Block title="Assets" lines={bs.assets} total={bs.totalAssets} />
            </tbody>
          </Table>
        </Card>
        <Card bodyClass="p-0">
          <Table className="rounded-none border-0">
            <tbody>
              <Block title="Liabilities" lines={bs.liabilities} total={bs.totalLiabilities} />
              <Block title="Equity" lines={bs.equity} total={bs.totalEquity} />
              <tr className="bg-sunken">
                <td className={cx(td, 'font-semibold')}>Total equity & liabilities</td>
                <td className={cx(tdR, 'font-semibold')}>{inr(bs.totalLiabilities + bs.totalEquity)}</td>
              </tr>
            </tbody>
          </Table>
        </Card>
      </div>
    </div>
  );
}

// ── Cash flow ────────────────────────────────────────────────
export const CF_LABEL: Record<CashCategory, string> = {
  customers: 'Receipts from customers',
  suppliers: 'Payments to suppliers (incl. advances)',
  customs: 'Customs duty, IGST & inbound freight',
  payroll: 'Plant payroll (regular + overtime)',
  opex: 'Overheads, warehousing & outbound logistics',
  gst: 'GST paid (net of refunds)',
  tax: 'Income tax paid',
  finance: 'Interest & bank charges (net)',
  fx: 'FX forward settlements',
  incentives: 'Export incentives (drawback, scrip sales)',
};

function CashView() {
  const { state } = useSim();
  const cats = keysOf(CF_LABEL);
  const net = cats.reduce((a, c) => a + state.cashFlow[c], 0);
  const cq = quarterOf(state.day || 1);
  const hist = state.history;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <Card guide="fi-cashflow" title="Cash flow summary (direct method)" subtitle="Every bank posting is tagged with a cash-flow category" bodyClass="p-0">
        <Table className="rounded-none border-0">
          <thead>
            <tr>
              <th className={th}>Category</th>
              <th className={thR}>Q{cq} to date</th>
              {state.quarters.map((q) => (
                <th key={q.quarter} className={thR}>
                  Q{q.quarter}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="bg-sunken">
              <td className={cx(td, 'font-semibold')}>Opening cash</td>
              <td className={tdR}>{inr(state.quarterOpeningCash)}</td>
              {state.quarters.map((q) => (
                <td key={q.quarter} className={tdR}>
                  {inr(q.openingCash)}
                </td>
              ))}
            </tr>
            {cats.map((c) => (
              <tr key={c}>
                <td className={cx(td, 'pl-5')}>{CF_LABEL[c]}</td>
                <td className={cx(tdR, state.cashFlow[c] < 0 && 'text-bad')}>{inr(state.cashFlow[c])}</td>
                {state.quarters.map((q) => (
                  <td key={q.quarter} className={cx(tdR, q.cashFlow[c] < 0 && 'text-bad')}>
                    {inr(q.cashFlow[c])}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <td className={cx(td, 'font-semibold')}>Net change in cash</td>
              <td className={cx(tdR, 'font-semibold', net < 0 && 'text-bad')}>{inr(net)}</td>
              {state.quarters.map((q) => (
                <td key={q.quarter} className={cx(tdR, 'font-semibold')}>
                  {inr(q.closingCash - q.openingCash)}
                </td>
              ))}
            </tr>
            <tr className="bg-sunken">
              <td className={cx(td, 'font-semibold')}>Closing cash</td>
              <td className={cx(tdR, 'font-semibold', state.balances.CASH < 0 && 'text-bad')}>{inr(state.balances.CASH)}</td>
              {state.quarters.map((q) => (
                <td key={q.quarter} className={cx(tdR, 'font-semibold', q.closingCash < 0 && 'text-bad')}>
                  {inr(q.closingCash)}
                </td>
              ))}
            </tr>
          </tbody>
        </Table>
      </Card>
      <Card title="Cash balance – full year">
        <LineChart
          series={[
            { name: 'Cash', color: SERIES[0], values: hist.map((h) => h.cash) },
            { name: 'Usable credit limit (−DP)', color: '#c8362b', dashed: true, values: hist.map((h) => -(h.limit ?? state.market.odLimit)) },
          ]}
          x={hist.map((h) => h.day)}
          format={inrShort}
          height={260}
        />
      </Card>
      <CreditLineCard />
      <PaymentRunCard />
    </div>
  );
}

function PaymentRunCard() {
  const { state, dispatch } = useSim();
  const st = state.stats;
  const discountable = state.apItems.filter((i) => i.status === 'open' && i.discountPct && (i.discountUntil ?? -1) >= state.day);
  const blocked = state.apItems.filter((i) => i.status === 'open' && i.blocked);
  const potential = discountable.reduce((a, i) => a + (i.fcOpen / 1.18) * (i.discountPct ?? 0), 0);

  return (
    <Card guide="fi-f110" title={<span>Automatic payment run <TCode>F110</TCode></span>} subtitle="Runs every bank day. Invoices with a payment block (MIRO) are never paid." className="xl:col-span-2">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <fieldset className="space-y-2">
          <legend className="sr-only">Payment strategy</legend>
          {(
            [
              ['DUE', 'Pay on the net due date', 'Keeps cash in the bank longest (higher DPO). Cash discounts are lost.'],
              ['DISCOUNT', 'Take cash discounts', 'Pays Deccan (1.5 %/10 days) and Kovai (2 %/10 days) on the last discount day – about a 28–37 % annual return, if the cash credit has headroom.'],
            ] as const
          ).map(([id, label, note]) => (
            <label key={id} className={cx('flex cursor-pointer gap-3 rounded-md border px-3 py-2.5', state.settings.paymentStrategy === id ? 'border-brand bg-brand-soft/60' : 'border-line hover:border-brand/40')}>
              <input type="radio" name="f110" className="mt-1 h-4 w-4 accent-[var(--color-brand)]" checked={state.settings.paymentStrategy === id} disabled={state.finished} onChange={() => dispatch({ type: 'SET_PAYMENT_STRATEGY', strategy: id })} />
              <span>
                <span className="block text-sm font-semibold">{label}</span>
                <span className="block text-xs text-muted">{note}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Discounts earned (QTD)" value={inrShort(st.discountsTaken)} tone={st.discountsTaken > 0 ? 'good' : undefined} />
          <Stat label="Discounts missed (QTD)" value={inrShort(st.discountsMissed)} tone={st.discountsMissed > 0 ? 'warn' : undefined} />
          <Stat label="Discount still available" value={inrShort(potential)} sub={`${discountable.length} invoice${discountable.length === 1 ? '' : 's'}`} />
          <Stat label="Payment-blocked invoices" value={num(blocked.length)} sub={inrShort(blocked.reduce((a, i) => a + i.bookedINR, 0))} tone={blocked.length ? 'bad' : undefined} />
        </div>
      </div>
    </Card>
  );
}

// ── Aging ────────────────────────────────────────────────────
function AgingTable({ items, kind }: { items: OpenItem[]; kind: 'AR' | 'AP' }) {
  const { state } = useSim();
  const a = aging(state, items);
  const max = Math.max(...a.buckets.map((b) => b.amount), 1);

  return (
    <Card
      guide={kind === 'AP' ? 'fi-ap' : 'fi-ar'}
      title={kind === 'AR' ? 'Accounts receivable (customers)' : 'Accounts payable (vendors)'}
      subtitle={`${a.rows.length} open items · ${inrShort(a.total)} at today's rates`}
      actions={kind === 'AP' && Object.keys(state.vendorHold).length ? <Badge tone="bad">Credit hold active</Badge> : undefined}
    >
      <div className="mb-3">
        {a.buckets.map((b, i) => (
          <BarRow key={b.label} label={`${b.label} (${b.count})`} value={b.amount} max={max} display={inrShort(b.amount)} color={i === 0 ? SERIES[0] : i === 1 ? '#c2610c' : '#c8362b'} />
        ))}
      </div>
      {a.rows.length === 0 ? (
        <Empty>No open items.</Empty>
      ) : (
        <Table className="max-h-[380px] overflow-y-auto">
          <thead className="sticky top-0">
            <tr>
              <th className={th}>{kind === 'AR' ? 'Customer' : 'Vendor'}</th>
              <th className={th}>Ref.</th>
              <th className={thR}>Amount</th>
              <th className={thR}>₹ today</th>
              <th className={thR}>Due</th>
              <th className={thR}>Status</th>
            </tr>
          </thead>
          <tbody>
            {a.rows.slice(0, 60).map((r) => (
              <tr key={r.id}>
                <td className={td}>
                  <div className="font-medium">{r.partner}</div>
                  <div className="flex flex-wrap gap-1">
                    {r.msme && <Badge tone="info">MSME</Badge>}
                    {r.blocked && <Badge tone="bad">{r.disputed ? 'Disputed' : 'Payment block'}</Badge>}
                    {kind === 'AR' && r.disputed && <Badge tone="warn">Deduction – see Messages</Badge>}
                    {r.discountPct && (r.discountUntil ?? -1) >= state.day ? <Badge tone="good">{(r.discountPct * 100).toFixed(1)} % until {dateLabel(r.discountUntil!)}</Badge> : null}
                  </div>
                </td>
                <td className={cx(td, 'tabular text-muted')}>{r.ref}</td>
                <td className={tdR}>{money(r.fcOpen, r.currency)}</td>
                <td className={tdR}>{inr(r.inr)}</td>
                <td className={tdR}>{dateLabel(r.dueDay)}</td>
                <td className={tdR}>{r.overdue > 0 ? <Badge tone={r.overdue > 30 ? 'bad' : 'warn'}>{r.overdue} d overdue</Badge> : <Badge tone="neutral">in {-r.overdue} d</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

function AgingView() {
  const { state } = useSim();

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <AgingTable items={state.arItems} kind="AR" />
      <AgingTable items={state.apItems} kind="AP" />
      <p className="text-xs text-muted xl:col-span-2">
        Customers often pay after the due date, and only in their own payment runs: Bharat on the 10th and 25th of the month, Südwerk on Fridays, Al Noor whenever its cash allows. After late deliveries they pay later still. LC and advance terms pay exactly on time and cannot be short-paid. Banks are closed on Sundays, 2nd/4th Saturdays and national holidays – payments move to the next bank day. MSME suppliers must be paid by the agreed date (max 45 days): after that the MSMED Act charges compound interest at 3× the RBI Bank Rate – now {(msmeRate(state) * 100).toFixed(2)} % (Bank Rate {(state.market.bankRate * 100).toFixed(2)} %) – and s.43B(h) disallows the expense for tax until paid.
      </p>
    </div>
  );
}

// ── FX desk ──────────────────────────────────────────────────
export function FxView() {
  const { state, dispatch } = useSim();
  const [cur, setCur] = useState<FxCurrency>('EUR');
  const [dir, setDir] = useState<'sell' | 'buy'>('sell');
  const [tenor, setTenor] = useState(60);
  const ex = { EUR: fxExposure(state, 'EUR'), USD: fxExposure(state, 'USD') };
  const suggested = Math.max(0, Math.round(((dir === 'sell' ? ex[cur].ar + ex[cur].backlog - ex[cur].sold : ex[cur].ap + ex[cur].po - ex[cur].bought) * 0.6) / 1000) * 1000);
  const [amount, setAmount] = useState('');
  const amt = amount === '' ? suggested : Number(amount);
  const rate = forwardRate(state, cur, Math.min(TOTAL_DAYS, state.day + tenor) - state.day);
  const hist = state.history.slice(-90);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {((['EUR', 'USD'] satisfies FxCurrency[])).map((c, i) => (
          <Card key={c} title={`${c}/INR spot ${state.fx[c].toFixed(4)}`} subtitle={`Forward premium ≈ ${(FWD_PREMIUM[c] * 100).toFixed(1)} % p.a. (interest-rate differential)`}>
            <LineChart series={[{ name: `${c}/INR`, color: SERIES[i], values: hist.map((h) => (c === 'EUR' ? h.eur : h.usd)) }]} x={hist.map((h) => h.day)} format={(n) => n.toFixed(2)} height={170} />
            <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
              {[30, 60, 90].map((t) => (
                <div key={t} className="rounded-md bg-canvas px-2 py-1.5">
                  <div className="text-muted">{t}-day forward</div>
                  <div className="tabular text-sm font-semibold">{forwardRate(state, c, t).toFixed(4)}</div>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card guide="fi-exposure" title="Open currency exposure" subtitle="Foreign-currency amounts · positive net = long (you will receive FC)" bodyClass="p-0">
          <Table className="rounded-none border-0">
            <thead>
              <tr>
                <th className={th}>Position</th>
                <th className={thR}>EUR</th>
                <th className={thR}>USD</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['Open receivables (invoiced exports)', 'ar', 1],
                  ['Order backlog (not yet shipped)', 'backlog', 1],
                  ['EEFC account balance', 'eefc', 1],
                  ['Open payables (imports received)', 'ap', -1],
                  ['Import POs in transit (balance due)', 'po', -1],
                  ['Forwards sold (hedge receivables)', 'sold', -1],
                  ['Forwards bought (hedge payables)', 'bought', 1],
                ] as const
              ).map(([label, k, sign]) => (
                <tr key={k}>
                  <td className={cx(td, 'pl-5')}>{label}</td>
                  <td className={tdR}>{num(sign * ex.EUR[k])}</td>
                  <td className={tdR}>{num(sign * ex.USD[k])}</td>
                </tr>
              ))}
              <tr className="bg-sunken">
                <td className={cx(td, 'font-semibold')}>Net unhedged exposure</td>
                <td className={cx(tdR, 'font-semibold')}>
                  {num(ex.EUR.net)} <span className="text-muted">≈ {inrShort(ex.EUR.netINR)}</span>
                </td>
                <td className={cx(tdR, 'font-semibold')}>
                  {num(ex.USD.net)} <span className="text-muted">≈ {inrShort(ex.USD.netINR)}</span>
                </td>
              </tr>
              <tr>
                <td className={cx(td, 'pl-5 text-muted')}>Hedge ratio on receivables + backlog</td>
                <td className={tdR}>{pct(ex.EUR.hedgeRatio, 0)}</td>
                <td className={tdR}>{pct(ex.USD.hedgeRatio, 0)}</td>
              </tr>
              <tr>
                <td className={cx(td, 'pl-5 text-muted')}>P&L impact of a 1 % rupee move</td>
                <td className={tdR}>{inrShort(ex.EUR.netINR / 100)}</td>
                <td className={tdR}>{inrShort(ex.USD.netINR / 100)}</td>
              </tr>
            </tbody>
          </Table>
        </Card>
        <Card guide="fi-forward" title={<span>Book an FX forward <TCode>FTR_CREATE</TCode></span>} subtitle={`Bank fee ${inr(FWD_BANK_FEE)} per contract · must be backed by a real exposure (FEMA) · settled against spot at maturity`}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Currency">
              <Select value={cur} onChange={(e) => { setCur(oneOf(['EUR', 'USD'], e.target.value, cur)); setAmount(''); }}>
                <option value="EUR">EUR (Germany exports, Rotterdam imports)</option>
                <option value="USD">USD (Gulf exports, China imports)</option>
              </Select>
            </Field>
            <Field label="Direction">
              <Select value={dir} onChange={(e) => { setDir(oneOf(['sell', 'buy'], e.target.value, dir)); setAmount(''); }}>
                <option value="sell">Sell FC forward – hedge receivables</option>
                <option value="buy">Buy FC forward – hedge payables</option>
              </Select>
            </Field>
            <Field label={`Amount (${cur})`} hint={`Suggestion: 60 % of open ${dir === 'sell' ? 'receivables + backlog' : 'payables + POs'} = ${num(suggested)}`}>
              <Input type="number" min={1000} step={1000} value={amount === '' ? suggested : amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label="Tenor">
              <Select value={tenor} onChange={(e) => setTenor(Number(e.target.value))}>
                <option value={30}>30 days</option>
                <option value={60}>60 days</option>
                <option value={90}>90 days</option>
              </Select>
            </Field>
          </div>
          <div className="mt-3 rounded-md bg-canvas px-3 py-2 text-[13px]">
            Forward rate <b className="tabular">{rate.toFixed(4)}</b> vs spot {state.fx[cur].toFixed(4)} · locks in <b>{inrShort(amt * rate)}</b> · matures {dateLabel(Math.min(TOTAL_DAYS, state.day + tenor))}
          </div>
          <Button variant="primary" className="mt-3 w-full" disabled={!amt || amt < 1000 || state.day >= TOTAL_DAYS} onClick={() => dispatch({ type: 'BOOK_FORWARD', currency: cur, direction: dir, amountFC: amt, tenor })}>
            Book forward contract
          </Button>
        </Card>
      </div>
      <EefcCard />
      <Card title="Forward contracts" bodyClass="p-0">
        {state.forwards.length === 0 ? (
          <div className="p-4">
            <Empty>No forwards booked yet. Unhedged EUR/USD items move with the market every day.</Empty>
          </div>
        ) : (
          <Table className="rounded-none border-0">
            <thead>
              <tr>
                <th className={th}>Contract</th>
                <th className={th}>Type</th>
                <th className={thR}>Amount</th>
                <th className={thR}>Rate</th>
                <th className={thR}>Booked</th>
                <th className={thR}>Maturity</th>
                <th className={thR}>MTM / result</th>
                <th className={thR}>Status</th>
              </tr>
            </thead>
            <tbody>
              {[...state.forwards].reverse().map((f) => {
                const v = f.status === 'open' ? forwardMTM(state, f) : (f.result ?? 0);

                return (
                  <tr key={f.id}>
                    <td className={cx(td, 'tabular font-medium')}>{f.id}</td>
                    <td className={td}>{f.direction === 'sell' ? 'Sell' : 'Buy'} {f.currency}</td>
                    <td className={tdR}>{num(f.amountFC)}</td>
                    <td className={tdR}>{f.rate.toFixed(4)}</td>
                    <td className={tdR}>{dateLabel(f.day)}</td>
                    <td className={tdR}>{dateLabel(f.maturity)}</td>
                    <td className={cx(tdR, v < 0 ? 'text-bad' : 'text-good')}>{inr(v)}</td>
                    <td className={tdR}>{f.status === 'open' ? <Badge tone="info">Open</Badge> : <Badge tone="neutral">Settled @ {f.settleSpot?.toFixed(2)}</Badge>}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

// ── GST & export incentives ──────────────────────────────────
function GstView() {
  const { state, dispatch } = useSim();
  const st = state.stats;
  const q = quarterOf(state.day || 1);
  const claimed = state.gst.refundClaimedQuarter === q;
  const dm = dayOfMonth(Math.max(1, state.day));
  const p = state.gst.pending;

  const refundable = REGS.map((reg) => {
    const t = st.turnoverByReg[reg];
    const tot = t.export + t.domestic;

    return tot > 0 ? sumHeads(state.gst.reg[reg].itc) * (t.export / tot) : 0;
  });

  const inc = state.incentives;
  const pendDbk = inc.drawbackPending.reduce((a, x) => a + x.amount, 0);
  const pendRod = inc.rodtepPending.reduce((a, x) => a + x.amount, 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {REGS.map((reg) => {
          const L = state.gst.reg[reg];
          const sim = settle(L.out, L.itc);

          return (
            <Card key={reg} title={`GSTIN ${REGISTRATIONS[reg].gstin}`} subtitle={`${REGISTRATIONS[reg].name} – electronic liability & credit ledgers`} bodyClass="p-0">
              <Table className="rounded-none border-0">
                <thead>
                  <tr>
                    <th className={th}>Head</th>
                    <th className={thR}>Output tax</th>
                    <th className={thR}>Input credit</th>
                    <th className={thR}>Cash if filed today</th>
                  </tr>
                </thead>
                <tbody>
                  {HEADS.map((h) => (
                    <tr key={h}>
                      <td className={td}>{h}</td>
                      <td className={tdR}>{inr(L.out[h])}</td>
                      <td className={tdR}>{inr(L.itc[h])}</td>
                      <td className={cx(tdR, sim.cash[h] > 0 && 'font-semibold text-warn')}>{inr(sim.cash[h])}</td>
                    </tr>
                  ))}
                  <tr className="bg-sunken">
                    <td className={cx(td, 'font-semibold')}>Total</td>
                    <td className={cx(tdR, 'font-semibold')}>{inr(sumHeads(L.out))}</td>
                    <td className={cx(tdR, 'font-semibold')}>{inr(sumHeads(L.itc))}</td>
                    <td className={cx(tdR, 'font-semibold')}>{inr(sumHeads(sim.cash))}</td>
                  </tr>
                </tbody>
              </Table>
              <p className="px-4 py-2 text-xs text-muted">
                Credit left after set-off: {inr(sumHeads(sim.creditLeft))}.{' '}
                {sumHeads(sim.cash) > 0
                  ? 'This GSTIN pays GST in cash – surplus credit sitting in the other state cannot help.'
                  : sumHeads(sim.creditLeft) > 0
                    ? 'Surplus credit is stuck here: it cannot pay tax owed by the other state. Export turnover from this GSTIN makes it refundable.'
                    : 'Liability and credit are balanced.'}
              </p>
            </Card>
          );
        })}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card guide="fi-gst" title="Monthly return (GSTR-3B)" subtitle="Filed automatically on the 20th for the previous month, per GSTIN">
          {p ? (
            <div className="space-y-2 text-[13px]">
              <div className="flex justify-between"><span className="text-muted">Return period</span><b>{p.label}</b></div>
              {REGS.map((reg) => {
                const r = settle(p.reg[reg].out, p.reg[reg].itc);

                return (
                  <div key={reg} className="flex justify-between"><span className="text-muted">{reg === 'KL' ? 'Kerala' : 'Maharashtra'}: cash due</span><span className="tabular">{inr(sumHeads(r.cash))}</span></div>
                );
              })}
              <div className="text-xs text-muted">Due on the 20th ({20 - dm > 0 ? `in ${20 - dm} days` : 'today'})</div>
            </div>
          ) : (
            <p className="text-[13px] text-muted">This month's return is prepared on the last day of the month.</p>
          )}
          <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-muted">
            <li>Set-off order: IGST credit first (IGST → CGST → SGST); CGST credit never pays SGST and vice versa.</li>
            <li>Credit cannot move between states – Kerala's surplus cannot pay Maharashtra's tax.</li>
            <li>Kochi ⇄ Pune stock transfers are taxable supplies with IGST (credit in the receiving state).</li>
          </ul>
          <p className="mt-2 text-xs text-muted">GST paid in cash this quarter: {inr(st.gstPaid)} · ITC lost to a suspended supplier GSTIN: {inr(st.itcBlocked)}</p>
        </Card>
        <Card title="Export refund of unutilised ITC (RFD-01)" subtitle="One claim per quarter, per GSTIN · credited ~45 days after filing">
          <div className="space-y-2 text-[13px]">
            {REGS.map((reg, i) => (
              <div key={reg} className="flex justify-between"><span className="text-muted">{reg === 'KL' ? 'Kerala' : 'Maharashtra'} refundable now</span><b className="tabular">{inr(refundable[i])}</b></div>
            ))}
            {state.gst.refunds.map((r) => (
              <div key={`${r.reg}-${r.day}`} className="flex justify-between text-good"><span>Refund pending ({r.reg})</span><span className="tabular">{inr(r.amount)} · {dateLabel(r.day)}</span></div>
            ))}
          </div>
          <Button variant="primary" className="mt-3 w-full" disabled={claimed || refundable.every((x) => x < 10_000)} onClick={() => dispatch({ type: 'CLAIM_GST_REFUND' })}>
            {claimed ? `Already claimed in Q${q}` : `File refund claims for ${inrShort(refundable.filter((x) => x >= 10_000).reduce((a, b) => a + b, 0))}`}
          </Button>
          <p className="mt-2 text-xs text-muted">Refundable = credit × export share of that GSTIN's turnover this quarter (Rule 89(4), simplified).</p>
        </Card>
        <Card title="Export incentives" subtitle="Earned on every export shipment (FOB value)">
          <div className="space-y-2 text-[13px]">
            <div className="flex justify-between"><span className="text-muted">Earned this quarter</span><b className="tabular">{inr(st.incentivesEarned)}</b></div>
            <div className="flex justify-between"><span className="text-muted">Duty drawback – reaching bank</span><span className="tabular">{inr(pendDbk)}</span></div>
            <div className="flex justify-between"><span className="text-muted">RoDTEP – claims in process</span><span className="tabular">{inr(pendRod)}</span></div>
            <div className="flex justify-between border-t border-line pt-1.5"><span className="font-semibold">RoDTEP e-scrips available</span><b className="tabular">{inr(inc.scrips)}</b></div>
          </div>
          <p className="mt-2 text-xs text-muted">Scrips automatically pay Basic Customs Duty on your next imports ({inr(st.scripsUsed)} used this quarter), or you can sell them to another importer at about {Math.round((1 - SCRIP_SALE_DISCOUNT) * 100)} % of face value.</p>
          <Button className="mt-3 w-full" disabled={inc.scrips < 1_000} onClick={() => dispatch({ type: 'SELL_SCRIPS' })}>
            Sell e-scrips for {inrShort(inc.scrips * (1 - SCRIP_SALE_DISCOUNT))}
          </Button>
          <p className="mt-2 text-[12px] text-muted">Rates used: Apex Valve RoDTEP 0.9 % + drawback 1.2 %; Grid Controller 0.7 % + 1.0 % (illustrative – real rates are notified by DGFT and CBIC).</p>
        </Card>
      </div>
    </div>
  );
}

// ── Credit line (cash credit with drawing power) ─────────────
function CreditLineCard() {
  const { state } = useSim();
  const b = state.balances;
  const inv = b.RM + b.WIP + b.FG;
  const paid = Math.max(0, inv + b.AP + b.GRIR);
  const debtors = state.arItems.filter((i) => i.status === 'open' && state.day - i.day <= 90).reduce((a, i) => a + i.bookedINR, 0);
  const limit = creditLimit(state);
  const used = Math.max(0, -b.CASH);

  return (
    <Card guide="fi-credit" title="Cash-credit facility" subtitle={`Repo-linked: repo ${(state.market.repoRate * 100).toFixed(2)} % + 5 % spread = ${(state.market.odRate * 100).toFixed(2)} % p.a. · +2 % penal on excess drawings`} className="xl:col-span-2">
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Sanctioned limit" value={inrShort(state.market.odLimit)} />
        <Stat label="Drawing power (last stock statement)" value={inrShort(state.market.drawingPower)} />
        <Stat label="Usable limit" value={inrShort(limit)} sub="lower of the two" />
        <Stat label="Drawn today" value={inrShort(used)} tone={used > limit ? 'bad' : used > 0.7 * limit ? 'warn' : undefined} sub={`headroom ${inrShort(Math.max(0, limit - used))}`} />
      </div>
      <p className="mt-3 text-xs text-muted">
        Drawing power is reset at each month end from the stock & book-debt statement: {Math.round((1 - DP_STOCK_MARGIN) * 100)} % of paid stock (inventory {inrShort(inv)} − trade creditors {inrShort(-b.AP)} − goods received not yet invoiced {inrShort(Math.max(0, -b.GRIR))} = {inrShort(paid)}) + {Math.round((1 - DP_DEBTOR_MARGIN) * 100)} % of receivables up to 90 days old ({inrShort(debtors)}). Buying stock on credit or letting receivables age does not raise your borrowing power. Positive balances earn 3.5 % in a sweep FD. Bank Rate at start {(BANK_RATE * 100).toFixed(2)} %.
      </p>
    </Card>
  );
}

// ── EEFC accounts ────────────────────────────────────────────
function EefcCard() {
  const { state, dispatch } = useSim();

  return (
    <Card title="EEFC accounts (Exchange Earners' Foreign Currency)" subtitle={`Keep export receipts in USD / EUR to pay imports without converting twice · bank card-rate margin ≈ ${(FX_MARGIN * 100).toFixed(2)} % per conversion`}>
      <div className="grid gap-4 md:grid-cols-2">
        {((['USD', 'EUR'] satisfies FxCurrency[])).map((c) => {
          const e = state.eefc[c];

          return (
            <div key={c} className="rounded-md border border-line p-3">
              <div className="flex items-baseline justify-between">
                <div className="text-sm font-semibold">{c} EEFC</div>
                <div className="tabular text-lg font-semibold">{money(e.fc, c)}</div>
              </div>
              <div className="text-xs text-muted">Carrying value {inr(e.bookedINR)} · at today's spot {inr(e.fc * state.fx[c])}</div>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <Field label="Keep in EEFC">
                  <Select className="h-9" value={state.settings.eefcRetention[c]} onChange={(ev) => dispatch({ type: 'SET_EEFC', currency: c, share: Number(ev.target.value) })}>
                    <option value={0}>0 % – convert all receipts</option>
                    <option value={0.25}>25 % of receipts</option>
                    <option value={0.5}>50 % of receipts</option>
                    <option value={1}>100 % of receipts</option>
                  </Select>
                </Field>
                <Button size="sm" disabled={e.fc <= 0} onClick={() => dispatch({ type: 'CONVERT_EEFC', currency: c, amountFC: e.fc })}>
                  Convert all to ₹
                </Button>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted">
        Trade-off: EEFC money is a natural hedge for {state.eefc.USD.fc > 0 || state.eefc.EUR.fc > 0 ? 'your' : 'future'} Shenzhen/Ningbo (USD) and Rotterdam (EUR) bills and saves the margin, but it stays exposed to the exchange rate and does not reduce your rupee overdraft. Conversion margin paid this quarter: {inr(state.stats.fxMargin)}.
      </p>
    </Card>
  );
}

// ── Journal & TB ─────────────────────────────────────────────
function GlView() {
  const { state } = useSim();
  const [open, setOpen] = useState<number | null>(null);
  const b = state.balances;
  const dr = ACCOUNT_IDS.reduce((a, k) => a + Math.max(0, b[k]), 0);
  const cr = ACCOUNT_IDS.reduce((a, k) => a + Math.max(0, -b[k]), 0);
  const entries = [...state.journal].reverse().slice(0, 80);

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <Card title={<span>Trial balance <TCode>F.08</TCode></span>} subtitle={`Σ debits ${inr(dr)} = Σ credits ${inr(cr)}`} bodyClass="p-0">
        <Table className="max-h-[640px] overflow-y-auto rounded-none border-0">
          <thead className="sticky top-0">
            <tr>
              <th className={th}>GL</th>
              <th className={th}>Account</th>
              <th className={thR}>Debit</th>
              <th className={thR}>Credit</th>
            </tr>
          </thead>
          <tbody>
            {ACCOUNT_IDS.filter((k) => Math.abs(b[k]) >= 0.5).map((k) => (
              <tr key={k}>
                <td className={cx(td, 'tabular text-muted')}>{ACCOUNTS[k].gl}</td>
                <td className={td}>{ACCOUNTS[k].name}</td>
                <td className={tdR}>{b[k] > 0 ? inr(b[k]) : ''}</td>
                <td className={tdR}>{b[k] < 0 ? inr(-b[k]) : ''}</td>
              </tr>
            ))}
            <tr className="bg-sunken">
              <td className={td} />
              <td className={cx(td, 'font-semibold')}>Total</td>
              <td className={cx(tdR, 'font-semibold')}>{inr(dr)}</td>
              <td className={cx(tdR, 'font-semibold')}>{inr(cr)}</td>
            </tr>
          </tbody>
        </Table>
      </Card>
      <Card title={<span>Journal entries <TCode>FB03</TCode></span>} subtitle={`Latest ${entries.length} of ${state.nextJe - 1} postings · click an entry for its lines`}>
        <SectionTitle>Most recent first</SectionTitle>
        <ul className="max-h-[600px] divide-y divide-line overflow-y-auto rounded-md border border-line">
          {entries.map((j) => (
            <li key={j.id}>
              <button onClick={() => setOpen(open === j.id ? null : j.id)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-[13px] hover:bg-canvas">
                <span className="min-w-0">
                  <span className="tabular mr-2 text-muted">#{j.id} · D{j.day}</span>
                  {j.memo}
                </span>
                <span className="tabular shrink-0 text-muted">{inrShort(j.lines.reduce((a, l) => a + Math.max(0, l.amt), 0))}</span>
              </button>
              {open === j.id && (
                <table className="mb-2 ml-3 mr-3 w-[calc(100%-1.5rem)] text-xs">
                  <tbody>
                    {j.lines.map((l, i) => (
                      <tr key={i}>
                        <td className={cx('py-0.5', l.amt < 0 && 'pl-6')}>{ACCOUNTS[l.acc].name}</td>
                        <td className="tabular py-0.5 text-right">{l.amt > 0 ? `Dr ${inr(l.amt)}` : ''}</td>
                        <td className="tabular py-0.5 text-right">{l.amt < 0 ? `Cr ${inr(-l.amt)}` : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

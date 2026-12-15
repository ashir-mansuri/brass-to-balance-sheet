// Start screen shown before a new game (and from the profile menu any time): what the game is, what the board
// judges, how progress is saved – and one card to start a new year or continue the saved one.
import { useMemo, useState, type ReactNode } from 'react';
import { HUB_IDS, HUBS, PRODUCT_IDS, PRODUCTS, REGION_IDS, REGIONS } from '../data/masterData';
import { QUICK_START_PDF, SOP_PDF } from '../data/apps';
import { BOARD_TARGETS, MD, TEAM } from '../data/story';
import { dateLabel, dayInQuarter, quarterLength, quarterOf } from '../engine/calc';
import { gradeOf, liveScore } from '../engine/debrief';
import { createInitialState } from '../engine/initialState';
import { PASS_MARK, TRAINING_MINUTES } from '../data/training';
import { APP_VERSION, overallScore } from '../engine/report';
import type { MarketMode, ModuleId } from '../engine/types';
import { setPrefs, usePrefs, type Appearance } from '../hooks/usePrefs';
import { useSim } from '../hooks/useSimulation';
import { inrShort, num } from '../lib/format';
import { Chip } from './bento';
import { Icon } from './icons';
import { BrandMark } from './layout/ShellBar';
import { ReportButtons } from './modules/DecisionLog';
import { cx, Input, Toggle } from './ui';

const card = 'rounded-card bg-surface p-5 shadow-card';

function CardTitle({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="mb-4">
      <h2 className="text-[16px] font-semibold text-ink">{children}</h2>
      {note && <p className="mt-1 text-[13px] leading-snug text-muted">{note}</p>}
    </div>
  );
}

const QUARTER_YEAR = ['', '2027', '2027', '2027', '2028'];

const PRACTISE: { module: ModuleId; icon: string; title: string; text: string }[] = [
  { module: 'mm', icon: 'cart', title: 'Purchasing', text: 'Compare suppliers on landed cost, order before you run out, match every invoice to its order and receipt.' },
  { module: 'pp', icon: 'factory', title: 'Production planning', text: 'Turn demand into production orders with MRP, balance two plants, decide on overtime and stock transfers.' },
  { module: 'sd', icon: 'globe', title: 'Sales & credit', text: 'Set prices against demand, choose payment terms, manage credit limits and deliver on time.' },
  { module: 'fico', icon: 'coins', title: 'Finance & closing', text: 'Watch cash against the bank limit, file GST, pay suppliers on time and close each quarter.' },
  { module: 'fx', icon: 'chart', title: 'Treasury & FX', text: 'Measure euro and dollar exposure and decide when to lock rates with forward contracts.' },
  { module: 'log', icon: 'receipt', title: 'Reading the accounts', text: 'See every decision as a journal entry and explain the P&L, balance sheet and cash flow it produces.' },
];

const APPEARANCES: { id: Appearance; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'auto', label: 'Auto' },
];

export function Home({ onContinue, onStarted }: { onContinue: (module?: ModuleId) => void; onStarted: (newYear: boolean) => void }) {
  const { state, dispatch } = useSim();
  const prefs = usePrefs();
  const opening = useMemo(() => createInitialState(2027, 'SIM'), []);
  const inProgress = state.day > 0 && !state.finished;
  const saved = state.day > 0; // a year in progress or a completed one
  const final = overallScore(state);
  const q = quarterOf(state.day || 1);
  const sc = liveScore(state);

  const [name, setName] = useState(state.student.name);
  const [roll, setRoll] = useState(state.student.roll);
  const [mode, setMode] = useState<MarketMode>(state.marketMode ?? 'SIM');
  const [seed, setSeed] = useState(String(state.seed));
  const [guided, setGuided] = useState(state.tutorial.enabled);
  const [confirm, setConfirm] = useState(false);
  const seedNum = parseInt(seed, 10) || 2027;

  const start = () => {
    if ((state.day > 0 || state.decisions.length > 0) && !confirm) {
      setConfirm(true);

      return;
    }

    const fresh = state.day === 0 && state.decisions.length === 0;
    const reset = !fresh || seedNum !== state.seed || mode !== (state.marketMode ?? 'SIM');

    if (reset) dispatch({ type: 'RESET', seed: seedNum, marketMode: mode });
    dispatch({ type: 'SET_STUDENT', student: { ...state.student, name: name.trim(), roll: roll.trim() } });
    dispatch({ type: 'TUTORIAL', enabled: guided });
    // a new game opens the pre-game training, then the managing director's briefing
    onStarted(reset || !state.briefed);
  };

  const quarters = [1, 2, 3, 4].map((n) => {
    const first = 1 + [1, 2, 3].filter((k) => k < n).reduce((a, k) => a + quarterLength(k), 0);
    const len = quarterLength(n);

    return { n, first, last: first + len - 1, len };
  });

  const yearDays = quarters.reduce((a, x) => a + x.len, 0); // 366: FY 2027-28 includes 29 Feb 2028

  return (
    <div className="mx-auto min-h-[calc(100dvh/var(--zoom,1))] max-w-[1320px] px-4 pb-10 pt-5 sm:px-8">
      {/* header */}
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BrandMark size={42} />
          <div className="leading-tight">
            <div className="text-[19px] font-semibold text-ink">Brass to Balance Sheet</div>
            <div className="text-[13px] text-muted">An ERP simulation · Malabar Precision & Exports</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="grid grid-cols-3 rounded-lg bg-surface ring-1 ring-inset ring-line-strong" role="radiogroup" aria-label="Appearance">
            {APPEARANCES.map((a) => (
              <button
                key={a.id}
                role="radio"
                aria-checked={prefs.appearance === a.id}
                onClick={() => setPrefs({ appearance: a.id })}
                className={cx('h-8 px-3 text-[13px] transition-colors first:rounded-l-lg last:rounded-r-lg', prefs.appearance === a.id ? 'bg-brand-soft font-semibold text-brand-ink ring-1 ring-inset ring-brand' : 'text-ink-2 hover:bg-subtle')}
              >
                {a.label}
              </button>
            ))}
          </div>
          <div className="hidden rounded-lg bg-surface px-3 py-1.5 ring-1 ring-inset ring-line sm:block" title="Everything 25 % larger for a classroom projector">
            <Toggle checked={prefs.presenter} onChange={(v) => setPrefs({ presenter: v })} label={<span className="text-[13px] font-medium">Presenter mode</span>} />
          </div>
        </div>
      </header>

      <main className="grid grid-cols-12 gap-4">
        {/* hero */}
        <section className="relative col-span-12 overflow-hidden rounded-card bg-surface p-6 text-ink shadow-card sm:p-8 lg:col-span-7">
          <span className="inline-flex items-center gap-1.5 rounded-[0.25rem] bg-brand-soft px-2 py-0.5 text-[13px] font-semibold text-brand-ink">
            <Icon name="flag" size={13} /> Financial year 2027-28 · 1 April 2027 – 31 March 2028
          </span>
          <h1 className="mt-4 max-w-[34rem] text-[28px] font-semibold leading-[1.15] sm:text-[34px]">Run a precision-engineering exporter for one year</h1>
          <p className="mt-3 max-w-[36rem] text-[15px] leading-relaxed text-ink-2">
            You join Malabar Precision & Exports as its new Planning & Finance Lead. Each day you decide what to buy, what to build, what to charge and how to protect the cash – and every decision posts straight into the accounts.
          </p>
          <div className="mt-6 grid max-w-[36rem] grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['2', 'plants'],
              ['3', 'markets'],
              [String(yearDays), 'days, one at a time'],
              ['4', 'board reviews'],
            ].map(([n, l]) => (
              <div key={l} className="rounded-lg bg-subtle px-3 py-2.5 ring-1 ring-inset ring-line">
                <div className="tabular text-[26px] font-light leading-none">{n}</div>
                <div className="mt-1 text-[12px] leading-tight text-muted">{l}</div>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
          <a href={QUICK_START_PDF} download className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-4 text-[15px] font-semibold text-brand-ink transition-colors hover:bg-subtle">
            <Icon name="download" size={16} /> Quick-start guide (PDF)
          </a>
          <a href={SOP_PDF} download className="inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-[15px] font-semibold text-brand-ink transition-colors hover:bg-subtle">
            Full SOPs (PDF)
          </a>
          <a href="#start" onClick={(e) => { e.preventDefault(); document.getElementById('start')?.scrollIntoView({ behavior: 'smooth' }); }} className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-brand px-5 text-[15px] font-semibold text-white lg:hidden">
            {saved ? 'Continue or start' : 'Start your year'} <Icon name="chevronDown" size={16} />
          </a>
          </div>
        </section>

        {/* start / continue */}
        <section id="start" className={cx(card, 'col-span-12 flex scroll-mt-4 flex-col lg:col-span-5 lg:row-span-2')} aria-label="Start">
          {inProgress && (
            <div className="mb-5 rounded-lg bg-brand-soft p-4 ring-1 ring-inset ring-brand/40">
              <div className="text-[13px] font-semibold text-brand-ink">Your saved year{state.student.name ? ` · ${state.student.name}` : ''}</div>
              <div className="mt-1 text-[20px] font-semibold text-ink">
                Q{q} · day {dayInQuarter(state.day)} of {quarterLength(q)}
              </div>
              <div className="mt-1 text-[13px] text-ink-2">
                Cash {inrShort(state.balances.CASH)} · board score {sc.started ? `${sc.score} (${sc.grade})` : '—'} · {num(state.decisions.length)} decisions
              </div>
              <button onClick={() => onContinue()} className="mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-brand text-[15px] font-semibold text-white shadow-sm transition hover:bg-brand-dark">
                Continue where you left off <Icon name="arrowRight" size={16} />
              </button>
            </div>
          )}
          {state.finished && (
            <div className="mb-5 rounded-lg bg-good-soft p-4 ring-1 ring-inset ring-good/40">
              <div className="text-[13px] font-semibold text-good">Your completed year{state.student.name ? ` · ${state.student.name}` : ''}</div>
              <div className="mt-1 text-[20px] font-semibold text-ink">
                FY 2027-28 closed · final score {final ?? '—'}
                {final !== null && <span className="text-good"> · grade {gradeOf(final)}</span>}
              </div>
              <div className="mt-1 text-[13px] text-ink-2">
                Closing cash {inrShort(state.balances.CASH)} · {num(state.decisions.length)} decisions · your report is in the Decision Log
              </div>
              <button onClick={() => onContinue('log')} className="mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-good-strong text-[15px] font-semibold text-white shadow-sm transition hover:brightness-110">
                View your results and report <Icon name="arrowRight" size={16} />
              </button>
            </div>
          )}
          <h2 className="text-[17px] font-semibold text-ink">{saved ? 'Or start a new year' : 'Start your year'}</h2>
          <p className="mt-0.5 text-[13px] text-muted">Your name and roll number go on the report you submit.</p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-[13px] font-medium text-muted">
              Your name
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya Shah" autoComplete="name" />
            </label>
            <label className="flex flex-col gap-1 text-[13px] font-medium text-muted">
              Roll number
              <Input value={roll} onChange={(e) => setRoll(e.target.value)} placeholder="e.g. 24" />
            </label>
          </div>
          {!name.trim() && <p className="mt-2 text-[12px] text-warn">Optional, but without a name your report will be anonymous.</p>}

          <div className="mt-4 text-[13px] font-medium text-muted">Market</div>
          <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Market">
            {(
              [
                ['SIM', 'Simulated', 'Rates and prices move randomly, like a real market'],
                ['HISTORY', 'Real FY 2025-26', 'The rupee, freight, metals and RBI decisions as they happened'],
              ] as const
            ).map(([id, label, note]) => (
              <button key={id} role="radio" aria-checked={mode === id} onClick={() => setMode(id)} className={cx('rounded-lg px-3 py-2 text-left ring-1 ring-inset transition-colors', mode === id ? 'bg-brand-soft ring-2 ring-brand' : 'ring-line-strong hover:bg-subtle' + ' ' + 'hover:bg-surface/50')}>
                <span className={cx('block text-[14px] font-semibold', mode === id ? 'text-ink' : 'text-ink-2')}>{label}</span>
                <span className="mt-0.5 block text-[12px] leading-snug text-muted">{note}</span>
              </button>
            ))}
          </div>

          <label className="mt-4 flex flex-col gap-1 text-[13px] font-medium text-muted">
            Scenario number
            <span className="flex gap-2">
              <Input type="number" value={seed} onChange={(e) => setSeed(e.target.value)} className="w-full" />
              <button type="button" onClick={() => setSeed(String(Math.floor(Math.random() * 90000) + 10000))} className="h-10 shrink-0 rounded-lg px-4 text-[13px] font-medium text-brand-ink ring-1 ring-brand/30 transition hover:bg-brand-soft">
                Random
              </button>
            </span>
            <span className="font-normal text-muted">If your class has a scenario number, enter it here – the same number gives everyone the same year.</span>
          </label>

          <div className="mt-4 flex items-start justify-between gap-3 rounded-lg px-4 py-3 ring-1 ring-inset ring-line">
            <span>
              <span className="block text-[14px] font-semibold text-ink">Guided mode</span>
              <span className="block text-[12px] leading-snug text-muted">A step-by-step guide for the first weeks, and hints that ask questions instead of giving answers.</span>
            </span>
            <Toggle checked={guided} onChange={setGuided} />
          </div>

          <ol className="mt-5 space-y-2 border-l-2 border-line pl-4 text-[13px] text-ink-2" aria-label="What happens next">
            <li className="relative">
              <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-muted" />
              {state.training?.passedAt ? `Pre-game training – passed with ${state.training.best} / ${state.training.of}; review it or go straight on` : `Pre-game training: seven short lessons and a knowledge check (about ${TRAINING_MINUTES} minutes, ${PASS_MARK} of 10 to start)`}
            </li>
            <li className="relative"><span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-muted" />A short briefing from {MD.name}, the managing director</li>
            <li className="relative"><span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-muted" />Your first week, with the step-by-step guide if it is on</li>
            <li className="relative"><span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-muted" />Your first board review on {dateLabel(quarters[0].last)} 2027</li>
          </ol>

          <div className="mt-auto pt-5">
            {confirm ? (
              <div className="rounded-lg bg-warn-soft p-4 ring-1 ring-inset ring-warn/40" role="alert">
                <p className="text-[14px] font-semibold text-warn-ink">This replaces your saved year{state.day ? ` (Q${q}, day ${dayInQuarter(state.day)}, ${num(state.decisions.length)} decisions)` : ''}.</p>
                <p className="mt-1 text-[13px] text-ink-2">Download your report first if you need to submit it.</p>
                <div className="mt-3">
                  <ReportButtons />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={start} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-bad-strong px-4 text-[14px] font-semibold text-white transition hover:brightness-110">
                    Replace and start
                  </button>
                  <button onClick={() => setConfirm(false)} className="inline-flex h-10 items-center rounded-lg px-4 text-[14px] font-medium text-ink-2 ring-1 ring-line-strong transition hover:bg-tint/[0.04]">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button onClick={start} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand text-[16px] font-semibold text-white transition hover:bg-brand-dark">
                {saved ? 'Start a new year' : 'Start the year'} <Icon name="arrowRight" size={18} />
              </button>
            )}
            <p className="mt-2 text-center text-[12px] text-muted">Progress saves automatically in this browser.</p>
          </div>
        </section>

        {/* the company */}
        <section className={cx(card, 'col-span-12 sm:col-span-6 lg:col-span-4')}>
          <CardTitle>The company</CardTitle>
          <ul className="space-y-3 text-[13px]">
            <li>
              <div className="text-[12px] font-medium text-muted">Plants</div>
              {HUB_IDS.map((h) => (
                <div key={h} className="text-ink">
                  {HUBS[h].name.split(' ')[0]} <span className="text-muted">· {HUBS[h].city}</span>
                </div>
              ))}
            </li>
            <li>
              <div className="text-[12px] font-medium text-muted">Products</div>
              {PRODUCT_IDS.map((p) => (
                <div key={p} className="text-ink">{PRODUCTS[p].name}</div>
              ))}
            </li>
            <li>
              <div className="text-[12px] font-medium text-muted">Customers</div>
              {REGION_IDS.map((r) => (
                <div key={r} className="text-ink">
                  {REGIONS[r].customer} <span className="text-muted">· {REGIONS[r].short} · {REGIONS[r].currency}</span>
                </div>
              ))}
            </li>
          </ul>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-subtle px-3 py-2.5 ring-1 ring-inset ring-line">
              <div className="text-[12px] text-muted">Opening cash</div>
              <div className="tabular text-[18px] font-semibold text-ink">{inrShort(opening.balances.CASH)}</div>
            </div>
            <div className="rounded-lg bg-subtle px-3 py-2.5 ring-1 ring-inset ring-line">
              <div className="text-[12px] text-muted">Bank cash-credit limit</div>
              <div className="tabular text-[18px] font-semibold text-ink">{inrShort(opening.market.odLimit)}</div>
            </div>
          </div>
        </section>

        {/* your role */}
        <section className={cx(card, 'col-span-12 sm:col-span-6 lg:col-span-3')}>
          <CardTitle>Your role</CardTitle>
          <div className="text-[15px] font-semibold text-ink">Planning & Finance Lead</div>
          <p className="mt-0.5 text-[13px] text-muted">
            Reporting to {MD.name}, {MD.role}
          </p>
          <div className="mt-3.5 text-[12px] font-medium text-muted">Your team</div>
          <ul className="mt-2 space-y-2">
            {TEAM.map((p) => (
              <li key={p.id} className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-subtle text-[12px] font-semibold text-ink-2 ring-1 ring-inset ring-line">
                  {p.initials}
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-[13px] font-medium text-ink">{p.name}</span>
                  <span className="block truncate text-[12px] text-muted">{p.role}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* scoring */}
        <section className={cx(card, 'col-span-12 lg:col-span-5')}>
          <CardTitle note="At the end of every quarter the board scores you out of 100. Grades: A ≥ 80 · B ≥ 65 · C ≥ 50 · D ≥ 35.">
            How the board scores you
          </CardTitle>
          <ul className="space-y-3">
            {BOARD_TARGETS.map((t) => (
              <li key={t.title}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[14px] font-semibold text-ink">{t.title}</span>
                  <span className="tabular text-[13px] font-semibold text-ink-2">{t.weight} points</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-subtle ring-1 ring-inset ring-line">
                  <div className="h-full rounded-full bg-muted" style={{ width: `${(t.weight / 35) * 100}%` }} />
                </div>
                <p className="mt-1 text-[13px] leading-snug text-muted">{t.text}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* the year */}
        <section className={cx(card, 'col-span-12 lg:col-span-7')}>
          <CardTitle note="A real calendar: weekends, bank holidays, GST returns on the 20th and advance-tax dates. The clock pauses for big disruptions, messages that need a reply and every quarter end.">
            Your year, quarter by quarter
          </CardTitle>
          <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {quarters.map((x) => {
              const done = state.day > x.last;
              const now = state.day >= x.first && state.day <= x.last;
              const share = done ? 1 : now ? (state.day - x.first + 1) / x.len : 0;

              return (
                <li key={x.n} className={cx('rounded-lg p-4 ring-1 ring-inset', now ? 'bg-brand-soft ring-brand' : 'ring-line')}>
                  <div className="flex items-center justify-between">
                    <span className="text-[17px] font-semibold text-ink">Q{x.n}</span>
                    {done ? <Icon name="check" size={16} className="text-good" /> : now ? <span className="text-[12px] font-semibold text-brand-ink">You are here</span> : null}
                  </div>
                  <div className="mt-1 text-[13px] text-ink-2">
                    {dateLabel(x.first)} – {dateLabel(x.last)} {QUARTER_YEAR[x.n]}
                  </div>
                  <div className="text-[12px] text-muted">{x.len} days · ends with a board review</div>
                  <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-subtle ring-1 ring-inset ring-line">
                    <div className="h-full origin-left rounded-full bg-muted" style={{ transform: `scaleX(${share})` }} />
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="mt-4 text-[13px] font-medium text-muted">Every quarter ends the same way</div>
          <ol className="mt-2 grid gap-2 sm:grid-cols-3">
            {(
              [
                ['book', 'Close the books', 'Clear open goods receipts, revalue foreign currency, provide for tax and close the period.'],
                ['flag', 'Board debrief', 'Your score out of 100 and a grade, with what went well and what did not.'],
                ['mail', 'Memo from the MD', 'Leela Menon reacts to your grade and flags what lies ahead.'],
              ] as const
            ).map(([icon, title, text], i) => (
              <li key={title} className="flex gap-2.5 rounded-lg p-3 ring-1 ring-inset ring-line">
                <span className="tabular grid h-6 w-6 shrink-0 place-items-center rounded-full bg-subtle ring-1 ring-line text-[12px] font-semibold text-ink-2">{i + 1}</span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                    <Icon name={icon} size={14} className="text-muted" /> {title}
                  </span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-muted">{text}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        {/* what you'll practise */}
        <section className={cx(card, 'col-span-12 lg:col-span-7')}>
          <CardTitle>What you will practise</CardTitle>
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {PRACTISE.map((p) => (
              <li key={p.title} className="flex gap-3 rounded-lg p-3 ring-1 ring-inset ring-line">
                <Chip icon={p.icon} size={32} />
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold text-ink">{p.title}</span>
                  <span className="block text-[13px] leading-snug text-muted">{p.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* before you start */}
        <section className={cx(card, 'col-span-12 lg:col-span-5')}>
          <CardTitle>Before you start</CardTitle>
          <ul className="space-y-3">
            {(
              [
                ['download', 'Your progress saves automatically – but only in this browser on this device. Use the same one to continue.'],
                ['receipt', 'To submit your work, open the Decision Log and download your session report (CSV).'],
                ['home', 'Best on a laptop or desktop. A phone works for checking in.'],
                ['lightbulb', 'Hints ask you questions and point you to the right screen – they never make the decision for you.'],
              ] as const
            ).map(([icon, text]) => (
              <li key={icon} className="flex gap-3 text-[13px] leading-snug text-ink-2">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-subtle text-ink-2 ring-1 ring-line">
                  <Icon name={icon} size={15} />
                </span>
                <span className="pt-1">{text}</span>
              </li>
            ))}
            <li className="flex gap-3 text-[13px] leading-snug text-ink-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-subtle text-ink-2 ring-1 ring-line">
                <Icon name="play" size={14} />
              </span>
              <span className="pt-1">
                Keyboard: <kbd className="rounded bg-subtle px-1.5 ring-1 ring-line font-sans text-[12px]">Space</kbd> play or pause · <kbd className="rounded bg-subtle px-1.5 ring-1 ring-line font-sans text-[12px]">→</kbd> next day · <kbd className="rounded bg-subtle px-1.5 ring-1 ring-line font-sans text-[12px]">⇧ →</kbd> seven days
              </span>
            </li>
          </ul>
        </section>
      </main>

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
        <span>Educational simulation with fictional companies and data. ERP processes modelled on SAP-style transactions; not affiliated with or endorsed by SAP SE.</span>
        <span>
          Created by Ashir Mansuri · MIT licence · version {APP_VERSION}
        </span>
      </footer>
    </div>
  );
}

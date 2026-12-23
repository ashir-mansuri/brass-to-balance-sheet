// Pre-game training: seven short lessons with worked examples from the game's
// own data, a quick question in each, and a ten-question knowledge check.
// Opens after "Start the year" and before the briefing; on a student's first
// game the year starts only after the check is passed. Reopen it from Help.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MONTHS } from '../data/calendar';
import {
  BANK_RATE, CREDIT_LIMITS, DEPRECIATION_PER_DAY, FWD_PREMIUM, FX_OPEN, HOLDING_RATE, HUB_IDS, HUBS, LABOUR_RATE, MATERIALS, MSME_MULTIPLE, OD_LIMIT, OD_PENAL, OD_SPREAD, OT_CAP_PER_WORKER_QUARTER, OT_HOURS_PER_WORKER_DAY, OT_RATE, OVERHEAD_PER_DAY, PRODUCT_IDS, PRODUCTS, REGION_IDS, REGIONS, REPO_RATE, VENDORS,
} from '../data/masterData';
import { BOARD_TARGETS } from '../data/story';
import { knowledgeCheck, LESSONS, PASS_MARK, quickChecks, TRAINING_MINUTES, unitContribution, type LessonId, type Question } from '../data/training';
import { landedEstimate } from '../engine/calc';
import { CLOSE_STEPS } from '../engine/closing';
import { scoreQuarter } from '../engine/debrief';
import { createInitialState } from '../engine/initialState';
import type { ProductId, RegionId } from '../engine/types';
import { usePrefs } from '../hooks/usePrefs';
import { useSim } from '../hooks/useSimulation';
import { inr, inrShort, money, num, pct } from '../lib/format';
import { Icon } from './icons';
import { Badge, Button, cx, Modal, TCode } from './ui';

type PageId = 'intro' | LessonId | 'check';
const PAGES: PageId[] = ['intro', ...LESSONS.map((l) => l.id), 'check'];
const isLesson = (p: PageId): p is LessonId => p !== 'intro' && p !== 'check';
const lessonOf = (id: LessonId) => LESSONS.find((l) => l.id === id) ?? LESSONS[0];

/**
 * gate: opened before a new year starts. Until the check is passed, closing
 * returns to the start screen; once passed, closing continues to the briefing.
 */
export function TrainingModal({ gate, onDone, onExit }: { gate: boolean; onDone: () => void; onExit: () => void }) {
  const { state, dispatch } = useSim();
  const prefs = usePrefs();
  const rec = state.training;
  const passed = !!rec?.passedAt;
  const read = new Set(rec?.read ?? []);
  const allRead = LESSONS.every((l) => read.has(l.id));
  const [page, setPage] = useState<PageId>('intro');
  const idx = PAGES.indexOf(page);
  const top = useRef<HTMLDivElement>(null);

  // knowledge check: one attempt at a time, options shuffled per attempt
  const questions = useMemo(() => knowledgeCheck(), []);
  const [attempt, setAttempt] = useState(rec?.attempts ?? 0);
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null));
  const [result, setResult] = useState<number | null>(null);

  useEffect(() => {
    top.current?.scrollIntoView({ block: 'start' });
  }, [page]);

  const open = (p: PageId) => {
    if (p === 'check' && !allRead && !passed) return;

    if (isLesson(p) && !read.has(p)) dispatch({ type: 'TRAINING_READ', lesson: p });
    setPage(p);
  };

  const submit = () => {
    const score = answers.reduce<number>((a, x, i) => a + (x === questions[i].answer ? 1 : 0), 0);
    setResult(score);
    dispatch({ type: 'TRAINING_ATTEMPT', score, of: questions.length, pass: PASS_MARK, at: new Date().toISOString() });
    top.current?.scrollIntoView({ block: 'start' });
  };

  const retry = () => {
    setAnswers(questions.map(() => null));
    setResult(null);
    setAttempt((a) => a + 1);
    top.current?.scrollIntoView({ block: 'start' });
  };

  const canContinue = passed || (result !== null && result >= PASS_MARK);
  const close = () => (gate && !canContinue ? onExit() : onDone());
  const next = PAGES[idx + 1];
  const nextLabel = next === 'check' ? 'Knowledge check' : next && isLesson(next) ? lessonOf(next).title : '';
  const checkLocked = !allRead && !passed;

  let footer: ReactNode;

  if (page === 'check') {
    footer =
      result === null ? (
        <>
          <span className="mr-auto text-[13px] text-muted">
            {answers.filter((a) => a !== null).length} of {questions.length} answered · {PASS_MARK} correct to pass
          </span>
          <Button variant="ghost" onClick={() => setPage(PAGES[idx - 1])}>
            Back
          </Button>
          <Button variant="primary" disabled={answers.some((a) => a === null)} onClick={submit}>
            Check my answers
          </Button>
        </>
      ) : (
        <>
          <span className="mr-auto" />
          {result < questions.length && (
            <Button variant={canContinue ? 'secondary' : 'primary'} onClick={retry}>
              <Icon name="reset" size={16} /> Try again
            </Button>
          )}
          {canContinue && (
            <Button variant="primary" onClick={onDone}>
              {gate ? 'Continue to the briefing' : 'Close'} <Icon name="arrowRight" size={16} />
            </Button>
          )}
        </>
      );
  } else {
    footer = (
      <>
        <div className="mr-auto flex items-center gap-1.5" aria-hidden="true">
          {PAGES.map((p, i) => (
            <span key={p} className={cx('h-1.5 rounded-full transition-colors', i === idx ? 'w-5 bg-brand' : isLesson(p) && read.has(p) ? 'w-1.5 bg-muted' : 'w-1.5 bg-line')} />
          ))}
        </div>
        {gate && !passed && prefs.presenter && (
          <Button variant="ghost" onClick={onDone} title="Presenter mode: start without the training">
            Skip for this demo
          </Button>
        )}
        {gate && passed && (
          <Button variant={page === 'intro' ? 'primary' : 'secondary'} onClick={onDone}>
            Continue to the briefing
          </Button>
        )}
        {idx > 0 && (
          <Button variant="ghost" onClick={() => setPage(PAGES[idx - 1])}>
            Back
          </Button>
        )}
        {next === 'check' && checkLocked ? (
          <Button variant="primary" onClick={() => open(LESSONS.find((l) => !read.has(l.id))?.id ?? 'money')}>
            Open the lessons you have not read
          </Button>
        ) : (
          next && (
            <Button variant={gate && passed && page === 'intro' ? 'secondary' : 'primary'} onClick={() => open(next)}>
              {page === 'intro' ? (passed ? 'Review the lessons' : 'Start lesson 1') : `Next: ${nextLabel}`} <Icon name="arrowRight" size={16} />
            </Button>
          )
        )}
      </>
    );
  }

  return (
    <Modal
      open
      wide
      onClose={close}
      title={
        <span className="flex items-center gap-2">
          <Icon name="cap" /> Pre-game training
        </span>
      }
      footer={footer}
    >
      <div ref={top} className="scroll-mt-4" />
      <div className="grid gap-5 md:grid-cols-[12.5rem_minmax(0,1fr)]">
        <nav aria-label="Training lessons" className="scroll-x -mx-1 flex gap-1 md:mx-0 md:flex-col">
          {PAGES.map((p, i) => {
            const done = isLesson(p) ? read.has(p) : p === 'check' ? passed : true;
            const locked = p === 'check' && checkLocked;

            return (
              <button
                key={p}
                onClick={() => open(p)}
                disabled={locked}
                aria-current={page === p ? 'step' : undefined}
                className={cx(
                  'flex shrink-0 items-start gap-2 whitespace-nowrap rounded-md px-3 py-2 text-left text-[13px] md:whitespace-normal',
                  page === p ? 'bg-brand-soft font-semibold text-brand' : 'text-muted hover:bg-canvas hover:text-ink',
                  locked && 'cursor-not-allowed opacity-60 hover:bg-transparent hover:text-muted',
                  p === 'check' && 'md:mt-2 md:border-t md:border-line md:pt-3',
                )}
              >
                <span className={cx('tabular mt-px grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full text-[11px]', done && p !== 'intro' ? 'bg-good text-white' : 'ring-1 ring-inset ring-line-strong')}>
                  {done && p !== 'intro' ? <Icon name="check" size={12} /> : p === 'intro' ? '·' : p === 'check' ? '?' : i}
                </span>
                <span className="leading-snug">
                  {p === 'intro' ? 'Before you start' : p === 'check' ? 'Knowledge check' : lessonOf(p).title}
                  {locked && <span className="block text-[11px] font-normal">Read every lesson first</span>}
                </span>
              </button>
            );
          })}
        </nav>
        <div className="min-w-0">
          {page === 'intro' && <Intro gate={gate} read={read} onOpen={open} />}
          {page === 'money' && <MoneyLesson />}
          {page === 'plan' && <PlanLesson />}
          {page === 'buy' && <BuyLesson />}
          {page === 'sell' && <SellLesson />}
          {page === 'cash' && <CashLesson />}
          {page === 'fx' && <FxLesson />}
          {page === 'score' && <ScoreLesson />}
          {page === 'check' && <Check questions={questions} attempt={attempt} answers={answers} setAnswers={setAnswers} result={result} gate={gate} onReview={open} />}
        </div>
      </div>
    </Modal>
  );
}

// ── building blocks ─────────────────────────────────────────
function H({ children, sub, n }: { children: ReactNode; sub?: string; n?: number }) {
  return (
    <div className="mb-4">
      {n !== undefined && <div className="mb-1 text-[12px] font-semibold text-brand">Lesson {n} of {LESSONS.length}</div>}
      <h3 className="text-lg font-semibold leading-snug">{children}</h3>
      {sub && <p className="mt-0.5 text-[13px] text-muted">{sub}</p>}
    </div>
  );
}

function LessonHead({ id }: { id: LessonId }) {
  const l = lessonOf(id);

  return (
    <H n={LESSONS.indexOf(l) + 1} sub={`About ${l.minutes} minutes · After this lesson you can: ${l.goal.charAt(0).toLowerCase()}${l.goal.slice(1)}`}>
      {l.title}
    </H>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <div className="mb-2 text-[12px] font-semibold text-muted">{children}</div>;
}

function KeyIdea({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-brand/30 bg-brand-soft/60 px-4 py-3 text-[14px] leading-relaxed text-ink">
      <div className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold text-brand-ink">
        <Icon name="lightbulb" size={14} /> Key idea
      </div>
      {children}
    </div>
  );
}

function Watch({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-warn/40 bg-warn-soft px-4 py-3 text-[13px] leading-relaxed text-ink">
      <div className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold text-warn-ink">
        <Icon name="alert" size={14} /> Watch out
      </div>
      {children}
    </div>
  );
}

function Where({ items }: { items: [string, string?][] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md bg-subtle px-3 py-2 text-[12px] text-ink-2 ring-1 ring-inset ring-line">
      <span className="font-semibold text-ink">In the cockpit:</span>
      {items.map(([path, code]) => (
        <span key={path} className="inline-flex items-center gap-1.5">
          {path}
          {code && <TCode>{code}</TCode>}
        </span>
      ))}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <Label>{title}</Label>
      {children}
    </section>
  );
}

const tbl = 'w-full text-[13px]';
const thc = 'whitespace-nowrap px-3 py-2 text-left font-semibold';
const thn = 'whitespace-nowrap px-3 py-2 text-right font-semibold';
const tdc = 'px-3 py-2';
const tdn = 'tabular whitespace-nowrap px-3 py-2 text-right';

function TableBox({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto rounded-lg border border-line">{children}</div>;
}

function Slider({ label, value, min, max, step = 1, onChange, show }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; show?: string }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2 text-[12px] text-muted">
        {label}
        <span className="tabular whitespace-nowrap text-[13px] font-semibold text-ink">{show ?? num(value)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-brand" />
    </label>
  );
}

function Out({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-md bg-surface px-3 py-2 ring-1 ring-inset ring-line">
      <div className="text-[12px] text-muted">{label}</div>
      <div className={cx('tabular text-[17px] font-semibold', tone === 'good' && 'text-good', tone === 'bad' && 'text-bad')}>{value}</div>
      {sub && <div className="text-[12px] text-muted">{sub}</div>}
    </div>
  );
}

function TryIt({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-subtle p-4">
      <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold">
        <Badge tone="info">Try it</Badge> {title}
      </div>
      {children}
    </section>
  );
}

// ── questions ───────────────────────────────────────────────
/** reveal: show right and wrong; hideAnswer: on a failed attempt, mark a wrong choice without showing the right one */
function Options({ q, order, chosen, reveal, onPick, name, hideAnswer = false }: { q: Question; order: number[]; chosen: number | null; reveal: boolean; onPick: (i: number) => void; name: string; hideAnswer?: boolean }) {
  return (
    <div role="radiogroup" aria-labelledby={name} className="mt-2 grid gap-1.5">
      {order.map((i) => {
        const isChosen = chosen === i;
        const right = reveal && i === q.answer && (!hideAnswer || isChosen);
        const wrong = reveal && isChosen && i !== q.answer;

        return (
          <button
            key={i}
            role="radio"
            aria-checked={isChosen}
            onClick={() => onPick(i)}
            className={cx(
              'flex items-start gap-2.5 rounded-md border px-3 py-2 text-left text-[13px] leading-snug transition-colors',
              right ? 'border-good bg-good-soft' : wrong ? 'border-bad bg-bad-soft' : isChosen ? 'border-brand bg-brand-soft' : 'border-line hover:border-brand/50 hover:bg-subtle',
            )}
          >
            <span className={cx('mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border', isChosen ? 'border-brand' : 'border-line-strong', right && 'border-good', wrong && 'border-bad')}>
              {isChosen && <span className={cx('h-2 w-2 rounded-full', right ? 'bg-good' : wrong ? 'bg-bad' : 'bg-brand')} />}
            </span>
            <span className="flex-1">{q.options[i]}</span>
            {right && <Icon name="check" size={16} className="shrink-0 text-good" />}
            {wrong && <Icon name="x" size={16} className="shrink-0 text-bad" />}
          </button>
        );
      })}
    </div>
  );
}

function QuickCheck({ q }: { q: Question }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const ok = chosen === q.answer;
  const order = useMemo(() => q.options.map((_, i) => i), [q]);

  return (
    <section className="rounded-lg border border-line p-4">
      <div className="flex items-center gap-2 text-[12px] font-semibold text-muted">
        <Icon name="help" size={14} /> Quick check
      </div>
      <p id={q.id} className="mt-1 text-[14px] font-medium leading-snug">
        {q.prompt}
      </p>
      <Options q={q} order={order} chosen={chosen} reveal={chosen !== null} onPick={setChosen} name={q.id} />
      {chosen !== null && (
        <p className={cx('mt-2 rounded-md px-3 py-2 text-[13px] leading-snug', ok ? 'bg-good-soft text-ink' : 'bg-bad-soft text-ink')} role="status">
          <b className="font-semibold">{ok ? 'Right. ' : 'Not quite – try another answer. '}</b>
          {ok && q.explain}
        </p>
      )}
    </section>
  );
}

/** the same shuffle for the same attempt, so the order stays put while answering */
function shuffled(n: number, seed: number): number[] {
  const out = Array.from({ length: n }, (_, i) => i);
  let x = (seed * 2654435761) >>> 0 || 1;

  for (let i = n - 1; i > 0; i--) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    const j = x % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }

  return out;
}

function Check({ questions, attempt, answers, setAnswers, result, gate, onReview }: {
  questions: Question[]; attempt: number; answers: (number | null)[]; setAnswers: (a: (number | null)[]) => void; result: number | null; gate: boolean; onReview: (p: PageId) => void;
}) {
  const { state } = useSim();
  const rec = state.training;
  const pass = result !== null && result >= PASS_MARK;
  const weak = result === null ? [] : [...new Set(questions.filter((q, i) => answers[i] !== q.answer).map((q) => q.lesson))];

  return (
    <div className="space-y-4">
      <H sub={`${questions.length} questions on the seven lessons. You need ${PASS_MARK} right${gate ? ' to start the year' : ''}; you can try as often as you like. Your best result goes into the session report.`}>Knowledge check</H>
      {result !== null && (
        <div className={cx('rounded-lg px-4 py-3 ring-1 ring-inset', pass ? 'bg-good-soft ring-good/40' : 'bg-warn-soft ring-warn/40')} role="status">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <span className="tabular text-[28px] font-light leading-none">
              {result} / {questions.length}
            </span>
            <span className={cx('text-[15px] font-semibold', pass ? 'text-good' : 'text-warn-ink')}>{pass ? 'Passed' : `Not yet – you need ${PASS_MARK}`}</span>
          </div>
          <p className="mt-1.5 text-[13px] text-ink-2">
            {pass
              ? gate
                ? `Well done. Next comes the managing director’s briefing, then the year starts.${state.tutorial.enabled ? ' Guided mode will walk you through the first quarter.' : ''}`
                : 'Well done. The explanations below are worth a read even for the questions you got right.'
              : 'The questions marked red point to the lesson to review. The right answers stay hidden until you pass – try again when you are ready; the options are shuffled each time.'}
          </p>
          {weak.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
              <span className="text-muted">Review:</span>
              {weak.map((l) => (
                <button key={l} onClick={() => onReview(l)} className="rounded-full bg-surface px-2.5 py-0.5 font-semibold text-brand ring-1 ring-inset ring-line hover:ring-brand/50">
                  {lessonOf(l).title}
                </button>
              ))}
            </div>
          )}
          {rec && rec.attempts > 0 && <p className="mt-2 text-[12px] text-muted">Attempts so far: {rec.attempts} · best {rec.best} / {rec.of}</p>}
        </div>
      )}
      <ol className="space-y-3">
        {questions.map((q, i) => {
          const order = shuffled(q.options.length, attempt * 31 + i + 1);
          const reveal = result !== null;
          const ok = answers[i] === q.answer;

          return (
            <li key={q.id} className="rounded-lg border border-line p-4">
              <div className="flex items-start gap-2.5">
                <span className={cx('tabular grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold', reveal ? (ok ? 'bg-good text-white' : 'bg-bad text-white') : 'bg-brand-soft text-brand')}>{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p id={q.id} className="text-[14px] font-medium leading-snug">
                    {q.prompt}
                  </p>
                  <Options
                    q={q}
                    order={order}
                    chosen={answers[i]}
                    reveal={reveal}
                    hideAnswer={!pass}
                    name={q.id}
                    onPick={(c) => {
                      if (reveal) return;
                      const next = [...answers];
                      next[i] = c;
                      setAnswers(next);
                    }}
                  />
                  {reveal && (
                    <p className="mt-2 text-[13px] leading-snug text-ink-2">
                      {ok || pass ? (
                        <>
                          <b className="font-semibold text-ink">Why: </b>
                          {q.explain}{' '}
                        </>
                      ) : (
                        <b className="font-semibold text-bad">Not right. Review the lesson, then try again: </b>
                      )}
                      <button onClick={() => onReview(q.lesson)} className="font-semibold text-brand hover:underline">
                        Lesson: {lessonOf(q.lesson).title}
                      </button>
                    </p>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ── intro ───────────────────────────────────────────────────
function Intro({ gate, read, onOpen }: { gate: boolean; read: Set<string>; onOpen: (p: PageId) => void }) {
  const { state } = useSim();
  const rec = state.training;
  const when = rec?.passedAt ? new Date(rec.passedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null;

  return (
    <div className="space-y-5">
      <H sub={`About ${TRAINING_MINUTES} minutes · seven short lessons and a ten-question knowledge check`}>Before you run the company</H>
      {when ? (
        <div className="rounded-lg bg-good-soft px-4 py-3 text-[14px] ring-1 ring-inset ring-good/40">
          <b className="font-semibold">You passed the knowledge check on {when}</b> with {rec?.best} / {rec?.of}. Review any lesson you like{gate ? ', or continue to the briefing' : ''}.
        </div>
      ) : (
        <p className="max-w-[46rem] text-[14px] leading-relaxed text-ink">
          For one year you will decide what Malabar buys, builds, charges and borrows. Every decision is posted to the accounts, and every quarter the board scores the result. This training explains the business ideas behind those decisions, using the game’s own numbers, so that you can plan rather than guess.
        </p>
      )}
      <ol className="grid gap-2 sm:grid-cols-2">
        {LESSONS.map((l, i) => (
          <li key={l.id}>
            <button onClick={() => onOpen(l.id)} className="flex h-full w-full gap-3 rounded-lg border border-line p-3 text-left transition-colors hover:border-brand/50 hover:bg-subtle">
              <span className={cx('tabular grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-semibold', read.has(l.id) ? 'bg-good text-white' : 'bg-brand-soft text-brand')}>
                {read.has(l.id) ? <Icon name="check" size={14} /> : i + 1}
              </span>
              <span className="min-w-0">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-[14px] font-semibold leading-snug">{l.title}</span>
                  <span className="shrink-0 text-[12px] text-muted">{l.minutes} min</span>
                </span>
                <span className="mt-0.5 block text-[12px] leading-snug text-muted">{l.goal}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <section className="grid gap-3 sm:grid-cols-3">
        {[
          ['lightbulb', 'Worked examples', 'Every figure comes from the game: the same suppliers, prices, plants and bank.'],
          ['chart', 'Try it yourself', 'Calculators for reorder points, prices, the cash cycle and the board score.'],
          ['check', `Pass mark ${PASS_MARK} of 10`, gate ? 'Pass the check to start the year. Try as often as you need; your best result goes into your report.' : 'Your best result goes into the session report your lecturer receives.'],
        ].map(([icon, t, d]) => (
          <div key={t} className="rounded-lg bg-subtle px-3 py-2.5 ring-1 ring-inset ring-line">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold">
              <Icon name={icon} size={15} className="text-brand" /> {t}
            </div>
            <p className="mt-1 text-[12px] leading-snug text-muted">{d}</p>
          </div>
        ))}
      </section>
      {gate && !when && <p className="text-[12px] text-muted">Your progress is saved as you go. Close this window to return to the start screen and pick up later.</p>}
    </div>
  );
}

// ── 1. money ────────────────────────────────────────────────
function MoneyLesson() {
  const rows = PRODUCT_IDS.flatMap((p) => REGION_IDS.map((r) => ({ p, r, ...unitContribution(r, p) })));
  const week = rows.reduce(
    (a, x) => {
      const units = REGIONS[x.r].baseDemand[x.p] * 7;

      return { revenue: a.revenue + units * x.price, variable: a.variable + units * (x.parts + x.freight) };
    },
    { revenue: 0, variable: 0 },
  );
  const payroll = HUB_IDS.reduce((a, h) => a + HUBS[h].capacityHours * LABOUR_RATE * 6, 0);
  const overhead = OVERHEAD_PER_DAY * 7;
  const depreciation = DEPRECIATION_PER_DAY * 7;
  const fixed = payroll + overhead + depreciation;
  const contribution = week.revenue - week.variable;
  const profit = contribution - fixed;

  return (
    <div className="space-y-5">
      <LessonHead id="money" />
      <KeyIdea>
        What a customer pays, minus the parts and the freight to deliver, is the unit’s <b>contribution</b>. Wages, overheads and depreciation are paid every day whatever you sell. Contribution pays for them first; only what is left over is <b>operating profit</b>.
      </KeyIdea>
      <Section title="What one unit contributes (list price, opening exchange rates)">
        <TableBox>
          <table className={tbl}>
            <thead className="bg-subtle text-[12px] text-muted">
              <tr>
                <th className={thc}>Product</th>
                <th className={thc}>Market</th>
                <th className={thn}>Price</th>
                <th className={thn}>Parts</th>
                <th className={thn}>Freight out</th>
                <th className={thn}>Contribution</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((x) => (
                <tr key={x.p + x.r}>
                  <td className={tdc}>{PRODUCTS[x.p].short}</td>
                  <td className={tdc}>{REGIONS[x.r].short}</td>
                  <td className={tdn}>
                    {inr(x.price)}
                    {REGIONS[x.r].currency !== 'INR' && <div className="text-[11px] text-muted">{money(REGIONS[x.r].listPrice[x.p], REGIONS[x.r].currency)}</div>}
                  </td>
                  <td className={tdn}>{inr(x.parts)}</td>
                  <td className={tdn}>{inr(x.freight)}</td>
                  <td className={cx(tdn, 'font-semibold')}>
                    {inr(x.contribution)} <span className="text-[11px] font-normal text-muted">{pct(x.contribution / x.price, 0)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableBox>
        <p className="mt-2 text-[12px] text-muted">
          Parts at the Indian suppliers’ prices. A valve needs {PRODUCTS.VALVE.bom.map((b) => `${b.qty} × ${MATERIALS[b.material].name}`).join(' + ')}; a controller {PRODUCTS.SGC.bom.map((b) => `${b.qty} × ${MATERIALS[b.material].name}`).join(' + ')}. Exports also earn about 2 % in export incentives.
        </p>
      </Section>
      <Section title="One normal week, at list prices">
        <div className="grid gap-2 sm:grid-cols-5">
          <Out label="Sales" value={inrShort(week.revenue)} sub={`${num(PRODUCT_IDS.reduce((a, p) => a + REGION_IDS.reduce((b, r) => b + REGIONS[r].baseDemand[p], 0), 0) * 7)} units`} />
          <Out label="− Parts & freight" value={inrShort(week.variable)} />
          <Out label="= Contribution" value={inrShort(contribution)} />
          <Out label="− Fixed costs" value={inrShort(fixed)} sub={`wages ${inrShort(payroll)} · overheads ${inrShort(overhead)} · depreciation ${inrShort(depreciation)}`} />
          <Out label="= Operating profit" value={inrShort(profit)} sub={`margin ${pct(profit / week.revenue)}`} tone={profit > 0 ? 'good' : 'bad'} />
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-ink">
          At list prices and normal demand Malabar earns roughly <b>{pct(profit / week.revenue, 0)}</b> – short of the <b>18 %</b> the board wants for full profit marks. You close the gap by filling the plants in busy months, pricing where customers accept it, and stopping the leaks below.
        </p>
      </Section>
      <Section title="Where profit leaks away">
        <ul className="grid gap-2 sm:grid-cols-2">
          {[
            ['Idle hours', `A paid hour with no released work still costs ${inr(LABOUR_RATE)}. Wages are paid on holidays too.`],
            ['Overtime', `${inr(OT_RATE)} an hour – twice the normal rate. Worth it to save a late order, not as a habit.`],
            ['Late deliveries', 'Penalties of 0.5–1 % of the order value per day late, then cancellations and lower demand.'],
            ['Expediting', 'Air freight or rush trucks when parts were ordered too late.'],
            ['Holding stock', `About ${pct(HOLDING_RATE, 0)} of its value a year for storage, insurance and ageing – plus storage overflow if a warehouse is full.`],
            ['Cheap, unvetted suppliers', 'More rejected parts, no credit memos, and sometimes GST you cannot claim back.'],
          ].map(([t, d]) => (
            <li key={t} className="rounded-md border border-line px-3 py-2">
              <div className="text-[13px] font-semibold">{t}</div>
              <div className="text-[12px] leading-snug text-muted">{d}</div>
            </li>
          ))}
        </ul>
      </Section>
      <Where items={[['Finance › Profit & loss'], ['Home › Board score card']]} />
      <QuickCheck q={quickChecks().money} />
    </div>
  );
}

// ── 2. plan ─────────────────────────────────────────────────
const HUB_FOR: Record<ProductId, 'KOCHI' | 'PUNE'> = { VALVE: 'KOCHI', SGC: 'PUNE' };

function PlanLesson() {
  const rows = PRODUCT_IDS.map((p) => {
    const hub = HUBS[HUB_FOR[p]];
    const demand = REGION_IDS.reduce((a, r) => a + REGIONS[r].baseDemand[p], 0) * 7;
    const capacity = Math.floor(hub.capacityHours / PRODUCTS[p].hours) * 6;

    return { p, hub, demand, capacity, load: demand / capacity };
  });

  return (
    <div className="space-y-5">
      <LessonHead id="plan" />
      <KeyIdea>
        Each plant has a fixed number of paid hours a day. Keep them busy on the product they are set up for, a few days ahead of the orders – but do not build so far ahead that stock piles up and ties up cash.
      </KeyIdea>
      <Section title="Normal demand against plant capacity, per week">
        <TableBox>
          <table className={tbl}>
            <thead className="bg-subtle text-[12px] text-muted">
              <tr>
                <th className={thc}>Product</th>
                <th className={thc}>Built in</th>
                <th className={thn}>Hours per unit</th>
                <th className={thn}>Demand</th>
                <th className={thn}>Capacity (Mon–Sat)</th>
                <th className={thn}>Load</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((x) => (
                <tr key={x.p}>
                  <td className={tdc}>{PRODUCTS[x.p].name}</td>
                  <td className={tdc}>{x.hub.name.replace(' Plant & Hub', '')}</td>
                  <td className={tdn}>{PRODUCTS[x.p].hours}</td>
                  <td className={tdn}>{num(x.demand)}</td>
                  <td className={tdn}>
                    {num(x.capacity)}
                    <div className="text-[11px] text-muted">
                      {x.hub.capacityHours} h a day
                    </div>
                  </td>
                  <td className={cx(tdn, 'font-semibold')}>{pct(x.load, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableBox>
        <p className="mt-2 text-[12px] text-muted">
          Valves use brass cores and seal kits, which are stocked in Kochi; controllers use microcontrollers and enclosures, stocked in Pune. Building a product in the other plant first needs a stock transfer (about 3 days and freight).
        </p>
      </Section>
      <Section title="Demand changes through the year (100 = normal)">
        <Seasons />
        <p className="mt-2 text-[13px] leading-relaxed text-ink">
          On top of the seasons, events move demand: India’s festive season (late September to November) adds about a fifth, a rival’s price cut takes some away. A peak above capacity cannot be built day by day – build stock in the weeks before it.
        </p>
      </Section>
      <Section title="Three planning rules">
        <ol className="space-y-2">
          {[
            ['How much to build', 'Forecast demand for the next one or two weeks − (finished stock + units already in production − open orders). That gap, rounded to a sensible batch, is your next production order.'],
            ['When to release', `A production order reserves the parts and the hours. A batch of 300 valves keeps Kochi busy for about ${num(300 / HUBS.KOCHI.capacityHours, 1)} working days. Keep each plant three to six days ahead – the Factory load card shows the days of released work.`],
            ['When to add overtime', `Up to ${OT_HOURS_PER_WORKER_DAY} hours per worker a day at ${inr(OT_RATE)} an hour – about a quarter more output – and no more than ${OT_CAP_PER_WORKER_QUARTER} hours per worker a quarter. Use it for peaks and to rescue late orders.`],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3 rounded-md border border-line px-3 py-2.5">
              <span className="tabular grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-[12px] font-semibold text-white">{i + 1}</span>
              <span>
                <span className="block text-[13px] font-semibold">{t}</span>
                <span className="block text-[13px] leading-snug text-ink-2">{d}</span>
              </span>
            </li>
          ))}
        </ol>
      </Section>
      <Watch>The plants close on public holidays such as Diwali, and the workers are still paid. Plan the hours you lose, and build ahead of them.</Watch>
      <Where items={[['Production › MRP & demand forecast', 'MD04'], ['Production orders & capacity', 'CO01'], ['Warehouses & transfers', 'ME21N UB']]} />
      <QuickCheck q={quickChecks().plan} />
    </div>
  );
}

function Seasons() {
  return (
    <div className="overflow-x-auto rounded-lg border border-line p-3">
      <div className="grid min-w-[560px] gap-2">
        {REGION_IDS.map((r) => (
          <div key={r} className="grid grid-cols-[6.5rem_repeat(12,minmax(0,1fr))] items-end gap-1">
            <span className="self-center text-[12px] font-medium">{REGIONS[r].short}</span>
            {REGIONS[r].seasonality.map((f, i) => (
              <span key={i} className="flex flex-col items-center gap-0.5" title={`${MONTHS[i]}: ${Math.round(f * 100)}`}>
                <span className={cx('w-full rounded-sm', f >= 1.05 ? 'bg-brand' : f <= 0.9 ? 'bg-line-strong' : 'bg-brand/45')} style={{ height: `${Math.round((f - 0.6) * 60)}px` }} />
                <span className="tabular text-[10px] text-muted">{Math.round(f * 100)}</span>
              </span>
            ))}
          </div>
        ))}
        <div className="grid grid-cols-[6.5rem_repeat(12,minmax(0,1fr))] gap-1 border-t border-line pt-1">
          <span />
          {MONTHS.map((m) => (
            <span key={m} className="text-center text-[11px] text-muted">
              {m}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── 3. buy ──────────────────────────────────────────────────
function BuyLesson() {
  const s0 = useMemo(() => createInitialState(2027, 'SIM'), []);
  const offers = Object.values(VENDORS)
    .filter((v) => v.prices.BRASS !== undefined)
    .map((v) => ({ v, e: landedEstimate(s0, v.id, 'BRASS', 2000, 'KOCHI') }));

  return (
    <div className="space-y-5">
      <LessonHead id="buy" />
      <KeyIdea>
        Order again when the parts you have <b>plus the parts already on the way</b> will not last until a new delivery can arrive. Compare suppliers on <b>landed cost</b> – what a usable part really costs in your warehouse – not on the price they quote.
      </KeyIdea>
      <RopCalc cost={(id) => Math.round(offers.find((o) => o.v.id === id)?.e.effective ?? 0)} />
      <Section title="Brass cores for Kochi, 2,000 pieces – what the quotes really cost">
        <TableBox>
          <table className={tbl}>
            <thead className="bg-subtle text-[12px] text-muted">
              <tr>
                <th className={thc}>Supplier</th>
                <th className={thn}>Quoted</th>
                <th className={thn}>Landed</th>
                <th className={thn}>After rejects</th>
                <th className={thn}>Lead time</th>
                <th className={thc}>Watch out</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {offers.map(({ v, e }) => (
                <tr key={v.id}>
                  <td className={tdc}>
                    <div className="font-medium">{v.name}</div>
                    <div className="text-[11px] text-muted">
                      {v.country} · {v.termsLabel}
                    </div>
                  </td>
                  <td className={tdn}>
                    {inr(e.priceINR)}
                    {v.currency !== 'INR' && <div className="text-[11px] text-muted">{money(v.prices.BRASS ?? 0, v.currency)}</div>}
                  </td>
                  <td className={tdn}>{inr(e.landed)}</td>
                  <td className={cx(tdn, 'font-semibold')}>{inr(e.effective)}</td>
                  <td className={tdn}>
                    {e.leadMin}–{e.leadMax} d
                  </td>
                  <td className={cx(tdc, 'text-[12px] text-muted')}>
                    {!v.gstValid ? 'GSTIN suspended – GST cannot be claimed back' : !v.vetted ? `Not vetted – ${pct(v.defectRate, 0)} rejects, ${pct(v.advancePct, 0)} paid in advance` : v.type === 'import' ? 'Long lead time, customs duty, freight swings, currency risk' : v.msme ? 'MSME – pay within 45 days' : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableBox>
        <p className="mt-2 text-[13px] leading-relaxed text-ink">
          Landed cost = price + freight + customs duty + the bank’s currency margin (+ GST you cannot recover). “After rejects” adds the parts you will throw away. A cheaper import also means more stock on the water, cash paid earlier, and a longer wait if something goes wrong.
        </p>
      </Section>
      <Section title="Three-way match: why some invoices are blocked">
        <ol className="flex flex-col gap-1.5 sm:flex-row sm:items-stretch">
          {[
            ['Purchase order', 'ME21N', 'Price and quantity agreed'],
            ['Goods receipt', 'MIGO', 'Quantity that arrived and passed inspection'],
            ['Supplier invoice', 'MIRO', 'Must match both – or it is blocked for payment'],
          ].map(([t, c, d], i) => (
            <li key={t} className="flex items-stretch gap-1.5 sm:flex-1">
              <div className="flex-1 rounded-md border border-line bg-subtle px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                  {t} <TCode>{c}</TCode>
                </div>
                <div className="mt-0.5 text-[12px] leading-snug text-muted">{d}</div>
              </div>
              {i < 2 && <span className="hidden self-center text-muted sm:block">→</span>}
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[13px] leading-relaxed text-ink">
          When an invoice asks for more than the order allows, ask a vetted supplier for a <b>credit memo</b>. Accept the higher amount only if the supplier refuses and you agree it is fair. A blocked invoice is not paid, so keep an eye on MSME due dates.
        </p>
      </Section>
      <Where items={[['Materials › Stock & reorder points', 'MMBE'], ['Vendor comparison'], ['Create purchase order', 'ME21N'], ['Invoice verification', 'MIRO']]} />
      <QuickCheck q={quickChecks().buy} />
    </div>
  );
}

function RopCalc({ cost: costOf }: { cost: (vendorId: string) => number }) {
  const presets = [
    { label: 'Brass cores from Deccan', use: 145, lead: VENDORS.V100.leadMax, safety: 3, lot: 2000, cost: costOf('V100') },
    { label: 'Brass cores from Rotterdam', use: 145, lead: VENDORS.V200.leadMax, safety: 5, lot: 4000, cost: costOf('V200') },
  ];
  const [use, setUse] = useState(presets[0].use);
  const [lead, setLead] = useState(presets[0].lead);
  const [safety, setSafety] = useState(presets[0].safety);
  const [lot, setLot] = useState(presets[0].lot);
  const [cost, setCost] = useState(presets[0].cost);
  const rop = use * (lead + safety);
  const avg = use * safety + lot / 2;

  return (
    <TryIt title="Reorder point calculator">
      <div className="mb-3 flex flex-wrap gap-1.5">
        {presets.map((p) => (
          <button
            key={p.label}
            onClick={() => {
              setUse(p.use);
              setLead(p.lead);
              setSafety(p.safety);
              setLot(p.lot);
              setCost(p.cost);
            }}
            className={cx('rounded-full border px-2.5 py-1 text-[12px]', lead === p.lead && lot === p.lot ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink-2 hover:border-brand/40')}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
        <Slider label="Parts used per day" value={use} min={20} max={300} step={5} onChange={setUse} />
        <Slider label="Supplier lead time (use the longest)" value={lead} min={2} max={40} onChange={setLead} show={`${lead} days`} />
        <Slider label="Safety stock" value={safety} min={0} max={10} onChange={setSafety} show={`${safety} days`} />
        <Slider label="Order quantity (lot size)" value={lot} min={100} max={8000} step={100} onChange={setLot} />
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <Out label="Reorder point" value={num(rop)} sub={`order when stock + on order ≤ ${num(rop)}`} />
        <Out label="Average stock" value={num(avg)} sub={`≈ ${num(avg / use, 1)} days of use`} />
        <Out label="Cash tied up on average" value={inrShort(avg * cost)} sub={`at about ${inr(cost)} a part`} />
      </div>
      <p className="mt-2 text-[12px] text-muted">
        Reorder point = daily use × (lead time + safety days). Average stock ≈ safety stock + half a lot. Switch between the two suppliers: the import is cheaper per part but needs a far higher reorder point and ties up more cash.
      </p>
    </TryIt>
  );
}

// ── 4. sell ─────────────────────────────────────────────────
function SellLesson() {
  return (
    <div className="space-y-5">
      <LessonHead id="sell" />
      <KeyIdea>
        Four settings decide how much customers order and how quickly they pay: <b>price</b>, <b>payment terms</b>, <b>credit limit</b> and <b>delivery priority</b>. Each trades volume against margin, cash or risk – and none of them helps if the goods are not there on time.
      </KeyIdea>
      <PriceWhatIf />
      <Section title="Payment terms you can offer">
        <TableBox>
          <table className={tbl}>
            <thead className="bg-subtle text-[12px] text-muted">
              <tr>
                <th className={thc}>Market</th>
                <th className={thc}>Terms</th>
                <th className={thn}>Days to pay</th>
                <th className={thn}>Demand</th>
                <th className={thc}>Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {REGION_IDS.flatMap((r) =>
                REGIONS[r].terms.map((t, i) => (
                  <tr key={r + t.id}>
                    <td className={tdc}>{i === 0 ? REGIONS[r].short : ''}</td>
                    <td className={tdc}>
                      {t.label}
                      {t.id === REGIONS[r].defaultTerm && (
                        <Badge tone="neutral" className="ml-1.5">
                          start
                        </Badge>
                      )}
                    </td>
                    <td className={tdn}>{t.days}</td>
                    <td className={tdn}>{t.demandFactor === 1 ? '—' : `${t.demandFactor > 1 ? '+' : '−'}${Math.round(Math.abs(t.demandFactor - 1) * 100)} %`}</td>
                    <td className={cx(tdc, 'text-[12px] text-muted')}>{t.note}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </TableBox>
      </Section>
      <Section title="Credit limits and late deliveries">
        <TableBox>
          <table className={tbl}>
            <thead className="bg-subtle text-[12px] text-muted">
              <tr>
                <th className={thc}>Customer</th>
                <th className={thn}>Credit limit at the start</th>
                <th className={thn}>Penalty per day late</th>
                <th className={thn}>Penalty cap</th>
                <th className={thn}>Cancelled after</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {REGION_IDS.map((r) => (
                <tr key={r}>
                  <td className={tdc}>
                    {REGIONS[r].customer}
                    <div className="text-[11px] text-muted">{REGIONS[r].short}</div>
                  </td>
                  <td className={tdn}>{inrShort(CREDIT_LIMITS[r])}</td>
                  <td className={tdn}>{pct(REGIONS[r].ldPerDay, 1)}</td>
                  <td className={tdn}>{pct(REGIONS[r].ldCap, 1)}</td>
                  <td className={tdn}>{REGIONS[r].cancelAfter} days late</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableBox>
        <p className="mt-2 text-[13px] leading-relaxed text-ink">
          A customer’s <b>credit exposure</b> is its unpaid invoices plus its open orders. A new order that would take it above the limit is <b>blocked</b> and does not ship until the customer pays, you raise the limit or you release the order. Growth, higher prices and longer terms all raise exposure, so review the limits when you change them – but a customer who pays late is a reason to hold the limit, not raise it.
        </p>
      </Section>
      <Watch>On time in full (OTIF) counts an order only if every unit ships by the promised date. When stock is short, the delivery-priority rule decides who waits – choose it deliberately rather than leaving it to chance.</Watch>
      <Where items={[['Sales › Pricing & demand'], ['Payment terms & delivery rules'], ['Credit management', 'UKM_BP'], ['Open orders', 'VA05']]} />
      <QuickCheck q={quickChecks().sell} />
    </div>
  );
}

function PriceWhatIf() {
  const [r, setR] = useState<RegionId>('IN');
  const [p, setP] = useState<ProductId>('VALVE');
  const [idx, setIdx] = useState(1.05);
  const g = REGIONS[r];
  const base = unitContribution(r, p);
  const units0 = g.baseDemand[p];
  const units1 = units0 * Math.pow(idx, -g.elasticity);
  const price1 = base.price * idx;
  const c0 = units0 * base.contribution;
  const c1 = units1 * (price1 - base.parts - base.freight);

  return (
    <TryIt title="What does a price change do?">
      <div className="mb-3 flex flex-wrap gap-1.5">
        {REGION_IDS.map((x) => (
          <button key={x} onClick={() => setR(x)} className={cx('rounded-full border px-2.5 py-1 text-[12px]', r === x ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink-2 hover:border-brand/40')}>
            {REGIONS[x].short} · elasticity {REGIONS[x].elasticity}
          </button>
        ))}
        <span className="mx-1 w-px bg-line" />
        {PRODUCT_IDS.map((x) => (
          <button key={x} onClick={() => setP(x)} className={cx('rounded-full border px-2.5 py-1 text-[12px]', p === x ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink-2 hover:border-brand/40')}>
            {PRODUCTS[x].short}
          </button>
        ))}
      </div>
      <Slider label="Price against list" value={idx} min={0.85} max={1.2} step={0.025} onChange={setIdx} show={`${idx >= 1 ? '+' : ''}${(Math.round((idx - 1) * 1000) / 10).toFixed(1)} %  (${money(g.listPrice[p] * idx, g.currency)})`} />
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <Out label="Units ordered per day" value={num(units1, 1)} sub={`was ${num(units0, 1)} (${pct(units1 / units0 - 1, 1)})`} />
        <Out label="Sales per day" value={inrShort(units1 * price1)} sub={`was ${inrShort(units0 * base.price)} (${pct((units1 * price1) / (units0 * base.price) - 1, 1)})`} />
        <Out label="Contribution per day" value={inrShort(c1)} sub={`was ${inrShort(c0)} (${pct(c1 / c0 - 1, 1)})`} tone={c1 >= c0 ? 'good' : 'bad'} />
      </div>
      <p className="mt-2 text-[12px] text-muted">
        Units change with price to the power of −elasticity. Where customers are less sensitive (low elasticity) a rise earns more; where they are sensitive it mostly loses volume – though fewer units can still help when a plant is overloaded. A rival’s price move shifts the whole curve.
      </p>
    </TryIt>
  );
}

// ── 5. cash ─────────────────────────────────────────────────
function CashLesson() {
  const s0 = useMemo(() => createInitialState(2027, 'SIM'), []);
  const odRate = REPO_RATE + OD_SPREAD;
  const disc = [VENDORS.V100, VENDORS.V110].map((v) => {
    const d = v.cashDiscount ?? { pct: 0, days: 0 };

    return { v, d, annual: (d.pct / (1 - d.pct)) * (365 / (v.netDays - d.days)) };
  });

  return (
    <div className="space-y-5">
      <LessonHead id="cash" />
      <KeyIdea>
        Profit is not cash. You pay for parts and wages long before customers pay you. The <b>cash conversion cycle</b> measures that gap in days; the <b>bank limit</b> decides how big a gap you can survive. Companies that grow fast often run out of cash while making a profit – that is how Malabar’s last year went.
      </KeyIdea>
      <Section title="One export valve, from order to cash">
        <Timeline />
      </Section>
      <CccCalc />
      <Section title="The bank limit">
        <div className="grid gap-2 sm:grid-cols-3">
          <Out label="Cash credit sanctioned" value={inrShort(OD_LIMIT)} sub={`interest about ${pct(odRate, 1)} a year (repo + ${pct(OD_SPREAD, 0)})`} />
          <Out label="Usable on day 1 (drawing power)" value={inrShort(s0.market.drawingPower)} sub="75 % of paid stock + 60 % of receivables under 90 days" />
          <Out label="Above the usable limit" value={`+${pct(OD_PENAL, 0)} penal interest`} sub="suppliers go unpaid and the board deducts heavily" tone="bad" />
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-ink">
          Going below ₹0 is allowed – that is what the cash credit is for – but every day in the overdraft costs interest and a little of the liquidity score, and every day above the usable limit costs five times as much. Drawing power is recalculated from the month-end stock statement, so old receivables and unpaid-for stock shrink it.
        </p>
      </Section>
      <Section title="Paying suppliers at the right time">
        <ul className="space-y-2">
          {disc.map(({ v, d, annual }) => (
            <li key={v.id} className="rounded-md border border-line px-3 py-2 text-[13px] leading-snug">
              <b className="font-semibold">{v.name}</b> – {v.termsLabel}. Paying within {d.days} days instead of {v.netDays} saves {pct(d.pct, 1)} – like earning about <b>{pct(annual, 0)} a year</b> on the money, against a {pct(odRate, 1)} overdraft. Take it while you are inside the bank limit. The discount is booked below operating profit, next to interest.
            </li>
          ))}
          <li className="rounded-md border border-line px-3 py-2 text-[13px] leading-snug">
            <b className="font-semibold">MSME suppliers</b> must be paid within 45 days. After that the law adds interest at {MSME_MULTIPLE} × the RBI Bank Rate ({pct(MSME_MULTIPLE * BANK_RATE, 2)}), compounded monthly; the unpaid amount is disallowed for tax, and the board deducts liquidity points.
          </li>
          <li className="rounded-md border border-line px-3 py-2 text-[13px] leading-snug">
            <b className="font-semibold">GST</b> is paid on the 20th of each month: the 18 % you charged Indian customers minus the GST on your purchases. Exports carry no GST, so credit builds up – claim it back as a refund. Keep cash for the 20th.
          </li>
        </ul>
      </Section>
      <Where items={[['Finance › Cash flow', 'F110'], ['AR / AP aging'], ['GST']]} />
      <QuickCheck q={quickChecks().cash} />
    </div>
  );
}

function Timeline() {
  const steps: [number, string, string, 'out' | 'in' | 'none'][] = [
    [0, 'Order parts', 'Purchase order to Deccan', 'none'],
    [6, 'Parts arrive', 'Stock up; invoice follows', 'none'],
    [9, 'Valve built', 'Wages paid every day', 'out'],
    [11, 'Shipped & invoiced', 'Germany, Net 60', 'none'],
    [36, 'Supplier paid', 'Net 30 from invoice', 'out'],
    [71, 'Customer pays', '€ converted to ₹', 'in'],
  ];
  const max = 75;

  return (
    <div className="rounded-lg border border-line p-4">
      <div className="relative mx-2 mb-2 mt-8 h-2 rounded-full bg-line">
        <div className="absolute inset-y-0 rounded-full bg-bad/50" style={{ left: `${(36 / max) * 100}%`, width: `${((71 - 36) / max) * 100}%` }} />
        {steps.map(([d, t, , k]) => (
          <span key={t} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${(d / max) * 100}%` }}>
            <span className={cx('block h-3.5 w-3.5 rounded-full border-2 border-surface', k === 'in' ? 'bg-good' : k === 'out' ? 'bg-bad' : 'bg-muted')} />
            {[0, 11, 36, 71].includes(d) && <span className="tabular absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold text-muted">day {d}</span>}
          </span>
        ))}
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {steps.map(([d, t, sub, k]) => (
          <li key={t} className="text-[12px] leading-snug">
            <span className={cx('font-semibold', k === 'in' ? 'text-good' : k === 'out' ? 'text-bad' : 'text-ink')}>{t}</span>
            <span className="block text-muted">
              Day {d} · {sub}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[13px] leading-relaxed text-ink">
        The red stretch – about five weeks between paying for the parts and being paid for the valve – has to be financed from cash or the bank. Multiply it by hundreds of valves a week and you see why working capital matters.
      </p>
    </div>
  );
}

function CccCalc() {
  const [dio, setDio] = useState(25);
  const [dso, setDso] = useState(50);
  const [dpo, setDpo] = useState(25);
  const ccc = dio + dso - dpo;
  const pts = scoreQuarter(0.18, 0.98, 0, 0, 0, ccc).parts.efficiency;

  return (
    <TryIt title="Cash conversion cycle">
      <div className="grid gap-x-5 gap-y-3 sm:grid-cols-3">
        <Slider label="Inventory days (DIO)" value={dio} min={5} max={80} onChange={setDio} show={`${dio} days`} />
        <Slider label="Receivable days (DSO)" value={dso} min={0} max={100} onChange={setDso} show={`${dso} days`} />
        <Slider label="Payable days (DPO)" value={dpo} min={0} max={60} onChange={setDpo} show={`${dpo} days`} />
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Out label="Cash conversion cycle" value={`${ccc} days`} sub={`${dio} + ${dso} − ${dpo}`} />
        <Out label="Working-capital points" value={`${pts} / 15`} sub="full marks at 45 days or less, none at 120" tone={pts >= 12 ? 'good' : pts <= 5 ? 'bad' : undefined} />
      </div>
      <p className="mt-2 text-[12px] text-muted">
        Inventory days: how long stock waits before it is sold. Receivable days: how long customers take to pay. Payable days: how long you take to pay suppliers. Less stock, faster collections and using the supplier’s full credit period all shorten the cycle – paying an MSME late does not count as a good idea.
      </p>
    </TryIt>
  );
}

// ── 6. fx & books ───────────────────────────────────────────
function FxLesson() {
  const eur = 60_000;
  const spot = FX_OPEN.EUR;
  const fwd = spot * (1 + (FWD_PREMIUM.EUR * 60) / 365);
  const entries: [string, string, string, string][] = [
    ['Purchase order', 'ME21N', 'No entry – a promise, not yet a transaction', ''],
    ['Goods receipt: 100 brass cores', 'MIGO', 'Raw-material stock ₹42,000', 'GR/IR clearing ₹42,000'],
    ['Supplier invoice', 'MIRO', 'GR/IR clearing ₹42,000 · GST input credit ₹7,560', 'Supplier (Deccan) ₹49,560'],
    ['Payment run', 'F110', 'Supplier (Deccan) ₹49,560', 'Bank'],
    ['Production', 'CO01', 'Work in progress, then finished goods', 'Raw-material stock · wages'],
    ['Goods issue to the customer', 'VL02N', 'Cost of goods sold', 'Finished goods'],
    ['Invoice: one valve to India', 'VF01', 'Customer ₹2,537', 'Revenue ₹2,150 · GST output ₹387'],
    ['Customer payment', 'F-28', 'Bank ₹2,537', 'Customer ₹2,537'],
  ];

  return (
    <div className="space-y-5">
      <LessonHead id="fx" />
      <KeyIdea>
        Almost half of Malabar’s sales are invoiced in euros and dollars. The rupee value of those invoices moves every day until the customer pays. And every step of every order – buying, building, selling, paying – posts a journal entry, so the books always show what your decisions did.
      </KeyIdea>
      <Section title="Currency exposure and forward contracts">
        <div className="grid gap-2 sm:grid-cols-3">
          <Out label={`€${num(eur)} due in 60 days, at today’s rate`} value={inrShort(eur * spot)} sub={`spot ${spot.toFixed(2)}`} />
          <Out label="If the euro falls 3 % before payment" value={inrShort(eur * spot * 0.97)} sub={`${inrShort(-eur * spot * 0.03)} loss`} tone="bad" />
          <Out label="With a 60-day forward" value={inrShort(eur * fwd)} sub={`fixed at ${fwd.toFixed(2)}, whatever happens`} tone="good" />
        </div>
        <ul className="mt-3 space-y-1.5 text-[13px] leading-relaxed text-ink">
          <li>• The exchange rate on the invoice date sets the rupee revenue. Any change between invoice and payment is an <b>FX gain or loss</b>, shown below operating profit.</li>
          <li>• A <b>forward</b> fixes the rate for a future date. The rupee earns more interest than the euro, so euros sold forward fetch a little more – about {pct(FWD_PREMIUM.EUR, 0)} a year. You give up any gain if the euro rises.</li>
          <li>• Under Indian rules (FEMA) a forward needs a real exposure behind it – an invoice or a confirmed order. An <b>EEFC account</b> lets you keep dollars or euros to pay import suppliers without converting twice.</li>
        </ul>
      </Section>
      <Section title="The journal entries behind one order">
        <TableBox>
          <table className={tbl}>
            <thead className="bg-subtle text-[12px] text-muted">
              <tr>
                <th className={thc}>Step</th>
                <th className={thc}>Debit</th>
                <th className={thc}>Credit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {entries.map(([step, code, dr, cr]) => (
                <tr key={step}>
                  <td className={tdc}>
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      {step} <TCode>{code}</TCode>
                    </span>
                  </td>
                  <td className={cx(tdc, 'text-[12px]')}>{dr}</td>
                  <td className={cx(tdc, 'text-[12px]')}>{cr}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableBox>
        <p className="mt-2 text-[12px] text-muted">Deccan is in Maharashtra and Kochi in Kerala, so the purchase carries 18 % IGST, which you claim back. Click any order number in the cockpit to see its full document flow and journal entries.</p>
      </Section>
      <Section title="Closing the quarter – four steps you run yourself">
        <ol className="grid gap-2 sm:grid-cols-2">
          {CLOSE_STEPS.map((c, i) => (
            <li key={c.id} className="flex gap-2.5 rounded-md border border-line px-3 py-2">
              <span className="tabular grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-soft text-[12px] font-semibold text-brand">{i + 1}</span>
              <span>
                <span className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold">
                  {c.title} <TCode>{c.tcode}</TCode>
                </span>
                <span className="block text-[12px] leading-snug text-muted">{c.what}</span>
              </span>
            </li>
          ))}
        </ol>
      </Section>
      <Where items={[['Treasury & FX › FX exposure and forwards', 'FTR_CREATE'], ['Finance › Journal'], ['Closing cockpit at each quarter end']]} />
      <QuickCheck q={quickChecks().fx} />
    </div>
  );
}

// ── 7. score ────────────────────────────────────────────────
const TRADE_OFFS: [string, string, string, string, string][] = [
  ['Hold more finished stock', '− holding cost', '+ fewer late orders', '− cash tied up', '− more inventory days'],
  ['Order parts in bigger lots', '+ fewer freight charges', '+ fewer stock-outs', '− cash tied up', '− more inventory days'],
  ['Switch to cheaper imported parts', '+ lower landed cost', '− long, uncertain lead times', '− advances, more stock', '− more inventory days'],
  ['Offer longer payment terms', '+ more orders', '–', '− cash arrives later', '− more receivable days'],
  ['Raise a credit limit', '+ orders not blocked', '+ fewer late orders', '− more at risk if the customer fails', '− more receivable days'],
  ['Run overtime in a peak', '− double wages', '+ orders on time', '–', '–'],
  ['Leave a plant without released work', '− idle wages', '− late orders later', '–', '–'],
  ['Pay MSME suppliers late', '–', '–', '− interest and lost points', '± a few payable days, not worth it'],
];

function ScoreLesson() {
  return (
    <div className="space-y-5">
      <LessonHead id="score" />
      <KeyIdea>
        Every quarter the board gives a score out of 100 from four parts. Your year’s result is the average of the four quarters: <b>A</b> from 80, <b>B</b> from 65, <b>C</b> from 50, <b>D</b> from 35. A balanced quarter beats one brilliant number and three poor ones.
      </KeyIdea>
      <div className="grid gap-3 sm:grid-cols-2">
        {BOARD_TARGETS.map((t) => (
          <div key={t.title} className="rounded-lg border border-line p-3">
            <div className="flex items-baseline justify-between">
              <span className="font-semibold">{t.title}</span>
              <span className="tabular text-lg font-light text-brand">{t.weight}</span>
            </div>
            <p className="mt-1 text-[13px] text-muted">{t.text}</p>
          </div>
        ))}
      </div>
      <ScoreCalc />
      <Section title="Every decision moves more than one part of the score">
        <TableBox>
          <table className={tbl}>
            <thead className="bg-subtle text-[12px] text-muted">
              <tr>
                <th className={thc}>Decision</th>
                <th className={thc}>Profit</th>
                <th className={thc}>Service</th>
                <th className={thc}>Liquidity</th>
                <th className={thc}>Working capital</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {TRADE_OFFS.map(([d, ...cells]) => (
                <tr key={d}>
                  <td className={cx(tdc, 'font-medium')}>{d}</td>
                  {cells.map((c, i) => (
                    <td key={i} className={cx(tdc, 'text-[12px]', c.startsWith('+') ? 'text-good' : c.startsWith('−') ? 'text-bad' : 'text-muted')}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableBox>
      </Section>
      <Section title="Habits of players who earn an A">
        <ol className="grid gap-2 sm:grid-cols-2">
          {[
            'Keep both plants three to six days ahead with released production orders.',
            'Put every part on a reorder point that covers the longest lead time plus a few days of safety.',
            'Clear blocked invoices, pay MSMEs within 45 days, and take cash discounts while you are inside the bank limit.',
            'Check late orders and credit blocks every few days; raise limits for customers who pay on time.',
            'Answer every message before its deadline – the clock stops for them.',
            'Change one setting at a time and watch it for a week. The Decision log records what you did.',
            'Look ahead: build before known peaks and holidays, and read the managing director’s memo after each review.',
            'Close the quarter yourself and read the debrief – it names what cost you points.',
          ].map((t, i) => (
            <li key={i} className="flex gap-2.5 rounded-md border border-line px-3 py-2 text-[13px] leading-snug">
              <Icon name="check" size={16} className="mt-0.5 shrink-0 text-good" />
              {t}
            </li>
          ))}
        </ol>
      </Section>
      <p className="text-[13px] text-muted">Next comes the knowledge check. After it, the managing director’s briefing introduces the company and your team, and guided mode (if it is on) walks you through the first quarter step by step.</p>
      <QuickCheck q={quickChecks().score} />
    </div>
  );
}

function ScoreCalc() {
  const [margin, setMargin] = useState(0.12);
  const [otif, setOtif] = useState(0.95);
  const [od, setOd] = useState(5);
  const [over, setOver] = useState(0);
  const [msme, setMsme] = useState(false);
  const [ccc, setCcc] = useState(55);
  const s = scoreQuarter(margin, otif, od, over, msme ? 5000 : 0, ccc);
  const parts: [string, number, number][] = [
    ['Profit', s.parts.profit, 35],
    ['Service', s.parts.service, 30],
    ['Liquidity', s.parts.liquidity, 20],
    ['Working capital', s.parts.efficiency, 15],
  ];

  return (
    <TryIt title="Score a quarter">
      <div className="grid gap-x-5 gap-y-3 sm:grid-cols-3">
        <Slider label="Operating margin" value={margin} min={0} max={0.25} step={0.005} onChange={setMargin} show={pct(margin, 1)} />
        <Slider label="On time in full (OTIF)" value={otif} min={0.6} max={1} step={0.005} onChange={setOtif} show={pct(otif, 1)} />
        <Slider label="Cash conversion cycle" value={ccc} min={20} max={140} onChange={setCcc} show={`${ccc} days`} />
        <Slider label="Days in the overdraft" value={od} min={0} max={60} onChange={setOd} show={`${od} days`} />
        <Slider label="Days over the usable limit" value={over} min={0} max={15} onChange={setOver} show={`${over} days`} />
        <label className="flex items-center gap-2 self-end pb-1 text-[13px]">
          <input type="checkbox" checked={msme} onChange={(e) => setMsme(e.target.checked)} className="h-4 w-4 accent-brand" />
          An MSME supplier was paid late
        </label>
      </div>
      <div className="mt-4 grid items-center gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <div className="space-y-2">
          {parts.map(([t, v, m]) => (
            <div key={t}>
              <div className="flex justify-between text-[12px]">
                <span className="text-ink-2">{t}</span>
                <span className="tabular font-semibold">
                  {v} / {m}
                </span>
              </div>
              <div className="mt-0.5 h-1.5 rounded-full bg-line">
                <div className="h-1.5 rounded-full bg-brand transition-all" style={{ width: `${(v / m) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-lg bg-surface px-3 py-3 text-center ring-1 ring-inset ring-line">
          <div className="tabular text-[34px] font-light leading-none">{s.score}</div>
          <div className="text-[12px] text-muted">of 100</div>
          <div className={cx('mt-1 text-[15px] font-semibold', s.grade === 'A' ? 'text-good' : s.grade === 'B' ? 'text-brand' : 'text-warn-ink')}>Grade {s.grade}</div>
        </div>
      </div>
    </TryIt>
  );
}

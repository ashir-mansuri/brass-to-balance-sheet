// Guided mode: the step-by-step guide for the first quarter, plus the
// situation-triggered indirect hints ("your team asks").
import { useEffect, useState } from 'react';
import { CHAPTERS, GUIDE, type GuideStep } from '../../data/guide';
import { MD, TEAM, type Person } from '../../data/story';
import { activeHints, type CoachHint } from '../../engine/coach';
import type { ModuleId } from '../../engine/types';
import { requestNav } from '../../hooks/guideNav';
import { useSim } from '../../hooks/useSimulation';
import { Avatar } from '../Briefing';
import { Icon } from '../icons';
import { Badge, Button, cx, Modal, Progress } from '../ui';
import { MODULES } from './ModuleNav';

const PEOPLE: Person[] = [MD, ...TEAM];
export const person = (id: string) => PEOPLE.find((p) => p.id === id) ?? MD;

export function GuidePanel({ onGo }: { onGo: (m: ModuleId) => void }) {
  const { state, dispatch } = useSim();
  const [collapsed, setCollapsed] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [viewId, setViewId] = useState<string | null>(null);
  const skipped = state.tutorial.skipped ?? [];
  const isDone = (g: GuideStep) => g.done(state) || skipped.includes(g.id);
  const doneFlags = GUIDE.map(isDone);
  const n = doneFlags.filter(Boolean).length;
  const currentIdx = GUIDE.findIndex((_, i) => !doneFlags[i]);
  const current = currentIdx >= 0 ? GUIDE[currentIdx] : null;
  // follow the student's progress unless they are browsing another step
  useEffect(() => setViewId(null), [current?.id]);

  if (!state.tutorial.enabled) return null;
  const view = GUIDE.find((g) => g.id === viewId) ?? current;
  const hints = activeHints(state).slice(0, 3);

  const show = (nav: GuideStep['nav']) => {
    onGo(nav.module);
    requestNav(nav);
  };

  return (
    <section className="mb-4 rounded-lg border border-brand/30 bg-surface shadow-sm" aria-label="Step-by-step guide">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
            <Icon name="flag" />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold">
              Step-by-step guide · {n}/{GUIDE.length} done
            </div>
            <div className="truncate text-xs text-muted">{current ? `Chapter ${current.chapter} of ${CHAPTERS.length}: ${CHAPTERS[current.chapter - 1]} · next: ${current.title}` : 'Guide complete – you know the cockpit. Hints still appear when something needs attention.'}</div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <div className="mr-1 hidden w-28 sm:block">
            <Progress value={n / GUIDE.length} />
          </div>
          <button onClick={() => setShowAll(!showAll)} className="h-9 shrink-0 whitespace-nowrap rounded-md px-2 text-xs font-medium text-brand hover:bg-brand-soft">
            {showAll ? 'Hide all steps' : 'All steps'}
          </button>
          <button onClick={() => setCollapsed(!collapsed)} className="h-9 shrink-0 whitespace-nowrap rounded-md px-2 text-xs font-medium text-brand hover:bg-brand-soft">
            {collapsed ? 'Expand' : 'Minimise'}
          </button>
          <button onClick={() => dispatch({ type: 'TUTORIAL', enabled: false })} className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-muted hover:bg-canvas" aria-label="Turn off the guide" title="Turn off the guide (switch it on again from the top bar)">
            <Icon name="x" size={16} />
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="grid gap-4 border-t border-line px-4 py-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          {view ? (
            <StepCard
              step={view}
              done={isDone(view)}
              skipped={skipped.includes(view.id)}
              isCurrent={view.id === current?.id}
              index={GUIDE.indexOf(view)}
              onShow={() => show(view.nav)}
              onPrev={GUIDE.indexOf(view) > 0 ? () => setViewId(GUIDE[GUIDE.indexOf(view) - 1].id) : undefined}
              onNext={GUIDE.indexOf(view) < GUIDE.length - 1 ? () => setViewId(GUIDE[GUIDE.indexOf(view) + 1].id) : undefined}
              onBack={view.id !== current?.id && current ? () => setViewId(null) : undefined}
              onSkip={() => dispatch({ type: 'GUIDE_SKIP', id: view.id, skip: !skipped.includes(view.id) })}
            />
          ) : (
            <div className="rounded-lg border border-good/30 bg-good/5 p-4 text-sm">
              <div className="flex items-center gap-2 font-semibold text-good">
                <Icon name="check" /> All {GUIDE.length} steps done
              </div>
              <p className="mt-1 text-muted">You have used every part of the cockpit. Keep an eye on the hints under Help (the ? at the top) – they appear when the situation needs you. You can switch the guide off in the same menu.</p>
            </div>
          )}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-muted">Your team asks</span>
              {hints.length > 0 && <span className="text-[12px] text-muted">questions first – clues if you need them</span>}
            </div>
            {hints.length ? (
              <div className="space-y-2">
                {hints.map((h) => (
                  <HintCard key={h.id} hint={h} onGo={onGo} compact />
                ))}
              </div>
            ) : (
              <p className="rounded-md border border-dashed border-line px-3 py-3 text-[13px] text-muted">Nothing urgent right now. Questions from your team will appear here when the situation needs you.</p>
            )}
          </div>
        </div>
      )}

      {showAll && (
        <div className="border-t border-line px-4 py-3">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            {CHAPTERS.map((ch, ci) => (
              <div key={ch}>
                <div className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-muted">
                  {ci + 1}. {ch}
                </div>
                <ol className="space-y-1">
                  {GUIDE.filter((g) => g.chapter === ci + 1).map((g) => {
                    const i = GUIDE.indexOf(g);

                    return (
                      <li key={g.id}>
                        <button
                          onClick={() => {
                            setViewId(g.id);
                            setCollapsed(false);
                          }}
                          className={cx('flex w-full items-start gap-2 rounded px-1.5 py-1 text-left text-[12px] hover:bg-canvas', view?.id === g.id && 'bg-brand-soft')}
                        >
                          <span className={cx('mt-px grid h-4 w-4 shrink-0 place-items-center rounded-full text-[10px] font-bold', doneFlags[i] ? 'bg-good-strong text-white' : i === currentIdx ? 'bg-brand text-white' : 'bg-line-soft text-muted')}>
                            {doneFlags[i] ? <Icon name="check" size={10} /> : i + 1}
                          </span>
                          <span className={cx(doneFlags[i] && 'text-muted', skipped.includes(g.id) && 'line-through')}>{g.title}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function StepCard({
  step, done, skipped, isCurrent, index, onShow, onPrev, onNext, onBack, onSkip,
}: {
  step: GuideStep; done: boolean; skipped: boolean; isCurrent: boolean; index: number;
  onShow: () => void; onPrev?: () => void; onNext?: () => void; onBack?: () => void; onSkip: () => void;
}) {
  const p = person(step.who);
  const mod = MODULES.find((m) => m.id === step.nav.module);

  return (
    <article className={cx('rounded-lg border p-4', isCurrent ? 'border-brand/40 bg-brand-soft/30' : 'border-line')}>
      <div className="flex items-start gap-3">
        <Avatar p={p} size={40} />
        <div className="min-w-0 flex-1">
          <div className="text-[12px] text-muted">
            Step {index + 1} of {GUIDE.length} · Chapter {step.chapter}: {CHAPTERS[step.chapter - 1]} · <span className="font-medium text-ink">{p.name}</span>, {p.role}
          </div>
          <h3 className="mt-0.5 flex flex-wrap items-center gap-2 text-[16px] font-semibold leading-snug">
            {step.title}
            {done && <Badge tone={skipped ? 'neutral' : 'good'}>{skipped ? 'Skipped' : 'Done'}</Badge>}
          </h3>
          <p className="mt-1 text-[13px] italic text-ink">“{step.why}”</p>
        </div>
      </div>
      <ol className="mt-3 space-y-1.5">
        {step.steps.map((t, i) => (
          <li key={i} className="flex gap-2 text-[13px] leading-snug">
            <span className="tabular mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full bg-surface text-[12px] font-semibold text-brand ring-1 ring-brand/30">{i + 1}</span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex items-center gap-1.5 text-[12px] text-muted">
        <Icon name={done ? 'check' : 'flag'} size={13} className={done ? 'text-good' : 'text-brand'} />
        <span>
          <b className="font-semibold text-ink">Done when:</b> {step.doneWhen} {done ? '' : '(ticks itself off)'}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" onClick={onShow}>
          Show me in {mod?.code ?? 'the cockpit'} <Icon name="arrowRight" size={14} />
        </Button>
        {onBack && (
          <Button size="sm" variant="ghost" onClick={onBack}>
            Back to my current step
          </Button>
        )}
        <span className="ml-auto flex items-center gap-1">
          <button onClick={onPrev} disabled={!onPrev} className="h-8 rounded px-2 text-[12px] text-muted enabled:hover:bg-canvas disabled:opacity-40" aria-label="Previous step">
            ‹ Prev
          </button>
          <button onClick={onNext} disabled={!onNext} className="h-8 rounded px-2 text-[12px] text-muted enabled:hover:bg-canvas disabled:opacity-40" aria-label="Next step">
            Next ›
          </button>
          {(!done || skipped) && (
            <button onClick={onSkip} className="h-8 rounded px-2 text-[12px] text-muted hover:bg-canvas">
              {skipped ? 'Un-skip' : 'Skip step'}
            </button>
          )}
        </span>
      </div>
    </article>
  );
}

/** One indirect hint: a question first, then a clue, then where to look */
export function HintCard({ hint, onGo, compact }: { hint: CoachHint; onGo: (m: ModuleId) => void; compact?: boolean }) {
  const { dispatch } = useSim();
  const [level, setLevel] = useState(0);
  const p = person(hint.who);
  const mod = MODULES.find((m) => m.id === hint.nav.module);

  return (
    <div className={cx('rounded-md border bg-surface p-3', hint.priority === 1 ? 'border-warn/50' : 'border-line')}>
      <div className="flex items-start gap-2.5">
        <Avatar p={p} size={compact ? 30 : 36} />
        <div className="min-w-0 flex-1">
          <div className="text-[12px] text-muted">
            {p.name} · {p.role}
            {hint.priority === 1 && <span className="ml-1.5 font-semibold text-warn">needs attention</span>}
          </div>
          <p className="mt-0.5 text-[13px] leading-snug text-ink">{hint.ask}</p>
          {level >= 1 && (
            <p className="mt-1.5 rounded bg-canvas px-2 py-1.5 text-[12px] leading-snug text-ink">
              <b className="font-semibold">Clue:</b> {hint.clue}
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
            {level === 0 ? (
              <button
                onClick={() => {
                  setLevel(1);
                  dispatch({ type: 'HINT_CLUE', id: hint.id });
                }}
                className="font-semibold text-brand hover:underline"
              >
                Give me a clue
              </button>
            ) : (
              <button
                onClick={() => {
                  onGo(hint.nav.module);
                  requestNav(hint.nav);
                }}
                className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
              >
                Show me where ({mod?.code}) <Icon name="arrowRight" size={12} />
              </button>
            )}
            <button onClick={() => dispatch({ type: 'HINT_SNOOZE', id: hint.id, days: 7 })} className="text-muted hover:text-ink" title="Hide this question for a week">
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Hints on demand (also when the guide is switched off) */
export function HintsModal({ onClose, onGo }: { onClose: () => void; onGo: (m: ModuleId) => void }) {
  const { state } = useSim();
  const hints = activeHints(state);

  return (
    <Modal
      open
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Icon name="lightbulb" /> Your team asks
        </span>
      }
      footer={
        <Button variant="primary" onClick={onClose}>
          Back to work
        </Button>
      }
    >
      <p className="mb-3 text-[13px] text-muted">These questions appear when the situation needs you. Try to answer them yourself first; open a clue only if you are stuck.</p>
      {hints.length ? (
        <div className="space-y-2">
          {hints.map((h) => (
            <HintCard
              key={h.id}
              hint={h}
              onGo={(m) => {
                onClose();
                onGo(m);
              }}
            />
          ))}
        </div>
      ) : (
        <p className="rounded-md border border-dashed border-line px-3 py-4 text-center text-[13px] text-muted">Nothing needs you right now. Keep the clock running and watch the inbox.</p>
      )}
    </Modal>
  );
}

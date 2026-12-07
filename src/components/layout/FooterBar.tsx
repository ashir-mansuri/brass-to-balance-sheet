// Floating footer toolbar (Fiori style): the quarter and day on the left, the clock actions on the right.
import { useEffect, useRef, useState } from 'react';
import { dayInQuarter, dayNote, quarterLength, quarterOf } from '../../engine/calc';
import { SPEEDS, useSim } from '../../hooks/useSimulation';
import { Icon } from '../icons';
import { cx } from '../ui';

export function FooterBar({ onOpenDebrief, onOpenClosing }: { onOpenDebrief: () => void; onOpenClosing: () => void }) {
  const { state, dispatch, running, setRunning, speed, setSpeed } = useSim();
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const q = quarterOf(state.day || 1);
  const dq = dayInQuarter(state.day);
  const qLen = quarterLength(q);
  const note = dayNote(state.day);
  const blocked = state.finished || state.pendingDebrief !== null || !!state.closing;
  const sp = SPEEDS.find((s) => s.id === speed) ?? SPEEDS[0];
  useEffect(() => {
    if (!menu) return;
    const h = (e: MouseEvent) => !(e.target instanceof Node && ref.current?.contains(e.target)) && setMenu(false);
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('mousedown', h);
    window.addEventListener('keydown', k);

    return () => {
      window.removeEventListener('mousedown', h);
      window.removeEventListener('keydown', k);
    };
  }, [menu]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2 pb-2 sm:px-4 sm:pb-3">
      <div ref={ref} data-guide="pill" className="pointer-events-auto relative mx-auto flex h-[52px] max-w-[1440px] items-center gap-2 rounded-card bg-surface px-2.5 shadow-lift ring-1 ring-line sm:gap-3 sm:px-4">
        <div className="min-w-0 flex-1" title={note ?? undefined}>
          <div className="tabular flex items-baseline gap-2 whitespace-nowrap text-[14px] font-semibold text-ink">
            Q{q} · Day {dq} <span className="font-normal text-muted">of {qLen}</span>
            {note && <span className="hidden truncate text-[13px] font-normal text-warn md:inline">{note}</span>}
          </div>
          <div className="mt-1 h-1 max-w-[16rem] overflow-hidden rounded-full bg-subtle ring-1 ring-inset ring-line" role="progressbar" aria-label="Days of the quarter" aria-valuenow={dq} aria-valuemin={1} aria-valuemax={qLen}>
            <div className="h-full origin-left rounded-full bg-muted transition-transform duration-500" style={{ transform: `scaleX(${dq / qLen})` }} />
          </div>
        </div>

        <button
          onClick={() => setMenu(!menu)}
          aria-haspopup="menu"
          aria-expanded={menu}
          aria-label={`Speed ${sp.label}`}
          className={cx('inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-[14px] font-semibold text-brand-ink transition hover:bg-subtle', menu && 'bg-brand-soft')}
        >
          {sp.label.replace('×', 'x')} <Icon name="chevronDown" size={14} className={cx('transition', menu && 'rotate-180')} />
        </button>

        <button
          data-guide="clock"
          onClick={() => dispatch({ type: 'TICK' })}
          disabled={running || blocked}
          title="Advance one day (→)"
          className="inline-flex h-9 items-center gap-1 rounded-lg border border-line-strong bg-surface px-2.5 text-[14px] font-semibold text-brand-ink transition hover:bg-subtle disabled:opacity-40 sm:px-4"
        >
          <Icon name="next" size={14} /> <span className="hidden sm:inline">Step </span>+1d
        </button>

        {state.closing ? (
          <button data-guide="close" onClick={onOpenClosing} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-[14px] font-semibold text-white transition hover:bg-brand-dark">
            <Icon name="book" size={16} /> Close Q{state.closing.quarter}
          </button>
        ) : state.pendingDebrief !== null ? (
          <button onClick={onOpenDebrief} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-[14px] font-semibold text-white transition hover:bg-brand-dark">
            <Icon name="chart" size={16} /> Q{state.pendingDebrief} debrief
          </button>
        ) : (
          <button
            onClick={() => setRunning(!running)}
            disabled={blocked}
            aria-label={running ? 'Pause' : 'Play'}
            title={`${running ? 'Pause' : 'Play'} (Space)`}
            className="inline-flex h-9 min-w-[5.5rem] items-center justify-center gap-1.5 rounded-lg bg-brand px-4 text-[14px] font-semibold text-white transition hover:bg-brand-dark disabled:opacity-40"
          >
            <Icon name={running ? 'pause' : 'play'} size={15} /> {running ? 'Pause' : 'Play'}
          </button>
        )}

        {menu && (
          <div role="menu" className="pop-in absolute bottom-[calc(100%+8px)] right-2 w-60 rounded-xl bg-surface py-1.5 shadow-lift ring-1 ring-line">
            <div className="px-4 pb-1 pt-1.5 text-[13px] font-semibold text-ink-2">Speed</div>
            {SPEEDS.map((s) => (
              <button
                key={s.id}
                role="menuitemradio"
                aria-checked={speed === s.id}
                onClick={() => {
                  setSpeed(s.id);
                  setMenu(false);
                }}
                className="flex h-10 w-full items-center justify-between px-4 text-left text-[14px] hover:bg-subtle"
              >
                <span>
                  {s.label.replace('×', 'x')} <span className="text-muted">· {(s.ms / 1000).toFixed(s.ms < 1000 ? 2 : 1)} s per day</span>
                </span>
                {speed === s.id && <Icon name="check" size={15} className="text-brand-ink" />}
              </button>
            ))}
            <div className="my-1 border-t border-line" />
            <button
              role="menuitem"
              disabled={running || blocked}
              onClick={() => {
                dispatch({ type: 'TICK', days: 7 });
                setMenu(false);
              }}
              className="flex h-10 w-full items-center gap-2 px-4 text-left text-[14px] hover:bg-subtle disabled:opacity-40"
            >
              <Icon name="ff" size={14} /> Skip 7 days
              <span className="ml-auto text-[12px] text-muted">⇧ →</span>
            </button>
            <p className="px-4 pb-1.5 pt-1 text-[12px] text-muted">Stops early for major events and messages.</p>
          </div>
        )}
      </div>
    </div>
  );
}

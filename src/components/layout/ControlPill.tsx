// Floating control pill (bottom-centre): Play · quarter day · Step +1d · speed menu.
import { useEffect, useRef, useState } from 'react';
import { dayInQuarter, dayNote, quarterLength, quarterOf } from '../../engine/calc';
import { SPEEDS, useSim } from '../../hooks/useSimulation';
import { Icon } from '../icons';
import { APPLE_BLUE } from '../theme';
import { cx } from '../ui';

export function ControlPill({ onOpenDebrief, onOpenClosing }: { onOpenDebrief: () => void; onOpenClosing: () => void }) {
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
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setMenu(false);
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('mousedown', h);
    window.addEventListener('keydown', k);
    return () => {
      window.removeEventListener('mousedown', h);
      window.removeEventListener('keydown', k);
    };
  }, [menu]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-40 flex justify-center px-2 sm:bottom-5 lg:pl-[250px]">
      <div ref={ref} data-guide="pill" className="pointer-events-auto relative flex items-center gap-1 rounded-full bg-surface/80 p-1.5 shadow-[0_10px_36px_rgba(31,42,48,0.18),0_2px_6px_rgba(31,42,48,0.08)] ring-1 ring-tint/[0.06] backdrop-blur-2xl backdrop-saturate-150">
        {state.closing ? (
          <button data-guide="close" onClick={onOpenClosing} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-coral px-4 text-[14px] font-semibold text-white shadow-sm transition hover:brightness-95 active:scale-[0.98]">
            <Icon name="book" size={16} /> Close Q{state.closing.quarter}
          </button>
        ) : state.pendingDebrief !== null ? (
          <button onClick={onOpenDebrief} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-[14px] font-semibold text-white shadow-sm transition hover:bg-brand-dark active:scale-[0.98]">
            <Icon name="chart" size={16} /> Q{state.pendingDebrief} debrief
          </button>
        ) : (
          <button
            onClick={() => setRunning(!running)}
            disabled={blocked}
            aria-label={running ? 'Pause' : 'Play'}
            title={`${running ? 'Pause' : 'Play'} (Space)`}
            className="inline-flex h-10 min-w-[5.6rem] items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-semibold text-white transition hover:brightness-110 active:scale-[0.97] disabled:opacity-40"
            style={{ background: APPLE_BLUE, boxShadow: '0 4px 14px rgba(0,113,227,0.35)' }}
          >
            <Icon name={running ? 'pause' : 'play'} size={15} /> {running ? 'Pause' : 'Play'}
          </button>
        )}

        <div className="mx-1.5 min-w-[7rem] sm:mx-2.5 sm:min-w-[8.6rem]" title={note ?? undefined}>
          <div className="tabular whitespace-nowrap text-[13px] font-semibold tracking-[-0.01em] text-ink">
            Q{q} · Day {dq} <span className="font-normal text-muted">of {qLen}</span>
          </div>
          <div className="mt-1 h-[3px] overflow-hidden rounded-full bg-tint/[0.08]">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${(dq / qLen) * 100}%`, background: APPLE_BLUE }} />
          </div>
          {note && <div className="mt-0.5 hidden max-w-[9rem] truncate text-[12px] font-medium text-warn sm:block">{note}</div>}
        </div>

        <button
          data-guide="clock"
          onClick={() => dispatch({ type: 'TICK' })}
          disabled={running || blocked}
          title="Advance one day (→)"
          className="inline-flex h-10 items-center gap-1 rounded-full px-3 text-[13px] font-medium text-ink transition hover:bg-tint/[0.05] active:scale-[0.97] disabled:opacity-35"
        >
          <Icon name="next" size={14} /> <span className="hidden sm:inline">Step </span>+1d
        </button>

        <button
          onClick={() => setMenu(!menu)}
          aria-haspopup="menu"
          aria-expanded={menu}
          aria-label={`Speed ${sp.label}`}
          className={cx('inline-flex h-10 items-center gap-0.5 rounded-full px-3 text-[13px] font-semibold text-ink transition hover:bg-tint/[0.05]', menu && 'bg-tint/[0.06]')}
        >
          {sp.label.replace('×', 'x')} <Icon name="chevronDown" size={14} className={cx('transition', menu && 'rotate-180')} />
        </button>

        {menu && (
          <div role="menu" className="pop-in absolute bottom-[calc(100%+10px)] right-0 w-52 rounded-2xl bg-surface/95 p-1.5 shadow-lift ring-1 ring-tint/[0.06] backdrop-blur-2xl">
            <div className="px-2.5 pb-1 pt-1.5 text-[12px] font-semibold uppercase tracking-wide text-muted">Speed</div>
            {SPEEDS.map((s) => (
              <button
                key={s.id}
                role="menuitemradio"
                aria-checked={speed === s.id}
                onClick={() => {
                  setSpeed(s.id);
                  setMenu(false);
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-[13px] hover:bg-canvas"
              >
                <span>
                  {s.label.replace('×', 'x')} <span className="text-muted">· {(s.ms / 1000).toFixed(s.ms < 1000 ? 2 : 1)} s per day</span>
                </span>
                {speed === s.id && <Icon name="check" size={15} className="text-[#0071e3]" />}
              </button>
            ))}
            <div className="my-1 border-t border-line/70" />
            <button
              role="menuitem"
              disabled={running || blocked}
              onClick={() => {
                dispatch({ type: 'TICK', days: 7 });
                setMenu(false);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] hover:bg-canvas disabled:opacity-40"
            >
              <Icon name="ff" size={14} /> Skip 7 days
              <span className="ml-auto text-[12px] text-muted">⇧ →</span>
            </button>
            <p className="px-2.5 pb-1 text-[12px] text-muted">Stops early for major events and messages.</p>
          </div>
        )}
      </div>
    </div>
  );
}

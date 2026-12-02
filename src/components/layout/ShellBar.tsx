// The quiet top bar: page title on the left, small icon buttons on the right.
import { activeHints } from '../../engine/coach';
import { longDate, dayInQuarter, quarterLength, quarterOf } from '../../engine/calc';
import type { ModuleId } from '../../engine/types';
import { useSim } from '../../hooks/useSimulation';
import { Icon } from '../icons';
import { MODULE_COLOR } from '../theme';
import { useEffect, useRef, useState } from 'react';
import { cx, Toggle } from '../ui';
import { setPrefs, usePrefs, type Appearance } from '../../hooks/usePrefs';

/** Brass mark: a balance on a brass tile */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <span className="brass-mark grid shrink-0 place-items-center rounded-[11px] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_2px_6px_rgba(0,0,0,0.18)]" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 4v15M8 19h8M5 7.5h14" />
        <path d="M5 7.5 2.5 13h5zM19 7.5 16.5 13h5z" />
        <circle cx="12" cy="4" r="1.2" fill="#fff" />
      </svg>
    </span>
  );
}

function IconBtn({ icon, label, onClick, count, urgent, guide, wide }: { icon: string; label: string; onClick: () => void; count?: number; urgent?: boolean; guide?: string; wide?: boolean }) {
  return (
    <button
      onClick={onClick}
      data-guide={guide}
      aria-label={`${label}${count ? ` (${count})` : ''}`}
      title={label}
      className={cx(
        'relative inline-flex h-9 items-center justify-center gap-1.5 rounded-full text-ink-2 transition hover:bg-tint/[0.06] hover:text-ink',
        wide ? 'w-9 xl:w-auto xl:px-3' : 'w-9',
      )}
    >
      <Icon name={icon} size={19} />
      {wide && <span className="hidden text-[13px] font-medium xl:inline">{label}</span>}
      {!!count && (
        <span
          className={cx(
            'tabular grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[11px] font-bold text-white',
            wide ? 'absolute -right-0.5 -top-0.5 ring-2 ring-canvas xl:static xl:ring-0' : 'absolute -right-0.5 -top-0.5 ring-2 ring-canvas',
            urgent ? 'bg-coral' : 'bg-[#9c7221]',
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}

export function ShellBar({ module, label, icon, onReset, onHome, onReport, onBriefing, onHints, onMessages, onNews }: {
  module: ModuleId; label: string; icon: string;
  onReset: () => void; onHome: () => void; onReport: () => void; onBriefing: () => void; onHints: () => void; onMessages: () => void; onNews: () => void;
}) {
  const { state, dispatch } = useSim();
  const nHints = activeHints(state).length;
  const open = state.finished ? [] : (state.inbox ?? []).filter((m) => m.status === 'open');
  const urgent = open.some((m) => (m.deadline ?? state.day) - state.day <= 1);
  const q = quarterOf(state.day || 1);
  // in presenter mode the page is zoomed, so keep the top bar to icons
  const wide = !usePrefs().presenter;
  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-canvas/75 backdrop-blur-xl backdrop-saturate-150">
      <div className="flex h-[60px] items-center justify-between gap-3 px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <button onClick={onHome} className="rounded-[10px] lg:hidden" aria-label="Home page" title="Home page">
            <BrandMark size={32} />
          </button>
          <span className="hidden h-8 w-8 shrink-0 place-items-center rounded-[9px] text-white lg:grid" style={{ background: MODULE_COLOR[module] }} aria-hidden="true">
            <Icon name={icon} size={17} />
          </span>
          <div className="min-w-0 leading-tight">
            <h1 className="truncate text-[17px] font-semibold tracking-[-0.015em] text-ink">{label}</h1>
            <div className="truncate text-[12px] text-muted">
              {state.day ? longDate(state.day) : 'Wed 31 Mar 2027 · opening'} · Q{q}, day {dayInQuarter(state.day)} of {quarterLength(q)}
              {state.marketMode === 'HISTORY' && <span className="ml-2 rounded-full bg-brass-soft px-2 py-px text-[11px] font-semibold text-brass-ink">Real market FY 2025-26</span>}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <div className="mr-1 hidden rounded-full bg-surface/70 px-2.5 py-1 ring-1 ring-tint/[0.05] sm:block" title="Step-by-step guide and short notes on every page">
            <Toggle checked={state.tutorial.enabled} onChange={(v) => dispatch({ type: 'TUTORIAL', enabled: v })} label={<span className="text-xs font-medium">Guided mode</span>} />
          </div>
          <IconBtn wide={wide} icon="mail" label="Messages" onClick={onMessages} count={open.length} urgent={urgent} guide="messages" />
          <IconBtn wide={wide} icon="lightbulb" label="Hints" onClick={onHints} count={nHints} />
          <IconBtn wide={wide} icon="news" label="News" onClick={onNews} />
          <IconBtn wide={wide} icon="book" label="Briefing" onClick={onBriefing} />
          <MoreMenu onReport={onReport} onReset={onReset} onHome={onHome} />
        </div>
      </div>
    </header>
  );
}

const APPEARANCES: { id: Appearance; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'auto', label: 'Auto' },
];

/** Settings and less frequent actions; starting a new game sits apart, in red */
function MoreMenu({ onReport, onReset, onHome }: { onReport: () => void; onReset: () => void; onHome: () => void }) {
  const { state, dispatch } = useSim();
  const prefs = usePrefs();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', h);
    window.addEventListener('keydown', k);
    return () => {
      window.removeEventListener('mousedown', h);
      window.removeEventListener('keydown', k);
    };
  }, [open]);
  const item = 'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] text-ink transition hover:bg-tint/[0.05]';
  return (
    <div ref={ref} className="relative">
      <IconBtn icon="more" label="More – appearance, presenter mode, report, new game" onClick={() => setOpen(!open)} />
      {open && (
        <div role="menu" aria-label="More" className="pop-in absolute right-0 top-11 z-50 w-72 rounded-2xl bg-surface/95 p-1.5 shadow-lift ring-1 ring-tint/[0.08] backdrop-blur-xl">
          <div className="px-2.5 py-2 sm:hidden">
            <Toggle checked={state.tutorial.enabled} onChange={(v) => dispatch({ type: 'TUTORIAL', enabled: v })} label={<span className="text-[13px] font-medium">Guided mode</span>} />
          </div>
          <div className="px-2.5 pb-1 pt-2 text-[12px] font-semibold text-muted">Appearance</div>
          <div className="mx-2.5 mb-2 grid grid-cols-3 gap-1 rounded-full bg-tint/[0.05] p-1" role="radiogroup" aria-label="Appearance">
            {APPEARANCES.map((a) => (
              <button
                key={a.id}
                role="radio"
                aria-checked={prefs.appearance === a.id}
                onClick={() => setPrefs({ appearance: a.id })}
                className={cx('h-8 rounded-full text-[13px] font-medium transition', prefs.appearance === a.id ? 'bg-surface text-ink shadow-sm ring-1 ring-tint/[0.06]' : 'text-muted hover:text-ink')}
              >
                {a.label}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-3 px-2.5 py-2">
            <span className="min-w-0">
              <span className="block text-[13px] font-medium text-ink">Presenter mode</span>
              <span className="block text-[12px] text-muted">Everything 25 % larger for a projector</span>
            </span>
            <Toggle checked={prefs.presenter} onChange={(v) => setPrefs({ presenter: v })} />
          </div>
          <div className="my-1 h-px bg-line" />
          <button role="menuitem" onClick={() => { setOpen(false); onHome(); }} className={item}>
            <Icon name="home" size={16} /> Home page
          </button>
          <button role="menuitem" onClick={() => { setOpen(false); onReport(); }} className={item}>
            <Icon name="download" size={16} /> Download session report
          </button>
          <div className="my-1 h-px bg-line" />
          <button role="menuitem" onClick={() => { setOpen(false); onReset(); }} className={cx(item, 'text-bad hover:bg-bad-soft')}>
            <Icon name="reset" size={16} /> Start a new game…
          </button>
          <p className="px-2.5 pb-1.5 pt-2 text-[12px] leading-snug text-muted">
            Keyboard: <kbd className="rounded bg-tint/[0.06] px-1 font-sans">Space</kbd> play / pause · <kbd className="rounded bg-tint/[0.06] px-1 font-sans">→</kbd> next day · <kbd className="rounded bg-tint/[0.06] px-1 font-sans">⇧ →</kbd> 7 days
          </p>
        </div>
      )}
    </div>
  );
}

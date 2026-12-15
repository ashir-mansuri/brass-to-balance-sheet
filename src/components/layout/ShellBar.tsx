// Shell bar (Fiori launchpad style): logo and title on the left, app search in the middle,
// messages, notifications, help and the user menu on the right.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { activeHints } from '../../engine/coach';
import { dateLabel, dayInQuarter, longDate, quarterLength, quarterOf } from '../../engine/calc';
import { useSim } from '../../hooks/useSimulation';
import { setPrefs, usePrefs, type Appearance } from '../../hooks/usePrefs';
import { APPS, QUICK_START_PDF, searchApps, SOP_PDF, type AppDef } from '../../data/apps';
import { Icon } from '../icons';
import { cx, Toggle } from '../ui';
import { clearNotes, dismissNote, NOTE_ICON, NOTE_TONE, useNotes, type Note } from './Notifications';

/** Brass mark: a balance on a brass tile */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <span className="brass-mark grid shrink-0 place-items-center" style={{ width: size, height: size, borderRadius: Math.round(size * 0.22) }} aria-hidden="true">
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 4v15M8 19h8M5 7.5h14" />
        <path d="M5 7.5 2.5 13h5zM19 7.5 16.5 13h5z" />
        <circle cx="12" cy="4" r="1.2" fill="#fff" />
      </svg>
    </span>
  );
}

/** Close a popover on an outside click or Escape */
function useDismiss(ref: { current: HTMLElement | null }, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => !(e.target instanceof Node && ref.current?.contains(e.target)) && close();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('mousedown', h);
    window.addEventListener('keydown', k);

    return () => {
      window.removeEventListener('mousedown', h);
      window.removeEventListener('keydown', k);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
}

function ShellBtn({ icon, label, onClick, count, urgent, guide, expanded, children }: {
  icon?: string; label: string; onClick: () => void; count?: number; urgent?: boolean; guide?: string; expanded?: boolean; children?: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      data-guide={guide}
      aria-label={`${label}${count ? ` (${count})` : ''}`}
      aria-expanded={expanded}
      title={label}
      className={cx('relative grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-subtle hover:text-ink', expanded && 'bg-brand-soft text-brand-ink')}
    >
      {children ?? (icon && <Icon name={icon} size={19} />)}
      {!!count && (
        <span className={cx('tabular absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[11px] font-semibold text-white ring-2 ring-surface', urgent ? 'bg-bad' : 'bg-brand')}>
          {count}
        </span>
      )}
    </button>
  );
}

const MENU = 'pop-in absolute right-0 top-11 z-50 rounded-xl bg-surface py-1.5 shadow-lift ring-1 ring-line';
const ITEM = 'flex h-10 w-full items-center gap-2.5 px-4 text-left text-[14px] text-ink transition-colors hover:bg-subtle';

export function ShellBar({ onMyHome, onStartScreen, onReset, onReport, onStudent, onBriefing, onTraining, onHints, onMessages, onNews, onOpenApp, onActNote }: {
  onMyHome: () => void; onStartScreen: () => void; onReset: () => void; onReport: () => void; onStudent: () => void;
  onBriefing: () => void; onTraining: () => void; onHints: () => void; onMessages: () => void; onNews: () => void; onOpenApp: (a: AppDef) => void; onActNote: (n: Note) => void;
}) {
  const { state } = useSim();
  const open = state.finished ? [] : (state.inbox ?? []).filter((m) => m.status === 'open');
  const urgent = open.some((m) => (m.deadline ?? state.day) - state.day <= 1);
  const q = quarterOf(state.day || 1);
  const [searching, setSearching] = useState(false);

  return (
    <header className="sticky top-0 z-30 bg-surface">
      <div className="mx-auto flex h-[52px] max-w-[1440px] items-center gap-2 px-2 sm:gap-3 sm:px-4">
        <div className={cx('flex min-w-0 items-center gap-2.5', searching && 'max-sm:hidden')}>
          <button onClick={onMyHome} className="shrink-0 rounded-md" aria-label="My Home" title="My Home">
            <BrandMark size={30} />
          </button>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[15px] font-semibold text-ink">Malabar Precision</div>
            <div className="hidden truncate text-[12px] text-muted sm:block">
              {state.day ? longDate(state.day) : 'Wed 31 Mar 2027 · opening'} · Q{q}, day {dayInQuarter(state.day)} of {quarterLength(q)}
              {state.marketMode === 'HISTORY' && <span className="ml-2 rounded-[0.25rem] bg-brass-soft px-1.5 py-px text-[11px] font-semibold text-brass-ink">Real market FY 2025-26</span>}
            </div>
          </div>
        </div>

        <AppSearch onOpen={onOpenApp} mobileOpen={searching} setMobileOpen={setSearching} />

        <div className={cx('ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1', searching && 'max-sm:hidden')}>
          <span className="sm:hidden">
            <ShellBtn icon="search" label="Search apps" onClick={() => setSearching(true)} />
          </span>
          <ShellBtn icon="mail" label="Messages" onClick={onMessages} count={open.length} urgent={urgent} guide="messages" />
          <Bell onAct={onActNote} />
          <HelpMenu onBriefing={onBriefing} onTraining={onTraining} onHints={onHints} onNews={onNews} />
          <UserMenu onStudent={onStudent} onStartScreen={onStartScreen} onReport={onReport} onReset={onReset} />
        </div>
      </div>
    </header>
  );
}

/** Search the apps by name or transaction code; Enter opens the highlighted one */
function AppSearch({ onOpen, mobileOpen, setMobileOpen }: { onOpen: (a: AppDef) => void; mobileOpen: boolean; setMobileOpen: (v: boolean) => void }) {
  const [text, setText] = useState('');
  const [focus, setFocus] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const hits = searchApps(text).slice(0, 8);

  const close = () => {
    setFocus(false);
    setMobileOpen(false);
  };

  useDismiss(ref, focus || mobileOpen, close);
  useEffect(() => {
    if (mobileOpen) input.current?.focus();
  }, [mobileOpen]);

  const open = (a: AppDef) => {
    onOpen(a);
    setText('');
    close();
    input.current?.blur();
  };

  return (
    <div ref={ref} className={cx('relative mx-auto w-full max-w-[30rem] flex-1', mobileOpen ? 'flex' : 'hidden sm:flex')}>
      <div className="flex h-9 w-full items-center gap-2 rounded-full bg-subtle px-4 ring-1 ring-inset ring-line focus-within:bg-surface focus-within:ring-2 focus-within:ring-brand">
        <Icon name="search" size={16} className="shrink-0 text-muted" />
        <input
          ref={input}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setActive(0);
          }}
          onFocus={() => setFocus(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((i) => Math.min(i + 1, hits.length - 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((i) => Math.max(i - 1, 0));
            } else if (e.key === 'Enter' && hits[active]) open(hits[active]);
          }}
          placeholder="Search apps or transaction codes"
          aria-label="Search apps"
          className="h-full min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-muted focus-visible:outline-none"
        />
        {(text || mobileOpen) && (
          <button
            onClick={() => {
              setText('');

              if (mobileOpen) close();
            }}
            aria-label="Clear search"
            className="grid h-6 w-6 place-items-center rounded-full text-muted hover:text-ink"
          >
            <Icon name="x" size={14} />
          </button>
        )}
      </div>
      {focus && text.trim() && (
        <div className="pop-in absolute inset-x-0 top-11 z-50 max-h-[70vh] overflow-y-auto rounded-xl bg-surface py-1.5 shadow-lift ring-1 ring-line" role="listbox" aria-label="Apps">
          {hits.length === 0 && <p className="px-4 py-3 text-[14px] text-muted">No app matches “{text.trim()}”. Try a name such as “purchase order” or a code such as ME21N.</p>}
          {hits.map((a, i) => (
            <button
              key={a.id}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={() => open(a)}
              className={cx('flex w-full items-center gap-3 px-3 py-2 text-left', i === active && 'bg-subtle')}
            >
              <AppIcon app={a} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-ink">{a.title}</span>
                <span className="block truncate text-[12px] text-muted">{a.subtitle}</span>
              </span>
              {a.tcode && <span className="shrink-0 rounded-[0.25rem] px-1.5 py-px font-mono text-[12px] text-ink-2 ring-1 ring-inset ring-line-strong">{a.tcode}</span>}
            </button>
          ))}
          <p className="border-t border-line px-4 pb-1 pt-2 text-[12px] text-muted">{APPS.length} apps · codes are the SAP transactions each screen is modelled on</p>
        </div>
      )}
    </div>
  );
}

export function AppIcon({ app, size = 40 }: { app: AppDef; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center bg-subtle text-ink-2 ring-1 ring-inset ring-line" style={{ width: size, height: size, borderRadius: Math.max(6, size * 0.25) }} aria-hidden="true">
      <Icon name={app.icon} size={Math.round(size * 0.5)} />
    </span>
  );
}

/** Bell: every notification of this game that is not yet dismissed */
function Bell({ onAct }: { onAct: (n: Note) => void }) {
  const notes = useNotes();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));

  return (
    <div ref={ref} className="relative">
      <ShellBtn icon="bell" label="Notifications" onClick={() => setOpen(!open)} count={notes.length} urgent={notes.some((n) => n.severity === 'critical')} expanded={open} />
      {open && (
        <div className={cx(MENU, 'w-[min(24rem,calc(100vw-1rem))] max-sm:-right-24')} role="dialog" aria-label="Notification list">
          <div className="flex items-center justify-between px-4 pb-2 pt-1">
            <span className="text-[15px] font-semibold text-ink">Notifications</span>
            {notes.length > 0 && (
              <button onClick={clearNotes} className="text-[14px] font-semibold text-brand-ink hover:underline">
                Clear all
              </button>
            )}
          </div>
          {notes.length === 0 && <p className="px-4 pb-3 text-[14px] text-muted">Nothing new. Disruptions and situations that need a decision appear here.</p>}
          <ul className="max-h-[60vh] overflow-y-auto">
            {notes.map((n) => (
              <li key={n.id} className="flex gap-2.5 border-t border-line px-4 py-3">
                <Icon name={NOTE_ICON[n.severity]} size={16} className={cx('mt-0.5 shrink-0', NOTE_TONE[n.severity])} />
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] text-muted">{n.kind === 'event' ? 'Disruption' : 'Needs a decision'} · {dateLabel(n.day)}</div>
                  <p className="mt-0.5 text-[14px] font-semibold leading-snug text-ink">{n.title}</p>
                  <button
                    onClick={() => {
                      setOpen(false);
                      onAct(n);
                    }}
                    className="mt-1 inline-flex items-center gap-1 text-[14px] font-semibold text-brand-ink hover:underline"
                  >
                    {n.action} <Icon name="arrowRight" size={13} />
                  </button>
                </div>
                <button onClick={() => dismissNote(n.id)} aria-label="Dismiss notification" className="-mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted hover:bg-subtle hover:text-ink">
                  <Icon name="x" size={14} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function HelpMenu({ onBriefing, onTraining, onHints, onNews }: { onBriefing: () => void; onTraining: () => void; onHints: () => void; onNews: () => void }) {
  const { state, dispatch } = useSim();
  const nHints = activeHints(state).length;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));

  const pick = (f: () => void) => () => {
    setOpen(false);
    f();
  };

  return (
    <div ref={ref} className="relative">
      <ShellBtn icon="help" label="Help" onClick={() => setOpen(!open)} count={nHints} expanded={open} />
      {open && (
        <div role="menu" aria-label="Help" className={cx(MENU, 'w-72')}>
          <button role="menuitem" onClick={pick(onBriefing)} className={ITEM}>
            <Icon name="book" size={16} className="text-ink-2" /> Briefing
          </button>
          <button role="menuitem" onClick={pick(onTraining)} className={ITEM}>
            <Icon name="cap" size={16} className="text-ink-2" /> Training
            {state.training?.passedAt && <span className="tabular ml-auto text-[12px] text-muted">{state.training.best}/{state.training.of}</span>}
          </button>
          <button role="menuitem" onClick={pick(onHints)} className={ITEM}>
            <Icon name="lightbulb" size={16} className="text-ink-2" /> Hints
            {nHints > 0 && <span className="tabular ml-auto rounded-full bg-brand px-1.5 text-[12px] font-semibold leading-[18px] text-white">{nHints}</span>}
          </button>
          <button role="menuitem" onClick={pick(onNews)} className={ITEM}>
            <Icon name="news" size={16} className="text-ink-2" /> News
          </button>
          <a role="menuitem" href={QUICK_START_PDF} download onClick={() => setOpen(false)} className={ITEM}>
            <Icon name="download" size={16} className="text-ink-2" /> Quick-start guide (PDF)
          </a>
          <a role="menuitem" href={SOP_PDF} download onClick={() => setOpen(false)} className={ITEM}>
            <Icon name="download" size={16} className="text-ink-2" /> Full SOPs (PDF)
          </a>
          <div className="my-1 h-px bg-line" />
          <div className="flex items-center justify-between gap-3 px-4 py-2">
            <span className="min-w-0">
              <span className="block text-[14px] text-ink">Guided mode</span>
              <span className="block text-[12px] text-muted">Step-by-step guide and short notes</span>
            </span>
            <Toggle checked={state.tutorial.enabled} onChange={(v) => dispatch({ type: 'TUTORIAL', enabled: v })} label={<span className="sr-only">Guided mode</span>} />
          </div>
          <div className="my-1 h-px bg-line" />
          <p className="px-4 pb-1 pt-1.5 text-[12px] leading-relaxed text-muted">
            Keyboard: <kbd className="rounded bg-subtle px-1 font-sans ring-1 ring-line">Space</kbd> play / pause · <kbd className="rounded bg-subtle px-1 font-sans ring-1 ring-line">→</kbd> next day · <kbd className="rounded bg-subtle px-1 font-sans ring-1 ring-line">⇧ →</kbd> 7 days
          </p>
        </div>
      )}
    </div>
  );
}

const APPEARANCES: { id: Appearance; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'auto', label: 'Auto' },
];

/** The student's avatar: details, appearance, presenter mode, report; starting a new game sits apart, in red */
function UserMenu({ onStudent, onStartScreen, onReport, onReset }: { onStudent: () => void; onStartScreen: () => void; onReport: () => void; onReset: () => void }) {
  const { state } = useSim();
  const prefs = usePrefs();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  const name = state.student.name.trim();
  const initials = name.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase();

  const pick = (f: () => void) => () => {
    setOpen(false);
    f();
  };

  return (
    <div ref={ref} className="relative ml-0.5">
      <ShellBtn label="Profile and settings" onClick={() => setOpen(!open)} expanded={open}>
        <span className="grid h-8 w-8 place-items-center rounded-full bg-subtle text-[13px] font-semibold text-ink-2 ring-1 ring-inset ring-line">{initials || <Icon name="user" size={16} />}</span>
      </ShellBtn>
      {open && (
        <div role="menu" aria-label="Profile and settings" className={cx(MENU, 'w-72')}>
          <button role="menuitem" onClick={pick(onStudent)} className="flex w-full items-center gap-3 px-4 pb-3 pt-1.5 text-left hover:bg-subtle">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-subtle text-[15px] font-semibold text-ink-2 ring-1 ring-inset ring-line">{initials || <Icon name="user" size={18} />}</span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold text-ink">{name || 'Add your name'}</span>
              <span className="block truncate text-[12px] text-muted">{state.student.roll ? `Roll no. ${state.student.roll} · ` : ''}Student details</span>
            </span>
          </button>
          <div className="h-px bg-line" />
          <div className="px-4 pb-1 pt-2.5 text-[13px] font-semibold text-ink-2">Appearance</div>
          <div className="mx-4 mb-2 grid grid-cols-3 rounded-lg ring-1 ring-inset ring-line-strong" role="radiogroup" aria-label="Appearance">
            {APPEARANCES.map((a) => (
              <button
                key={a.id}
                role="radio"
                aria-checked={prefs.appearance === a.id}
                onClick={() => setPrefs({ appearance: a.id })}
                className={cx('h-8 text-[14px] transition-colors first:rounded-l-lg last:rounded-r-lg', prefs.appearance === a.id ? 'bg-brand-soft font-semibold text-brand-ink ring-1 ring-inset ring-brand' : 'text-ink-2 hover:bg-subtle')}
              >
                {a.label}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-3 px-4 py-2">
            <span className="min-w-0">
              <span className="block text-[14px] text-ink">Presenter mode</span>
              <span className="block text-[12px] text-muted">Everything 25 % larger for a projector</span>
            </span>
            <Toggle checked={prefs.presenter} onChange={(v) => setPrefs({ presenter: v })} label={<span className="sr-only">Presenter mode</span>} />
          </div>
          <div className="my-1 h-px bg-line" />
          <button role="menuitem" onClick={pick(onStartScreen)} className={ITEM}>
            <Icon name="home" size={16} className="text-ink-2" /> Start screen
          </button>
          <button role="menuitem" onClick={pick(onReport)} className={ITEM}>
            <Icon name="download" size={16} className="text-ink-2" /> Download session report
          </button>
          <div className="my-1 h-px bg-line" />
          <button role="menuitem" onClick={pick(onReset)} className={cx(ITEM, 'text-bad hover:bg-bad-soft')}>
            <Icon name="reset" size={16} /> Start a new game…
          </button>
        </div>
      )}
    </div>
  );
}

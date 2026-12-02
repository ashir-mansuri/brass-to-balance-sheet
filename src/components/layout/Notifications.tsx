// Calm notifications: nothing shows while things are fine. When a scheduled disruption hits,
// or a situation needs a decision for the first time (unhedged currency, bank limit, credit
// hold, MSME dues, credit blocks), a card slides into the top-right corner with one action.
import { useEffect, useRef, useState } from 'react';
import { dateLabel } from '../../engine/calc';
import { alerts, type Alert } from '../../engine/selectors';
import type { ModuleId, NewsCategory, NewsItem } from '../../engine/types';
import { requestNav } from '../../hooks/guideNav';
import { useSim } from '../../hooks/useSimulation';
import { Icon } from '../icons';
import { MODULE_COLOR } from '../theme';
import { cx } from '../ui';

type Nav = { module: ModuleId; tab?: string; target?: string };
interface Note { id: string; kind: 'event' | 'decision'; severity: 'critical' | 'warning' | 'info' | 'positive'; title: string; text?: string; action: string; nav: Nav; day: number }

const BY_CATEGORY: Partial<Record<NewsCategory, { action: string; nav: Nav; label: string }>> = {
  fx: { action: 'Review FX exposure', nav: { module: 'fx', target: 'fi-exposure' }, label: 'Currency' },
  logistics: { action: 'Check purchase orders', nav: { module: 'mm', tab: 'orders', target: 'mm-orders' }, label: 'Logistics' },
  demand: { action: 'Review sales & pricing', nav: { module: 'sd', tab: 'pricing', target: 'sd-pricing' }, label: 'Demand' },
  quality: { action: 'Compare suppliers', nav: { module: 'mm', tab: 'vendors', target: 'mm-vendors' }, label: 'Quality' },
  cost: { action: 'Compare suppliers', nav: { module: 'mm', tab: 'vendors', target: 'mm-vendors' }, label: 'Costs' },
  credit: { action: 'Review receivables', nav: { module: 'fico', tab: 'aging' }, label: 'Credit' },
  policy: { action: 'Open Finance', nav: { module: 'fico' }, label: 'Policy' },
  ops: { action: 'Check production', nav: { module: 'pp', tab: 'prod', target: 'pp-capacity' }, label: 'Operations' },
};

const fromNews = (n: NewsItem): Note | null => {
  const c = BY_CATEGORY[n.category];
  if (!c) return null;
  return { id: `n${n.id}`, kind: 'event', severity: n.severity, title: n.headline, text: n.detail?.split('\n')[0], action: c.action, nav: c.nav, day: n.day };
};
const fromAlert = (a: Alert, day: number): Note => ({
  id: `a-${a.key}-${day}`, kind: 'decision', severity: a.severity, title: a.text, action: a.action ?? 'Review', nav: { module: a.module, tab: a.tab, target: a.target }, day,
});

const TONE = { critical: '#e5674f', warning: '#b7862a', info: '#0e7c86', positive: '#157548' } as const;

export function Notifications({ onGo }: { onGo: (m: ModuleId) => void }) {
  const { state, dispatch } = useSim();
  const [notes, setNotes] = useState<Note[]>([]);
  const lastDay = useRef(state.day);
  const lastNews = useRef(state.news.length ? state.news[state.news.length - 1].id : 0);
  const keys = useRef<Set<string>>(new Set(alerts(state).flatMap((a) => (a.key ? [a.key] : []))));

  useEffect(() => {
    if (state.day === lastDay.current) return;
    if (state.day < lastDay.current!) {
      // a new game: start quiet again
      lastDay.current = state.day;
      lastNews.current = state.news.length ? state.news[state.news.length - 1].id : 0;
      keys.current = new Set(alerts(state).flatMap((a) => (a.key ? [a.key] : [])));
      setNotes([]);
      return;
    }
    lastDay.current = state.day;
    const fresh: Note[] = [];
    for (const n of state.news) {
      if (n.id <= lastNews.current!) continue;
      if (n.event && n.notify) {
        const note = fromNews(n);
        if (note) fresh.push(note);
      }
    }
    if (state.news.length) lastNews.current = state.news[state.news.length - 1].id;
    const keyed = alerts(state).filter((a) => a.key);
    for (const a of keyed) if (!keys.current!.has(a.key!)) fresh.push(fromAlert(a, state.day));
    keys.current = new Set(keyed.map((a) => a.key!));
    if (fresh.length) setNotes((prev) => [...fresh.reverse(), ...prev].slice(0, 3));
  }, [state.day]); // eslint-disable-line react-hooks/exhaustive-deps

  const [expanded, setExpanded] = useState(false);
  const dismiss = (id: string) => setNotes((prev) => prev.filter((n) => n.id !== id));
  useEffect(() => {
    if (notes.length < 2) setExpanded(false);
  }, [notes.length]);
  const toast = state.toast;
  if (!notes.length && !toast) return null;
  const shown = expanded ? notes : notes.slice(0, 1);
  const hidden = notes.length - shown.length;
  return (
    <div className="pointer-events-none fixed right-3 top-[112px] z-[55] flex w-[min(370px,calc(100vw-1.5rem))] flex-col gap-2 sm:right-5 lg:top-[70px]" aria-live="polite" aria-label="Notifications">
      {toast && <ToastCard key={toast.id} tone={toast.tone} text={toast.text} onClose={() => dispatch({ type: 'CLEAR_TOAST' })} />}
      {shown.map((n) => (
        <NoteCard
          key={n.id}
          note={n}
          onClose={() => dismiss(n.id)}
          onAct={() => {
            onGo(n.nav.module);
            requestNav(n.nav);
            dismiss(n.id);
          }}
        />
      ))}
      {hidden > 0 && (
        <div className="pointer-events-auto -mt-3 px-3 [body:has([role=dialog])_&]:hidden" aria-hidden={false}>
          {/* stacked edges of the older cards, like iPhone notifications */}
          <div className="mx-2 h-2.5 rounded-b-2xl bg-surface/70 shadow-[0_4px_10px_rgba(31,42,48,0.10)] ring-1 ring-tint/[0.05]" />
          {hidden > 1 && <div className="mx-5 h-2 rounded-b-2xl bg-surface/50 shadow-[0_4px_8px_rgba(31,42,48,0.08)] ring-1 ring-tint/[0.04]" />}
        </div>
      )}
      {notes.length > 1 && (
        <div className="pointer-events-auto flex justify-end gap-1.5 [body:has([role=dialog])_&]:hidden">
          <button onClick={() => setExpanded(!expanded)} className="rounded-full bg-surface/80 px-3 py-1 text-[12px] font-semibold text-ink shadow-sm ring-1 ring-tint/[0.06] backdrop-blur-xl hover:bg-surface">
            {expanded ? 'Show less' : `${hidden} more`}
          </button>
          <button onClick={() => setNotes([])} className="rounded-full bg-surface/80 px-3 py-1 text-[12px] font-semibold text-muted shadow-sm ring-1 ring-tint/[0.06] backdrop-blur-xl hover:bg-surface hover:text-ink">
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}

function NoteCard({ note, onClose, onAct }: { note: Note; onClose: () => void; onAct: () => void }) {
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (hover) return;
    const t = window.setTimeout(onClose, 20000);
    return () => window.clearTimeout(t);
  }, [hover]); // eslint-disable-line react-hooks/exhaustive-deps
  const color = note.kind === 'event' ? TONE[note.severity] : MODULE_COLOR[note.nav.module];
  return (
    <div
      role="status"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className="note-in pointer-events-auto rounded-2xl bg-surface/90 p-3.5 [body:has([role=dialog])_&]:hidden shadow-[0_12px_36px_rgba(31,42,48,0.18),0_2px_6px_rgba(31,42,48,0.08)] ring-1 ring-tint/[0.06] backdrop-blur-2xl backdrop-saturate-150"
    >
      <div className="flex items-center gap-2">
        <span className="grid h-6 w-6 place-items-center rounded-[7px] text-white" style={{ background: color }} aria-hidden="true">
          <Icon name={note.kind === 'event' ? (note.severity === 'critical' ? 'alert' : 'news') : 'lightbulb'} size={13} />
        </span>
        <span className="text-[12px] font-semibold uppercase tracking-wide text-muted">{note.kind === 'event' ? 'Disruption' : 'Needs a decision'}</span>
        <span className="ml-auto text-[12px] text-muted">{dateLabel(note.day)}</span>
        <button onClick={onClose} aria-label="Dismiss notification" className="-mr-1 grid h-6 w-6 place-items-center rounded-full text-muted hover:bg-tint/[0.05] hover:text-ink">
          <Icon name="x" size={14} />
        </button>
      </div>
      <p className="mt-2 text-[13.5px] font-semibold leading-snug text-ink">{note.title}</p>
      {note.text && <p className="mt-1 line-clamp-2 text-[12px] leading-snug text-muted max-sm:hidden">{note.text}</p>}
      <button onClick={onAct} className="mt-2.5 inline-flex h-8 items-center gap-1 rounded-full bg-brand-soft px-3 text-[12.5px] font-semibold text-brand-ink transition hover:bg-brand/20">
        {note.action} <Icon name="arrowRight" size={13} />
      </button>
    </div>
  );
}

/** Confirmations ("Purchase order created", "Not enough cash") – same card style, shorter and quieter */
function ToastCard({ tone, text, onClose }: { tone: 'success' | 'error' | 'info'; text: string; onClose: () => void }) {
  const color = tone === 'error' ? '#c8362b' : tone === 'success' ? '#157548' : '#0e7c86';
  return (
    <div role="status" className="pop-in pointer-events-auto flex items-start gap-2.5 rounded-2xl bg-surface/92 px-3.5 py-3 shadow-[0_12px_36px_rgba(31,42,48,0.18),0_2px_6px_rgba(31,42,48,0.08)] ring-1 ring-tint/[0.06] backdrop-blur-2xl backdrop-saturate-150">
      <span className="mt-px grid h-6 w-6 shrink-0 place-items-center rounded-full text-white" style={{ background: color }} aria-hidden="true">
        <Icon name={tone === 'error' ? 'alert' : tone === 'success' ? 'check' : 'info'} size={14} />
      </span>
      <span className={cx('flex-1 text-[13.5px] leading-snug', tone === 'error' ? 'font-medium text-bad' : 'text-ink')}>{text}</span>
      <button onClick={onClose} aria-label="Dismiss" className="-mr-1 grid h-6 w-6 shrink-0 place-items-center rounded-full text-muted hover:bg-tint/[0.05] hover:text-ink">
        <Icon name="x" size={14} />
      </button>
    </div>
  );
}

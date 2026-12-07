// Notifications (Fiori style): nothing shows while things are fine. When a scheduled disruption hits,
// or a situation needs a decision for the first time (unhedged currency, bank limit, credit hold,
// MSME dues, credit blocks), it goes into the shell bar's bell list and a short preview banner shows
// top right. Confirmations ("Purchase order created") appear as a message toast at the bottom.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { dateLabel } from '../../engine/calc';
import { alerts, type Alert } from '../../engine/selectors';
import type { ModuleId, NewsCategory, NewsItem } from '../../engine/types';
import { requestNav } from '../../hooks/guideNav';
import { useSim } from '../../hooks/useSimulation';
import { Icon } from '../icons';
import { cx } from '../ui';

type Nav = { module: ModuleId; tab?: string; target?: string };

export interface Note { id: string; kind: 'event' | 'decision'; severity: 'critical' | 'warning' | 'info' | 'positive'; title: string; text?: string; action: string; nav: Nav; day: number }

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
  id: `a-${a.key}-${day}`, kind: 'decision', severity: a.severity, title: a.text.replace(/\.$/, ''), action: a.action ?? 'Review', nav: { module: a.module, tab: a.tab, target: a.target }, day,
});

// the bell's list lives outside React state so the shell bar and the banners share it
let list: Note[] = [];
const subs = new Set<() => void>();

const setList = (next: Note[]) => {
  list = next;
  subs.forEach((f) => f());
};

export const useNotes = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);

      return () => subs.delete(f);
    },
    () => list,
  );

export const dismissNote = (id: string) => setList(list.filter((n) => n.id !== id));
export const clearNotes = () => setList([]);

export const NOTE_ICON = { critical: 'alert', warning: 'alert', info: 'info', positive: 'check' } as const;
export const NOTE_TONE = { critical: 'text-bad', warning: 'text-warn', info: 'text-brand-ink', positive: 'text-good' } as const;
const EDGE = { critical: 'border-l-bad', warning: 'border-l-warn', info: 'border-l-brand', positive: 'border-l-good' } as const;

/** Open a note's screen */
export function actOn(n: Note, onGo: (m: ModuleId) => void) {
  onGo(n.nav.module);
  requestNav(n.nav);
  dismissNote(n.id);
}


export function Notifications({ onGo }: { onGo: (m: ModuleId) => void }) {
  const { state, dispatch } = useSim();
  const notes = useNotes();
  // ids whose preview banner is still showing
  const [preview, setPreview] = useState<string[]>([]);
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
      clearNotes();
      setPreview([]);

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

    for (const a of keyed) if (a.key && !keys.current!.has(a.key)) fresh.push(fromAlert(a, state.day));
    keys.current = new Set(keyed.flatMap((a) => (a.key ? [a.key] : [])));

    if (fresh.length) {
      fresh.reverse();
      setList([...fresh, ...list].slice(0, 30));
      setPreview((prev) => [...fresh.map((n) => n.id), ...prev].slice(0, 2));
    }
  }, [state.day]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = notes.filter((n) => preview.includes(n.id)).slice(0, 2);
  const hide = (id: string) => setPreview((prev) => prev.filter((x) => x !== id));
  const toast = state.toast;

  return (
    <>
      {shown.length > 0 && (
        <div className="pointer-events-none fixed right-2 top-[104px] z-[55] flex w-[min(380px,calc(100vw-1rem))] flex-col gap-2 sm:right-4" aria-live="polite" aria-label="Notifications">
          {shown.map((n) => (
            <NoteCard
              key={n.id}
              note={n}
              onClose={() => hide(n.id)}
              onAct={() => {
                hide(n.id);
                actOn(n, onGo);
              }}
            />
          ))}
        </div>
      )}
      {toast && <MessageToast key={toast.id} tone={toast.tone} text={toast.text} onClose={() => dispatch({ type: 'CLEAR_TOAST' })} />}
    </>
  );
}

/** Preview banner for a new notification; it stays in the bell list after it hides */
function NoteCard({ note, onClose, onAct }: { note: Note; onClose: () => void; onAct: () => void }) {
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (hover) return;
    const t = window.setTimeout(onClose, 12000);

    return () => window.clearTimeout(t);
  }, [hover]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      role="status"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className={cx('note-in pointer-events-auto rounded-lg border-l-4 bg-surface px-4 py-3 shadow-lift ring-1 ring-line [body:has([role=dialog])_&]:hidden', EDGE[note.severity])}
    >
      <div className="flex items-start gap-2.5">
        <Icon name={NOTE_ICON[note.severity]} size={16} className={cx('mt-0.5 shrink-0', NOTE_TONE[note.severity])} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="text-[12px] text-muted">{note.kind === 'event' ? 'Disruption' : 'Needs a decision'} · {dateLabel(note.day)}</span>
          </div>
          <p className="mt-0.5 text-[14px] font-semibold leading-snug text-ink">{note.title}</p>
          {note.text && <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-ink-2 max-sm:hidden">{note.text}</p>}
          <button onClick={onAct} className="mt-2 inline-flex items-center gap-1 text-[14px] font-semibold text-brand-ink hover:underline">
            {note.action} <Icon name="arrowRight" size={13} />
          </button>
        </div>
        <button onClick={onClose} aria-label="Dismiss notification" className="-mr-1 -mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted hover:bg-subtle hover:text-ink">
          <Icon name="x" size={14} />
        </button>
      </div>
    </div>
  );
}

/** Confirmations ("Purchase order created", "Not enough cash"): a short message toast above the footer */
function MessageToast({ tone, text, onClose }: { tone: 'success' | 'error' | 'info'; text: string; onClose: () => void }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[76px] z-[56] flex justify-center px-3 sm:bottom-[84px]">
      <div role="status" className="pop-in pointer-events-auto flex max-w-[30rem] items-center gap-2.5 rounded-lg bg-[#556b82]/95 py-2.5 pl-4 pr-2 text-white shadow-lift dark:bg-[#3a4a5c]/95">
        {tone !== 'success' && <Icon name={tone === 'error' ? 'alert' : 'info'} size={16} className={cx('shrink-0', tone === 'error' && 'text-[#ffb5b5]')} />}
        <span className="text-[14px] leading-snug">{text}</span>
        <button onClick={onClose} aria-label="Dismiss" className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-white/80 hover:bg-white/15 hover:text-white">
          <Icon name="x" size={14} />
        </button>
      </div>
    </div>
  );
}

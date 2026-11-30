import { useState } from 'react';
import { dateLabel } from '../../engine/calc';
import type { NewsItem, Severity } from '../../engine/types';
import { useSim } from '../../hooks/useSimulation';
import { Icon } from '../icons';
import { Badge, cx, Modal } from '../ui';

const DOT: Record<Severity, string> = { info: 'bg-[#8fb6e0]', positive: 'bg-[#5ec17a]', warning: 'bg-[#f0a43a]', critical: 'bg-[#ff6b6b]' };
const TONE: Record<Severity, 'info' | 'good' | 'warn' | 'bad'> = { info: 'info', positive: 'good', warning: 'warn', critical: 'bad' };

export function NewsList({ items }: { items: NewsItem[] }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((n) => (
        <li key={n.id} className="flex gap-3 py-2.5">
          <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', DOT[n.severity])} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
              <span className="tabular">Day {n.day} · {dateLabel(n.day)}</span>
              <Badge tone={TONE[n.severity]}>{n.category}</Badge>
            </div>
            <div className="text-sm font-medium text-ink">{n.headline}</div>
            {n.detail && <div className="mt-0.5 whitespace-pre-line text-xs text-muted">{n.detail}</div>}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function NewsTicker() {
  const { state } = useSim();
  const [open, setOpen] = useState(false);
  const latest = state.news.slice(-10).reverse();
  const items = latest.length ? latest : [];
  return (
    <div className="bg-shell-dark text-white">
      <div className="mx-auto flex max-w-[1500px] items-center gap-3 px-3 sm:px-5">
        <span className="flex shrink-0 items-center gap-1.5 rounded bg-[#bb0000] px-2 py-0.5 text-[11px] font-bold">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> LIVE
        </span>
        <div className="ticker relative h-9 flex-1 overflow-hidden" aria-live="polite">
          <div className="ticker-track absolute left-0 top-0 flex h-9 w-max items-center whitespace-nowrap">
            {[0, 1].map((k) => (
              <div key={k} className="flex items-center" aria-hidden={k === 1}>
                {items.map((n) => (
                  <span key={`${k}-${n.id}`} className="mr-10 inline-flex items-center gap-2 text-[13px]">
                    <span className={cx('h-2 w-2 rounded-full', DOT[n.severity])} />
                    <span className="tabular text-white/60">D{n.day}</span>
                    <span>{n.headline}</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
        <button onClick={() => setOpen(true)} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded px-2 text-xs font-medium text-white/85 hover:bg-white/10">
          <Icon name="news" size={16} /> All news ({state.news.length})
        </button>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="News & disruption feed" wide>
        <NewsList items={[...state.news].reverse()} />
      </Modal>
    </div>
  );
}

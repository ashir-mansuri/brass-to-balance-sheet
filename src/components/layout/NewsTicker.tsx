import { dateLabel } from '../../engine/calc';
import type { NewsItem, Severity } from '../../engine/types';
import { useSim } from '../../hooks/useSimulation';
import { cx, Modal } from '../ui';

const DOT: Record<Severity, string> = { info: 'bg-muted', positive: 'bg-good', warning: 'bg-warn', critical: 'bg-bad' };

export function NewsList({ items }: { items: NewsItem[] }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((n) => (
        <li key={n.id} className="flex gap-3 py-2.5">
          <span className={cx('mt-2 h-2 w-2 shrink-0 rounded-full', DOT[n.severity])} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
              <span className="tabular">Day {n.day} · {dateLabel(n.day)} ·</span>
              <span>{n.category}</span>
            </div>
            <div className="text-sm font-medium text-ink">{n.headline}</div>
            {n.detail && <div className="mt-0.5 whitespace-pre-line text-xs text-muted">{n.detail}</div>}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** All news, opened from the top bar */
export function NewsModal({ onClose }: { onClose: () => void }) {
  const { state } = useSim();

  return (
    <Modal open onClose={onClose} title="News & disruption feed" wide>
      <NewsList items={[...state.news].reverse()} />
    </Modal>
  );
}

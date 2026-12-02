// macOS-style inspector sheet: slides in from the right with the full breakdown
// behind a dashboard card, so the cockpit itself can stay calm.
import { useEffect, type ReactNode } from 'react';
import { Icon } from './icons';
import { cx } from './ui';

export function Sheet({ title, subtitle, icon, color, onClose, footer, children, wide }: {
  title: string; subtitle?: ReactNode; icon: string; color: string; onClose: () => void; footer?: ReactNode; children: ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50">
      <div className="fade-in absolute inset-0 bg-[rgba(7,58,68,0.16)]" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx('sheet-in absolute right-0 top-0 flex h-full w-full flex-col', wide ? 'max-w-[620px]' : 'max-w-[470px]', ' bg-surface/92 shadow-[-16px_0_48px_rgba(31,42,48,0.20)] ring-1 ring-tint/[0.06] backdrop-blur-2xl backdrop-saturate-150 sm:rounded-l-[22px]')}
      >
        <header className="flex items-start gap-3 border-b border-line/70 px-5 pb-4 pt-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_3px_8px_rgba(31,42,48,0.15)]" style={{ background: color }} aria-hidden="true">
            <Icon name={icon} size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-ink">{title}</h2>
            {subtitle && <div className="mt-0.5 text-[12.5px] text-muted">{subtitle}</div>}
          </div>
          <button onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full bg-tint/[0.05] text-muted hover:bg-tint/[0.08] hover:text-ink">
            <Icon name="x" size={16} />
          </button>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="border-t border-line/70 px-5 py-3">{footer}</footer>}
      </aside>
    </div>
  );
}

/** A titled group of label/value rows, like a macOS inspector section */
export function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-muted">{title}</h3>
      <div className="overflow-hidden rounded-2xl bg-subtle ring-1 ring-tint/[0.04]">{children}</div>
      {note && <p className="mt-1.5 text-[12px] leading-snug text-muted">{note}</p>}
    </section>
  );
}

export function Row({ label, value, strong, tone, indent, sub }: { label: ReactNode; value: ReactNode; strong?: boolean; tone?: 'good' | 'warn' | 'bad'; indent?: boolean; sub?: ReactNode }) {
  return (
    <div className={cx('flex items-baseline justify-between gap-3 border-b border-tint/[0.04] px-3.5 py-2 text-[13px] last:border-b-0', strong && 'bg-surface/70')}>
      <span className={cx(indent && 'pl-3', strong ? 'font-semibold text-ink' : 'text-ink-2')}>
        {label}
        {sub && <span className="block text-[12px] text-muted">{sub}</span>}
      </span>
      <span className={cx('tabular whitespace-nowrap text-right', strong && 'font-semibold', tone === 'bad' ? 'text-bad' : tone === 'warn' ? 'text-warn' : tone === 'good' ? 'text-good' : 'text-ink')}>{value}</span>
    </div>
  );
}

/** Compact table for the inspector */
export function MiniTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="scroll-x">
      <table className="w-full text-[12.5px]">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} className={cx('whitespace-nowrap border-b border-tint/[0.06] px-3 py-1.5 text-[12px] font-semibold text-muted', i ? 'text-right' : 'text-left')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-tint/[0.04] last:border-b-0">
              {r.map((c, j) => (
                <td key={j} className={cx('px-3 py-1.5', j ? 'tabular whitespace-nowrap text-right' : 'text-ink-2')}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

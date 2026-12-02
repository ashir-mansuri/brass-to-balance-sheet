// Bento building blocks shared by the Overview and the workspace headline rows:
// one title, one bold number, one sparkline or status pill – tap for detail.
import type { ReactNode } from 'react';
import type { ModuleId } from '../engine/types';
import { Icon } from './icons';
import { MODULE_COLOR } from './theme';
import { cx } from './ui';

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';
const PILL: Record<Tone, string> = {
  good: 'bg-good-soft text-good',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
  neutral: 'bg-tint/[0.05] text-ink-2',
};
export function Pill({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-semibold', PILL[tone])}>{children}</span>;
}

export function Chip({ module, icon, size = 28 }: { module: ModuleId; icon: string; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]" style={{ width: size, height: size, borderRadius: size * 0.3, background: MODULE_COLOR[module] }} aria-hidden="true">
      <Icon name={icon} size={Math.round(size * 0.55)} />
    </span>
  );
}

/** Area sparkline that stretches to its box */
export function Spark({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return <div className="h-9" />;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 200, 34 - ((v - lo) / span) * 28] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <svg viewBox="0 0 200 38" preserveAspectRatio="none" className="h-9 w-full" aria-hidden="true">
      <path d={`${line} L200,38 L0,38 Z`} fill={color} fillOpacity="0.12" />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** One bento card: a title, one bold number, one sparkline or status pill. Tap to inspect. */
export function Bento({ module, icon, title, hero, heroTone, heroQuiet, caption, pill, visual, onClick, className, guide, compact }: {
  module: ModuleId; icon: string; title: string; hero: ReactNode; heroTone?: Tone; heroQuiet?: boolean; caption?: ReactNode; pill?: ReactNode; visual?: ReactNode; onClick: () => void; className?: string; guide?: string; compact?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      data-guide={guide}
      className={cx(
        'group flex flex-col rounded-[20px] border border-surface/70 bg-surface/80 text-left shadow-card backdrop-blur-xl transition duration-200 hover:-translate-y-0.5 hover:bg-surface hover:shadow-lift',
        compact ? 'min-h-[7.25rem] p-3.5' : 'min-h-[9.5rem] p-4',
        className,
      )}
    >
      <div className="flex w-full items-center gap-2">
        <Chip module={module} icon={icon} size={compact ? 22 : 24} />
        <span className={cx('flex-1 text-[13px] font-medium text-ink-2', compact ? 'line-clamp-2 leading-tight sm:truncate' : 'truncate')}>{title}</span>
        <Icon name="arrowRight" size={14} className="text-muted opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
      </div>
      <div
        className={cx(
          'tabular font-semibold leading-none tracking-[-0.025em]',
          compact ? 'mt-2.5' : 'mt-3',
          heroQuiet ? 'text-[19px] text-muted' : compact ? 'text-[24px]' : 'text-[28px]',
          !heroQuiet && (heroTone === 'bad' ? 'text-bad' : heroTone === 'warn' ? 'text-warn' : heroTone === 'good' ? 'text-good' : 'text-ink'),
        )}
      >
        {hero}
      </div>
      {caption && <div className="mt-1.5 line-clamp-2 text-[12px] leading-snug text-muted">{caption}</div>}
      <div className={cx('mt-auto w-full', compact ? 'pt-2.5' : 'pt-3')}>{visual ?? pill}</div>
    </button>
  );
}

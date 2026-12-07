// Fiori-style card building blocks shared by My Home and the app headers:
// a card header (title + subtitle), one numeric indicator, and a micro chart or status – click for detail.
import type { ReactNode } from 'react';
import type { ModuleId } from '../engine/types';
import { Icon } from './icons';
import { MODULE_COLOR, MODULE_SOFT } from './theme';
import { cx } from './ui';

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';

const PILL: Record<Tone, string> = {
  good: 'bg-good-soft text-good',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
  neutral: 'bg-subtle text-ink-2 ring-1 ring-inset ring-line',
};

const STATUS_ICON: Record<Tone, string | null> = { good: 'check', warn: 'alert', bad: 'alert', neutral: null };

/** Object status (inverted): a small tag whose colour carries state, with an icon so colour is never alone */
export function Pill({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  const icon = STATUS_ICON[tone];

  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-[0.25rem] px-1.5 py-px text-[12px] font-bold', PILL[tone])}>
      {icon && <Icon name={icon} size={12} />}
      {children}
    </span>
  );
}

/** App avatar: the area's icon on a light tile of the same hue */
export function Chip({ module, icon, size = 28 }: { module: ModuleId; icon: string; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center" style={{ width: size, height: size, borderRadius: Math.max(6, size * 0.25), background: MODULE_SOFT[module], color: MODULE_COLOR[module] }} aria-hidden="true">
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

/** A Fiori-style analytical card: header, numeric indicator, details line and a micro chart or status. Click to inspect. */
export function Bento({ module, icon, title, hero, heroTone, heroQuiet, caption, pill, visual, onClick, className, guide, compact }: {
  module: ModuleId; icon: string; title: string; hero: ReactNode; heroTone?: Tone; heroQuiet?: boolean; caption?: ReactNode; pill?: ReactNode; visual?: ReactNode; onClick: () => void; className?: string; guide?: string; compact?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      data-guide={guide}
      className={cx('group flex flex-col rounded-card bg-surface text-left shadow-card transition-shadow hover:shadow-lift', compact ? 'min-h-[7.25rem] p-3.5' : 'min-h-[9.5rem] p-4', className)}
    >
      <div className="flex w-full items-start gap-2.5">
        <Chip module={module} icon={icon} size={compact ? 28 : 32} />
        <span className={cx('min-w-0 flex-1 font-bold leading-tight text-ink', compact ? 'line-clamp-2 text-[14px]' : 'truncate text-[15px]')}>{title}</span>
        <Icon name="arrowRight" size={14} className="mt-0.5 shrink-0 text-muted opacity-0 transition group-hover:opacity-100" />
      </div>
      <div
        className={cx(
          'tabular leading-none',
          compact ? 'mt-2.5' : 'mt-3',
          heroQuiet ? 'text-[17px] text-muted' : compact ? 'text-[26px] font-light' : 'text-[30px] font-light',
          !heroQuiet && (heroTone === 'bad' ? 'text-bad' : heroTone === 'warn' ? 'text-warn' : heroTone === 'good' ? 'text-good' : 'text-ink'),
        )}
      >
        {hero}
      </div>
      {caption && <div className="mt-1.5 line-clamp-2 text-[13px] leading-snug text-muted">{caption}</div>}
      <div className={cx('mt-auto w-full', compact ? 'pt-2.5' : 'pt-3')}>{visual ?? pill}</div>
    </button>
  );
}

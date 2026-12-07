// Fiori-style card building blocks shared by My Home and the app headers:
// a key figure with its label and one status line – click for detail.
import type { ReactNode } from 'react';
import { Icon } from './icons';
import { cx } from './ui';

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';

const STATUS_TEXT: Record<Tone, string> = { good: 'text-good', warn: 'text-warn', bad: 'text-bad', neutral: 'text-ink-2' };
const STATUS_ICON: Record<Tone, string | null> = { good: 'check', warn: 'alert', bad: 'alert', neutral: null };

/** Object status: coloured text with an icon, so colour never carries the state alone */
export function Pill({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  const icon = STATUS_ICON[tone];

  return (
    <span className={cx('inline-flex items-center gap-1 text-[13px]', tone === 'neutral' ? 'font-normal' : 'font-medium', STATUS_TEXT[tone])}>
      {icon && <Icon name={icon} size={14} className="shrink-0" />}
      {children}
    </span>
  );
}

/** Icon on a quiet raised square; the label next to it names the area */
export function Chip({ icon, size = 28 }: { icon: string; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center bg-subtle text-ink-2 ring-1 ring-inset ring-line" style={{ width: size, height: size, borderRadius: Math.max(6, size * 0.25) }} aria-hidden="true">
      <Icon name={icon} size={Math.round(size * 0.55)} />
    </span>
  );
}

/** A key-figure card: label, number, an optional details line and one status line. Click to inspect. */
export function Bento({ title, hero, heroTone, heroQuiet, caption, pill, onClick, className, guide, compact }: {
  title: string; hero: ReactNode; heroTone?: Tone; heroQuiet?: boolean; caption?: ReactNode; pill?: ReactNode; onClick: () => void; className?: string; guide?: string; compact?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      data-guide={guide}
      className={cx('group flex flex-col rounded-card bg-surface p-4 text-left shadow-card transition-shadow hover:shadow-lift', compact ? 'min-h-[7rem]' : 'min-h-[8rem]', className)}
    >
      <div className="flex w-full items-start gap-2">
        <span className="min-w-0 flex-1 text-[14px] leading-tight text-ink-2">{title}</span>
        <Icon name="arrowRight" size={14} className="mt-0.5 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
      <div
        className={cx(
          'tabular mt-2 leading-none',
          heroQuiet ? 'text-[16px] text-muted' : compact ? 'text-[28px] font-light' : 'text-[32px] font-light',
          !heroQuiet && (heroTone === 'bad' ? 'text-bad' : heroTone === 'warn' ? 'text-warn' : heroTone === 'good' ? 'text-good' : 'text-ink'),
        )}
      >
        {hero}
      </div>
      {caption && <div className="mt-2 line-clamp-2 text-[13px] leading-snug text-muted">{caption}</div>}
      {pill && <div className="mt-auto w-full pt-3">{pill}</div>}
    </button>
  );
}

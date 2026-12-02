// Reusable UI primitives (Malabar Coast design: teal, brass, coral and plum on sand).
import { useEffect, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type InputHTMLAttributes } from 'react';
import { Icon } from './icons';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Card({ title, subtitle, actions, children, className, bodyClass, guide }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string; guide?: string }) {
  return (
    <section data-guide={guide} className={cx('rounded-[20px] border border-surface/70 bg-surface/85 shadow-card backdrop-blur-xl', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-line-soft px-4 py-3.5 sm:px-5">
          <div>
            {title && <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx('p-4 sm:px-5', bodyClass)}>{children}</div>
    </section>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'positive';
export function Button({ variant = 'secondary', size = 'md', className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  const v: Record<Variant, string> = {
    primary: 'bg-brand text-white hover:bg-brand-dark border-brand shadow-sm',
    secondary: 'bg-surface text-brand-ink border-brand/30 hover:bg-brand-soft hover:border-brand/50',
    ghost: 'bg-transparent text-brand-ink border-transparent hover:bg-brand-soft',
    danger: 'bg-surface text-bad border-bad/35 hover:bg-bad-soft',
    positive: 'bg-good-strong text-white border-good hover:brightness-110 shadow-sm',
  };
  return (
    <button
      className={cx(
        'inline-flex items-center justify-center gap-1.5 border font-medium transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45',
        size === 'sm' ? 'h-8 rounded-full px-3 text-xs' : 'h-10 rounded-full px-4 text-sm',
        v[variant],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export type Tone = 'neutral' | 'info' | 'good' | 'warn' | 'bad';
const toneCls: Record<Tone, string> = {
  neutral: 'bg-line-soft text-ink-2',
  info: 'bg-brand-soft text-brand-ink',
  good: 'bg-good-soft text-good',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
};
export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-semibold', toneCls[tone], className)}>{children}</span>;
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; badge?: number | string; badgeTone?: Tone }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="scroll-x -mx-1 mb-4 px-1 pb-1">
      <div className="inline-flex gap-0.5 rounded-full bg-tint/[0.05] p-1 ring-1 ring-tint/[0.04]" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={value === t.id}
            onClick={() => onChange(t.id)}
            className={cx(
              'flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-medium transition',
              value === t.id ? 'bg-surface text-ink shadow-sm ring-1 ring-tint/[0.06]' : 'text-muted hover:text-ink',
            )}
          >
            {t.label}
            {t.badge !== undefined && t.badge !== 0 && <Badge tone={t.badgeTone ?? 'info'}>{t.badge}</Badge>}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx('flex flex-col gap-1 text-xs font-medium text-muted', className)}>
      {label}
      {children}
      {hint && <span className="text-[12px] font-normal text-muted">{hint}</span>}
    </label>
  );
}

const inputCls = 'h-10 rounded-xl border border-line-strong bg-surface px-2.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20';
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(inputCls, 'pr-7', props.className)} />;
}
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />;
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className="inline-flex items-center gap-2 text-sm disabled:opacity-50">
      <span className={cx('relative h-6 w-11 rounded-full transition', checked ? 'bg-brand' : 'bg-line-strong')}>
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </span>
      {label && <span className="text-ink">{label}</span>}
    </button>
  );
}

export function Progress({ value, tone = 'info', className }: { value: number; tone?: Tone; className?: string }) {
  const c: Record<Tone, string> = { neutral: 'bg-muted', info: 'bg-brand', good: 'bg-good', warn: 'bg-[#d97706]', bad: 'bg-bad' };
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-line-soft', className)}>
      <div className={cx('h-full rounded-full transition-all', c[tone])} style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }} />
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
  const c = tone === 'bad' ? 'text-bad' : tone === 'good' ? 'text-good' : tone === 'warn' ? 'text-warn' : 'text-ink';
  return (
    <div className="rounded-2xl border border-line-soft bg-surface/80 px-3.5 py-3">
      <div className="text-[12px] font-medium text-muted">{label}</div>
      <div className={cx('tabular mt-1 text-[20px] font-semibold leading-tight tracking-[-0.02em]', c)}>{value}</div>
      {sub && <div className="tabular mt-0.5 text-[12px] text-muted">{sub}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose?: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open || !onClose) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fade-in fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgba(7,40,48,0.42)] p-2 backdrop-blur-[3px] sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div role="dialog" aria-modal="true" className={cx('pop-in my-auto w-full rounded-[22px] bg-surface shadow-2xl ring-1 ring-tint/[0.06]', wide ? 'max-w-5xl' : 'max-w-lg')}>
        <div className="flex items-center justify-between gap-3 border-b border-line/70 px-5 py-3.5">
          <h2 className="text-base font-semibold">{title}</h2>
          {onClose && (
            <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-canvas text-muted hover:bg-line/70 hover:text-ink" aria-label="Close">
              <Icon name="x" />
            </button>
          )}
        </div>
        <div className="max-h-[calc(75dvh/var(--zoom,1))] overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line/70 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return (
    <div className="mb-4 flex gap-3 rounded-xl border border-brand/20 bg-brand-soft px-4 py-3 text-sm text-brand-ink">
      <Icon name="lightbulb" className="mt-0.5 shrink-0 text-brand" />
      <div className="space-y-1">{children}</div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-line-strong bg-subtle px-4 py-6 text-center text-sm text-muted">{children}</div>;
}

/** Table helpers */
export const th = 'whitespace-nowrap border-b border-line bg-sunken px-3 py-2.5 text-left text-[12.5px] font-semibold text-muted';
export const thR = th + ' text-right';
export const td = 'border-b border-line-soft px-3 py-2.5 align-middle text-[13.5px]';
export const tdR = td + ' text-right tabular whitespace-nowrap';

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('scroll-x rounded-2xl border border-line', className)}>
      <table className="w-full border-collapse bg-surface [&_tbody_tr:last-child>td]:border-b-0 [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-subtle">{children}</table>
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 mt-1 flex flex-wrap items-end justify-between gap-2">
      <h4 className="text-sm font-semibold text-ink">{children}</h4>
      {right}
    </div>
  );
}

export function Money({ v, short, className }: { v: number; short?: (n: number) => string; className?: string }) {
  return <span className={cx('tabular', v < 0 && 'text-bad', className)}>{short ? short(v) : v}</span>;
}

/** SAP transaction code chip shown next to a title */
export function TCode({ children }: { children: ReactNode }) {
  return <span className="ml-1.5 rounded-md bg-shell px-1.5 py-0.5 align-middle font-mono text-[12px] font-semibold text-white">{children}</span>;
}

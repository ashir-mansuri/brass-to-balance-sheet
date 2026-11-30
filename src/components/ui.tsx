// Reusable Fiori-flavoured UI primitives.
import { useEffect, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type InputHTMLAttributes } from 'react';
import { Icon } from './icons';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Card({ title, subtitle, actions, children, className, bodyClass, guide }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string; guide?: string }) {
  return (
    <section data-guide={guide} className={cx('rounded-lg border border-line bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.02),0_2px_6px_rgba(0,0,0,0.05)]', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-3">
          <div>
            {title && <h3 className="text-[15px] font-semibold text-ink">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx('p-4', bodyClass)}>{children}</div>
    </section>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'positive';
export function Button({ variant = 'secondary', size = 'md', className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  const v: Record<Variant, string> = {
    primary: 'bg-brand text-white hover:bg-brand-dark border-brand',
    secondary: 'bg-white text-brand border-brand/40 hover:bg-brand-soft',
    ghost: 'bg-transparent text-brand border-transparent hover:bg-brand-soft',
    danger: 'bg-white text-bad border-bad/40 hover:bg-bad-soft',
    positive: 'bg-good text-white border-good hover:brightness-110',
  };
  return (
    <button
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition disabled:cursor-not-allowed disabled:opacity-45',
        size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-10 px-3.5 text-sm',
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
  neutral: 'bg-[#eef0f2] text-[#4a4d50]',
  info: 'bg-brand-soft text-brand-dark',
  good: 'bg-good-soft text-good',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
};
export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold', toneCls[tone], className)}>{children}</span>;
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; badge?: number | string; badgeTone?: Tone }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="scroll-x -mx-1 mb-4 flex gap-1 border-b border-line px-1" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            'relative flex h-11 shrink-0 items-center gap-2 px-3 text-sm font-medium transition',
            value === t.id ? 'text-brand after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:rounded-t after:bg-brand' : 'text-muted hover:text-ink',
          )}
        >
          {t.label}
          {t.badge !== undefined && t.badge !== 0 && <Badge tone={t.badgeTone ?? 'info'}>{t.badge}</Badge>}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx('flex flex-col gap-1 text-xs font-medium text-muted', className)}>
      {label}
      {children}
      {hint && <span className="text-[11px] font-normal text-muted">{hint}</span>}
    </label>
  );
}

const inputCls = 'h-10 rounded-md border border-[#bfc4c9] bg-white px-2.5 text-sm text-ink shadow-[inset_0_-1px_0_#bfc4c9] focus:border-brand focus:outline-none';
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(inputCls, 'pr-7', props.className)} />;
}
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />;
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className="inline-flex items-center gap-2 text-sm disabled:opacity-50">
      <span className={cx('relative h-6 w-11 rounded-full transition', checked ? 'bg-brand' : 'bg-[#bfc4c9]')}>
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </span>
      {label && <span className="text-ink">{label}</span>}
    </button>
  );
}

export function Progress({ value, tone = 'info', className }: { value: number; tone?: Tone; className?: string }) {
  const c: Record<Tone, string> = { neutral: 'bg-muted', info: 'bg-brand', good: 'bg-good', warn: 'bg-[#e9730c]', bad: 'bg-bad' };
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-[#e4e6e9]', className)}>
      <div className={cx('h-full rounded-full transition-all', c[tone])} style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }} />
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
  const c = tone === 'bad' ? 'text-bad' : tone === 'good' ? 'text-good' : tone === 'warn' ? 'text-warn' : 'text-ink';
  return (
    <div className="rounded-md border border-line bg-white px-3 py-2.5">
      <div className="text-[11px] font-medium text-muted">{label}</div>
      <div className={cx('tabular mt-0.5 text-lg font-semibold', c)}>{value}</div>
      {sub && <div className="tabular mt-0.5 text-[11px] text-muted">{sub}</div>}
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
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgba(29,45,62,0.55)] p-2 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div role="dialog" aria-modal="true" className={cx('my-auto w-full rounded-xl bg-white shadow-2xl', wide ? 'max-w-5xl' : 'max-w-lg')}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-base font-semibold">{title}</h2>
          {onClose && (
            <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-md text-muted hover:bg-canvas" aria-label="Close">
              <Icon name="x" />
            </button>
          )}
        </div>
        <div className="max-h-[75vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return (
    <div className="mb-4 flex gap-3 rounded-lg border border-brand/25 bg-brand-soft px-4 py-3 text-sm text-[#0b3f73]">
      <Icon name="lightbulb" className="mt-0.5 shrink-0 text-brand" />
      <div className="space-y-1">{children}</div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{children}</div>;
}

/** Table helpers */
export const th = 'whitespace-nowrap border-b border-line bg-[#f7f8f9] px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted';
export const thR = th + ' text-right';
export const td = 'border-b border-[#eef0f2] px-3 py-2 align-middle text-[13px]';
export const tdR = td + ' text-right tabular whitespace-nowrap';

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('scroll-x rounded-md border border-line', className)}>
      <table className="w-full border-collapse bg-white">{children}</table>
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
  return <span className="ml-1.5 rounded bg-shell/90 px-1.5 py-0.5 align-middle font-mono text-[10px] font-semibold text-white">{children}</span>;
}

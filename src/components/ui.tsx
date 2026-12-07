// Reusable UI primitives in a Fiori Horizon style: white cards on grey, one brand blue for actions.
import { useEffect, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type InputHTMLAttributes } from 'react';
import { Icon } from './icons';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Card({ title, subtitle, actions, children, className, bodyClass, guide }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string; guide?: string }) {
  return (
    <section data-guide={guide} className={cx('rounded-card bg-surface shadow-card', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-2 px-4 pb-2 pt-4">
          <div>
            {title && <h3 className="text-[15px] font-semibold text-ink">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-[13px] leading-snug text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx('px-4 pb-4 pt-2', bodyClass)}>{children}</div>
    </section>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'positive';

export function Button({ variant = 'secondary', size = 'md', className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  const v: Record<Variant, string> = {
    primary: 'bg-brand text-white font-semibold border-brand hover:bg-brand-dark hover:border-brand-dark',
    secondary: 'bg-surface text-brand-ink border-line-strong hover:bg-subtle hover:border-brand-ink',
    ghost: 'bg-transparent text-brand-ink border-transparent hover:bg-subtle',
    danger: 'bg-bad-soft text-bad border-bad/40 hover:border-bad',
    positive: 'bg-good-soft text-good border-good/40 hover:border-good',
  };

  return (
    <button
      className={cx(
        'inline-flex items-center justify-center gap-1.5 border font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        size === 'sm' ? 'h-[1.875rem] rounded-md px-2.5 text-[13px]' : 'h-9 rounded-lg px-4 text-[14px]',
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
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-[0.25rem] px-1.5 py-px text-[12px] font-semibold', toneCls[tone], className)}>{children}</span>;
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; badge?: number | string; badgeTone?: Tone }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="scroll-x mb-4 border-b border-line" role="tablist">
      <div className="flex min-w-max gap-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={value === t.id}
            onClick={() => onChange(t.id)}
            className={cx(
              'relative flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-[14px] transition-colors',
              value === t.id ? 'font-semibold text-brand-ink' : 'text-ink-2 hover:text-brand-ink',
            )}
          >
            {t.label}
            {t.badge !== undefined && t.badge !== 0 && <Badge tone={t.badgeTone ?? 'info'}>{t.badge}</Badge>}
            {value === t.id && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-sm bg-brand-ink" aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx('flex flex-col gap-1 text-[13px] text-muted', className)}>
      {label}
      {children}
      {hint && <span className="text-[12px] font-normal text-muted">{hint}</span>}
    </label>
  );
}

const inputCls = 'h-9 rounded-[0.25rem] border border-line-strong border-b-muted bg-surface px-2.5 text-[14px] text-ink hover:border-brand-ink focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand';

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(inputCls, 'pr-7', props.className)} />;
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />;
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className="inline-flex items-center gap-2 text-sm disabled:opacity-50">
      <span className={cx('relative h-5 w-9 rounded-full transition-colors', checked ? 'bg-brand-dark' : 'bg-[#788fa6]')}>
        <span className={cx('absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform', checked && 'translate-x-4')} />
      </span>
      {label && <span className="text-ink">{label}</span>}
    </button>
  );
}

export function Progress({ value, tone = 'info', className }: { value: number; tone?: Tone; className?: string }) {
  const c: Record<Tone, string> = { neutral: 'bg-muted', info: 'bg-brand', good: 'bg-good', warn: 'bg-coral', bad: 'bg-bad' };

  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-line-soft', className)}>
      <div className={cx('h-full origin-left rounded-full transition-transform', c[tone])} style={{ transform: `scaleX(${Math.max(0, Math.min(1, value))})` }} />
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
  const c = tone === 'bad' ? 'text-bad' : tone === 'good' ? 'text-good' : tone === 'warn' ? 'text-warn' : 'text-ink';

  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-2.5">
      <div className="text-[13px] text-muted">{label}</div>
      <div className={cx('tabular mt-0.5 text-[20px] font-normal leading-tight', c)}>{value}</div>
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
    <div className="fade-in fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-2 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div role="dialog" aria-modal="true" className={cx('pop-in my-auto w-full overflow-hidden rounded-card bg-surface shadow-lift', wide ? 'max-w-5xl' : 'max-w-lg')}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <h2 className="text-[16px] font-semibold text-ink">{title}</h2>
          {onClose && (
            <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg text-ink-2 hover:bg-subtle hover:text-ink" aria-label="Close">
              <Icon name="x" />
            </button>
          )}
        </div>
        <div className="max-h-[calc(75dvh/var(--zoom,1))] overflow-y-auto px-4 py-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-4 py-2.5">{footer}</div>}
      </div>
    </div>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return (
    <div className="mb-4 flex gap-3 rounded-lg border border-brand/60 bg-brand-soft px-4 py-2.5 text-[14px] text-ink" role="note">
      <Icon name="info" className="mt-0.5 shrink-0 text-brand-ink" />
      <div className="space-y-1">{children}</div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-4 py-6 text-center text-[14px] text-muted">{children}</div>;
}

/** Table helpers */
export const th = 'whitespace-nowrap border-b border-line-strong bg-sunken px-3 py-2.5 text-left text-[13px] font-semibold text-ink';
export const thR = th + ' text-right';
export const td = 'border-b border-line px-3 py-2.5 align-middle text-[14px]';
export const tdR = td + ' text-right tabular whitespace-nowrap';

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('scroll-x rounded-lg border border-line', className)}>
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
  return <span className="ml-1.5 rounded-[0.25rem] border border-line-strong px-1.5 py-px align-middle font-mono text-[12px] font-semibold text-muted">{children}</span>;
}

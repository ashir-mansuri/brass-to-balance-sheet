// Space navigation under the shell bar (Fiori launchpad style): My Home and one space per business area.
import { alerts } from '../../engine/selectors';
import type { ModuleId } from '../../engine/types';
import { useSim } from '../../hooks/useSimulation';
import { Icon } from '../icons';
import { cx } from '../ui';

export const MODULES: { id: ModuleId; code: string; label: string; icon: string; desc: string }[] = [
  { id: 'overview', code: 'Home', label: 'My Home', icon: 'home', desc: 'What needs you today, the key figures and every app' },
  { id: 'fico', code: 'FI/CO', label: 'Finance', icon: 'coins', desc: 'Profit and loss, balance sheet, cash, receivables and payables, GST, journal' },
  { id: 'mm', code: 'MM', label: 'Materials', icon: 'cart', desc: 'Stock, suppliers, purchase orders and supplier invoices' },
  { id: 'pp', code: 'PP/SCM', label: 'Production', icon: 'factory', desc: 'Planning, production orders, warehouses and shipments' },
  { id: 'sd', code: 'SD', label: 'Sales', icon: 'globe', desc: 'Prices, payment terms, credit, sales orders and customer requests' },
  { id: 'fx', code: 'TR', label: 'Treasury & FX', icon: 'chart', desc: 'Currency exposure, forward contracts and foreign-currency accounts' },
  { id: 'log', code: 'Log', label: 'Decision Log', icon: 'book', desc: 'Every decision you made, and your session report' },
];

/** Alerts that point to each space (info-level ones count only for Treasury & FX) */
export function useBadges() {
  const { state } = useSim();
  const al = alerts(state);

  return (m: ModuleId) => {
    if (m === 'overview' || m === 'log') return { n: 0, crit: false };
    const mine = al.filter((a) => a.module === m && (a.severity !== 'info' || m === 'fx'));

    return { n: mine.length, crit: mine.some((a) => a.severity === 'critical') };
  };
}

export function SpaceNav({ value, onChange }: { value: ModuleId; onChange: (m: ModuleId) => void }) {
  const badge = useBadges();

  return (
    <nav className="sticky top-[52px] z-20 border-b border-line bg-surface" aria-label="Spaces">
      <div className="scroll-x mx-auto flex max-w-[1440px] gap-1 px-2 sm:px-4" role="tablist">
        {MODULES.map((m) => {
          const active = value === m.id;
          const b = badge(m.id);

          return (
            <button
              key={m.id}
              role="tab"
              aria-selected={active}
              onClick={() => onChange(m.id)}
              className={cx('relative flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-[14px] transition-colors', active ? 'font-semibold text-brand-ink' : 'text-ink-2 hover:text-brand-ink')}
            >
              {m.label}
              {b.n > 0 && <span className={cx('tabular rounded-full px-1.5 text-[12px] font-semibold leading-[18px]', b.crit ? 'bg-bad text-white' : 'bg-subtle text-ink-2 ring-1 ring-inset ring-line')}>{b.n}</span>}
              {active && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-sm bg-brand-ink" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** Page header of a space (Fiori dynamic page): breadcrumb, icon, title and what the space holds */
export function PageHeader({ module, onMyHome }: { module: ModuleId; onMyHome: () => void }) {
  const m = MODULES.find((x) => x.id === module);

  if (!m) return null;

  return (
    <div className="border-b border-line bg-surface">
      <div className="mx-auto max-w-[1440px] px-3 py-3 sm:px-5">
        {module !== 'overview' && (
          <nav aria-label="Breadcrumb" className="mb-2 text-[13px]">
            <button onClick={onMyHome} className="text-brand-ink hover:underline">
              My Home
            </button>
            <span className="px-1.5 text-muted">/</span>
            <span className="text-ink-2">{m.label}</span>
          </nav>
        )}
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-subtle text-ink-2 ring-1 ring-inset ring-line" aria-hidden="true">
            <Icon name={m.icon} size={20} />
          </span>
          <div className="min-w-0">
            <h1 className="text-[20px] font-semibold leading-tight text-ink">
              {m.label} {module !== 'overview' && <span className="font-mono text-[13px] font-normal text-muted">{m.code}</span>}
            </h1>
            <p className="truncate text-[13px] text-muted">{m.desc}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

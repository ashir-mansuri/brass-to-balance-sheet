import { alerts } from '../../engine/selectors';
import type { ModuleId } from '../../engine/types';
import { useSim } from '../../hooks/useSimulation';
import { Icon } from '../icons';
import { cx } from '../ui';

export const MODULES: { id: ModuleId; code: string; label: string; icon: string }[] = [
  { id: 'overview', code: 'Home', label: 'Overview cockpit', icon: 'home' },
  { id: 'fico', code: 'FI/CO', label: 'Finance & Controlling', icon: 'coins' },
  { id: 'mm', code: 'MM', label: 'Materials Management', icon: 'cart' },
  { id: 'pp', code: 'PP/SCM', label: 'Production & Supply Chain', icon: 'factory' },
  { id: 'sd', code: 'SD', label: 'Sales & Distribution', icon: 'globe' },
  { id: 'log', code: 'Log', label: 'Decision log & report', icon: 'book' },
];

export function ModuleNav({ value, onChange }: { value: ModuleId; onChange: (m: ModuleId) => void }) {
  const { state } = useSim();
  const al = alerts(state);
  const count = (m: ModuleId) => al.filter((a) => a.module === m && a.severity !== 'info').length;
  const crit = (m: ModuleId) => al.some((a) => a.module === m && a.severity === 'critical');
  return (
    <nav className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <div className="scroll-x mx-auto flex max-w-[1500px] gap-1 px-2 sm:px-4" role="tablist">
        {MODULES.map((m) => {
          const n = m.id === 'overview' || m.id === 'log' ? 0 : count(m.id);
          const active = value === m.id;
          return (
            <button
              key={m.id}
              role="tab"
              aria-selected={active}
              onClick={() => onChange(m.id)}
              className={cx(
                'relative flex h-12 shrink-0 items-center gap-2 px-3 text-sm transition',
                active ? 'font-semibold text-brand after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:rounded-t after:bg-brand' : 'text-muted hover:text-ink',
              )}
            >
              <Icon name={m.icon} />
              <span className="font-semibold">{m.code}</span>
              <span className="hidden xl:inline">{m.id === 'overview' ? '' : m.label}</span>
              {n > 0 && <span className={cx('grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-bold text-white', crit(m.id) ? 'bg-bad' : 'bg-[#e9730c]')}>{n}</span>}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

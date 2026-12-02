// Navigation: a translucent sidebar on wide screens, a row of pills on phones.
import { kpis, alerts } from '../../engine/selectors';
import type { ModuleId } from '../../engine/types';
import { useSim } from '../../hooks/useSimulation';
import { inrShort, pct } from '../../lib/format';
import { Icon } from '../icons';
import { Count } from '../Count';
import { MODULE_COLOR } from '../theme';
import { cx } from '../ui';
import { BrandMark } from './ShellBar';

export const MODULES: { id: ModuleId; code: string; label: string; icon: string }[] = [
  { id: 'overview', code: 'Home', label: 'Overview', icon: 'home' },
  { id: 'fico', code: 'FI/CO', label: 'Finance', icon: 'coins' },
  { id: 'mm', code: 'MM', label: 'Materials', icon: 'cart' },
  { id: 'pp', code: 'PP/SCM', label: 'Production', icon: 'factory' },
  { id: 'sd', code: 'SD', label: 'Sales', icon: 'globe' },
  { id: 'fx', code: 'TR', label: 'Treasury & FX', icon: 'chart' },
  { id: 'log', code: 'Log', label: 'Decision Log', icon: 'book' },
];

/** Alerts that point to each workspace (info-level ones count only for Treasury & FX) */
function useBadges() {
  const { state } = useSim();
  const al = alerts(state);
  return (m: ModuleId) => {
    if (m === 'overview' || m === 'log') return { n: 0, crit: false };
    const mine = al.filter((a) => a.module === m && (a.severity !== 'info' || m === 'fx'));
    return { n: mine.length, crit: mine.some((a) => a.severity === 'critical') };
  };
}

function ModIcon({ id, icon, size = 26, active }: { id: ModuleId; icon: string; size?: number; active?: boolean }) {
  return (
    <span
      className={cx('grid shrink-0 place-items-center text-white transition', active ? 'shadow-[0_2px_6px_rgba(31,42,48,0.22)]' : 'shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]')}
      style={{ width: size, height: size, borderRadius: size * 0.3, background: MODULE_COLOR[id] }}
      aria-hidden="true"
    >
      <Icon name={icon} size={Math.round(size * 0.56)} />
    </span>
  );
}

export function Sidebar({ value, onChange, onStudent, onHome }: { value: ModuleId; onChange: (m: ModuleId) => void; onStudent: () => void; onHome: () => void }) {
  const { state } = useSim();
  const badge = useBadges();
  const k = kpis(state);
  const lateOrders = state.salesOrders.filter((o) => o.status === 'open' && o.dueDay < state.day).length;
  const initials = state.student.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  return (
    <aside className="sticky top-0 z-40 hidden h-[calc(100dvh/var(--zoom,1))] w-[250px] shrink-0 flex-col border-r border-surface/60 bg-surface/55 shadow-[1px_0_0_rgba(31,42,48,0.06)] backdrop-blur-2xl backdrop-saturate-150 lg:flex" aria-label="Workspaces">
      <button onClick={onHome} title="Home page" aria-label="Home page – Brass to Balance Sheet" className="mx-2 mb-2 mt-3 flex items-center gap-2.5 rounded-2xl px-2 py-2 text-left transition hover:bg-tint/[0.04]">
        <BrandMark size={34} />
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[14px] font-semibold tracking-[-0.01em] text-ink">Brass to Balance Sheet</div>
          <div className="truncate text-[12px] text-muted">Malabar Precision & Exports</div>
        </div>
      </button>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5" role="tablist" aria-orientation="vertical">
        {MODULES.map((m) => {
          const active = value === m.id;
          const b = badge(m.id);
          return (
            <button
              key={m.id}
              role="tab"
              aria-selected={active}
              onClick={() => onChange(m.id)}
              className={cx(
                'flex h-10 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-[14px] transition',
                active ? 'bg-surface font-semibold text-ink shadow-[0_1px_3px_rgba(31,42,48,0.10)] ring-1 ring-tint/[0.04]' : 'text-ink-2 hover:bg-surface/60',
              )}
            >
              <ModIcon id={m.id} icon={m.icon} active={active} />
              <span className="flex-1 truncate">{m.label}</span>
              {b.n > 0 && (
                <span className={cx('tabular min-w-5 rounded-full px-1.5 text-center text-[12px] font-semibold leading-5', b.crit ? 'bg-coral-soft text-coral-ink' : 'bg-tint/[0.05] text-muted')} aria-label={`${b.n} item${b.n > 1 ? 's' : ''} need attention`}>
                  {b.n}
                </span>
              )}
            </button>
          );
        })}
      </nav>
      <div className="m-2.5 space-y-1.5 rounded-2xl bg-surface/60 p-3 ring-1 ring-tint/[0.04]">
        <div className="flex items-baseline justify-between text-[12px]">
          <span className="text-muted">Cash</span>
          <span className={cx('tabular font-semibold', k.cash < 0 ? 'text-bad' : 'text-ink')}><Count value={k.cash} format={inrShort} /></span>
        </div>
        <div className="flex items-baseline justify-between text-[12px]">
          <span className="text-muted">On time (QTD)</span>
          <span className="tabular font-semibold text-ink">
            {k.otif === null ? '—' : pct(k.otif, 0)}
            {lateOrders > 0 && <span className="ml-1 font-semibold text-bad">· {lateOrders} late</span>}
          </span>
        </div>
        <button onClick={onStudent} className="mt-1 flex w-full items-center gap-2 rounded-xl px-1 py-1 text-left hover:bg-surface/80" title="Student details">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-shell text-[12px] font-semibold text-white">{initials || <Icon name="user" size={14} />}</span>
          <span className="truncate text-[12px] text-muted">{state.student.name || 'Add your name'}</span>
        </button>
      </div>
    </aside>
  );
}

/** Phones and tablets: a scrollable row of pills under the top bar */
export function MobileNav({ value, onChange }: { value: ModuleId; onChange: (m: ModuleId) => void }) {
  const badge = useBadges();
  return (
    <nav className="sticky top-[60px] z-20 border-b border-line/60 bg-canvas/80 backdrop-blur-xl lg:hidden" aria-label="Workspaces">
      <div className="scroll-x flex gap-1.5 px-3 py-2" role="tablist">
        {MODULES.map((m) => {
          const active = value === m.id;
          const b = badge(m.id);
          return (
            <button
              key={m.id}
              role="tab"
              aria-selected={active}
              onClick={() => onChange(m.id)}
              className={cx('flex h-9 shrink-0 items-center gap-1.5 rounded-full pl-1.5 pr-3 text-[13px] transition', active ? 'bg-surface font-semibold text-ink shadow-sm ring-1 ring-tint/[0.05]' : 'text-ink-2 hover:bg-surface/60')}
            >
              <ModIcon id={m.id} icon={m.icon} size={22} active={active} />
              {m.label}
              {b.n > 0 && <span className={cx('tabular rounded-full px-1.5 text-[12px] font-semibold leading-4', b.crit ? 'bg-coral-soft text-coral-ink' : 'bg-tint/[0.05] text-muted')}>{b.n}</span>}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

import { COMPANY } from '../../data/masterData';
import { dayInQuarter, dayNote, longDate, quarterLength, quarterOf } from '../../engine/calc';
import { kpis } from '../../engine/selectors';
import { SPEEDS, useSim } from '../../hooks/useSimulation';
import { inrShort, pct, signedShort } from '../../lib/format';
import { Icon } from '../icons';
import { cx, Progress } from '../ui';
import type { ReactNode } from 'react';

function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'warn' | 'bad' }) {
  return (
    <div className="min-w-[7.6rem] flex-1 border-line px-3 py-2 sm:border-r">
      <div className="text-[11px] font-medium text-muted">{label}</div>
      <div className={cx('tabular whitespace-nowrap text-[19px] font-semibold leading-tight', tone === 'bad' ? 'text-bad' : tone === 'warn' ? 'text-warn' : tone === 'good' ? 'text-good' : 'text-ink')}>{value}</div>
      {sub && <div className="tabular truncate text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

export function KpiBar({ onOpenDebrief, onOpenClosing }: { onOpenDebrief: () => void; onOpenClosing: () => void }) {
  const { state, dispatch, running, setRunning, speed, setSpeed } = useSim();
  const k = kpis(state);
  const b = state.balances;
  const q = quarterOf(state.day || 1);
  const dq = dayInQuarter(state.day);
  const qLen = quarterLength(q);
  const note = dayNote(state.day);
  const blocked = state.finished || state.pendingDebrief !== null || !!state.closing;
  const otifTone = k.otif === null ? undefined : k.otif < 0.85 ? 'bad' : k.otif < 0.95 ? 'warn' : 'good';
  const marginTone = k.opMargin === null ? undefined : k.opMargin < 0 ? 'bad' : k.opMargin < 0.08 ? 'warn' : 'good';
  return (
    <div data-guide="kpi" className="border-b border-line bg-white shadow-sm">
      <div className="mx-auto flex max-w-[1500px] flex-col lg:flex-row">
        <div className="grid grid-cols-2 sm:flex sm:flex-1 sm:flex-wrap">
          <Kpi
            label="Cash balance"
            value={inrShort(k.cash)}
            tone={k.cash < 0 ? 'bad' : undefined}
            sub={k.cash < 0 ? `Cash credit used · headroom ${inrShort(k.odHeadroom)} of ${inrShort(k.creditLimit)} DP` : `QTD change ${signedShort(k.cashDelta)}`}
          />
          <Kpi label="Working capital" value={inrShort(k.workingCapital)} sub="Current assets − current liabilities" />
          <Kpi label="Inventory value" value={inrShort(k.inventory)} sub={`RM ${inrShort(b.RM)} · WIP ${inrShort(b.WIP)} · FG ${inrShort(b.FG)}`} />
          <Kpi label="OTIF / fill (QTD)" value={k.otif === null ? '— / —' : `${Math.round(k.otif * 100)} / ${Math.round((k.fill ?? 0) * 100)} %`} tone={otifTone} sub={`Rolling 30-day OTIF ${pct(k.otif30, 0)}`} />
          <Kpi label={k.netGst >= 0 ? 'Net GST payable' : 'Net GST input credit'} value={inrShort(Math.abs(k.netGst))} sub={`Output ${inrShort(-b.GST_OUT)} · ITC ${inrShort(b.GST_ITC)}`} />
          <Kpi label="Op. margin (QTD)" value={pct(k.opMargin)} tone={marginTone} sub={`EBIT ${inrShort(k.ebit)}`} />
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line bg-[#fafbfc] px-3 py-2 lg:border-l lg:border-t-0">
          <div className="min-w-[9.5rem]">
            <div className="text-[11px] font-medium text-muted" title={note ?? undefined}>
              {COMPANY.fiscalYear} · {longDate(state.day)}
            </div>
            <div className="tabular text-[19px] font-semibold leading-tight">
              Q{q} · Day {dq}
              <span className="text-sm font-normal text-muted">/{qLen}</span>
            </div>
            <Progress value={dq / qLen} className="mt-1" />
            {note && <div className="mt-0.5 max-w-[11rem] truncate text-[10px] font-semibold text-warn">{note}</div>}
          </div>
          {state.closing ? (
            <button data-guide="close" onClick={onOpenClosing} className="inline-flex h-10 items-center gap-1.5 rounded-md bg-warn px-3 text-sm font-semibold text-white hover:opacity-90">
              <Icon name="book" /> Close Q{state.closing.quarter}
            </button>
          ) : state.pendingDebrief !== null ? (
            <button onClick={onOpenDebrief} className="inline-flex h-10 items-center gap-1.5 rounded-md bg-brand px-3 text-sm font-semibold text-white hover:bg-brand-dark">
              <Icon name="chart" /> Q{state.pendingDebrief} debrief
            </button>
          ) : (
            <button
              onClick={() => setRunning(!running)}
              disabled={blocked}
              className="inline-flex h-10 w-[6.2rem] items-center justify-center gap-1.5 rounded-md bg-brand px-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-40"
              aria-label={running ? 'Pause' : 'Play'}
            >
              <Icon name={running ? 'pause' : 'play'} /> {running ? 'Pause' : 'Play'}
            </button>
          )}
          <button
            data-guide="clock"
            onClick={() => dispatch({ type: 'TICK' })}
            disabled={running || blocked}
            title="Advance one day"
            className="inline-flex h-10 items-center gap-1 rounded-md border border-brand/40 bg-white px-2.5 text-sm font-medium text-brand hover:bg-brand-soft disabled:opacity-40"
          >
            <Icon name="next" size={16} /> Next day
          </button>
          <button
            onClick={() => dispatch({ type: 'TICK', days: 7 })}
            disabled={running || blocked}
            title="Advance 7 days (stops early for major events)"
            className="inline-flex h-10 items-center gap-1 rounded-md border border-brand/40 bg-white px-2.5 text-sm font-medium text-brand hover:bg-brand-soft disabled:opacity-40"
          >
            <Icon name="ff" size={16} /> +7 d
          </button>
          <div className="flex h-10 items-center rounded-md border border-line bg-white p-0.5" role="group" aria-label="Simulation speed">
            {SPEEDS.map((sp) => (
              <button
                key={sp.id}
                onClick={() => setSpeed(sp.id)}
                className={cx('h-8 rounded px-2 text-xs font-semibold', speed === sp.id ? 'bg-shell text-white' : 'text-muted hover:text-ink')}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

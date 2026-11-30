import { HUB_IDS, HUBS, REGIONS } from '../../data/masterData';
import { dateLabel } from '../../engine/calc';
import { alerts, capacityView, mrp, plQTD, plYTD } from '../../engine/selectors';
import type { ModuleId } from '../../engine/types';
import { marketLabel, monthLabel } from '../../engine/market';
import { useSim } from '../../hooks/useSimulation';
import { inrShort, num, pct } from '../../lib/format';
import { LineChart, SERIES, Sparkline } from '../charts';
import { Icon } from '../icons';
import { NewsList } from '../layout/NewsTicker';
import { ModuleHint } from '../layout/TutorialPanel';
import { Badge, Card, cx, Empty, Table, td, tdR, th, thR } from '../ui';
import type { ReactNode } from 'react';

function Tile({ code, title, sub, kpi, kpiLabel, footer, icon, onClick, tone, children }: {
  code: string; title: string; sub: string; kpi?: ReactNode; kpiLabel?: string; footer?: ReactNode; icon: string; onClick: () => void; tone?: 'bad' | 'warn' | 'good'; children?: ReactNode;
}) {
  return (
    <button onClick={onClick} className="group flex min-h-[11rem] flex-col rounded-lg border border-line bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-md">
      <div className="flex w-full items-start justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold tracking-wide text-brand">{code}</div>
          <div className="text-[15px] font-semibold leading-snug text-ink">{title}</div>
          <div className="mt-0.5 text-xs text-muted">{sub}</div>
        </div>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
          <Icon name={icon} />
        </span>
      </div>
      <div className="mt-auto pt-3">
        {children ?? (
          <>
            <div className={cx('tabular text-[28px] font-light leading-none', tone === 'bad' ? 'text-bad' : tone === 'warn' ? 'text-warn' : tone === 'good' ? 'text-good' : 'text-ink')}>{kpi}</div>
            <div className="mt-1 text-xs text-muted">{kpiLabel}</div>
          </>
        )}
        {footer && <div className="mt-2 border-t border-line pt-2 text-xs text-muted">{footer}</div>}
      </div>
    </button>
  );
}

const rolling = (vals: number[], w: number) => vals.map((_, i) => {
  const a = vals.slice(Math.max(0, i - w + 1), i + 1);
  return a.reduce((x, y) => x + y, 0) / a.length;
});

export function Overview({ onGo }: { onGo: (m: ModuleId) => void }) {
  const { state } = useSim();
  const q = plQTD(state);
  const y = plYTD(state);
  const al = alerts(state);
  const m = mrp(state);
  const low = m.materials.filter((x) => x.coverOnHand < 7).length;
  const openPOs = state.pos.filter((p) => p.status === 'open').length;
  const caps = HUB_IDS.map((h) => capacityView(state, h));
  const running = state.prodOrders.filter((o) => o.status === 'running').length;
  const waiting = state.prodOrders.filter((o) => o.status === 'waiting').length;
  const openSO = state.salesOrders.filter((o) => o.status === 'open');
  const late = openSO.filter((o) => o.dueDay < state.day).length;
  const pending = state.offers.filter((o) => o.status === 'pending').length;
  const hist = state.history.slice(-120);
  const hist60 = state.history.slice(-61);
  const fxHist = state.history.slice(-60);

  return (
    <div>
      <ModuleHint module="overview" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <Tile code="FI/CO" title="Finance & Controlling" sub="P&L · balance sheet · cash · FX · GST" icon="coins" kpi={inrShort(q.ebit)} kpiLabel="Operating profit this quarter" tone={q.ebit < 0 ? 'bad' : undefined} footer={`PAT year to date ${inrShort(y.pat)}`} onClick={() => onGo('fico')} />
        <Tile code="MM" title="Materials Management" sub="Stock · vendors · purchase orders · invoices" icon="cart" kpi={low} kpiLabel="materials with under 7 days on hand" tone={low ? 'warn' : 'good'} footer={`${openPOs} open purchase orders`} onClick={() => onGo('mm')} />
        <Tile code="PP/SCM" title="Production & Supply Chain" sub="MRP · batches · hubs · shipments" icon="factory" kpi={`${caps.map((c) => c.daysOfLoad.toFixed(1)).join(' / ')} d`} kpiLabel="released work queued: Kochi / Pune" tone={caps.some((c) => c.daysOfLoad < 1) ? 'warn' : undefined} footer={`${running} batches running · ${waiting} waiting for parts`} onClick={() => onGo('pp')} />
        <Tile code="SD" title="Sales & Distribution" sub="Pricing · credit management · orders" icon="globe" kpi={num(openSO.length)} kpiLabel="open sales orders" tone={late ? 'bad' : undefined} footer={<span className={late || pending ? 'font-semibold text-bad' : ''}>{late} late · {pending} customer request{pending === 1 ? '' : 's'} pending</span>} onClick={() => onGo('sd')} />
        <Tile code="FX" title="Treasury rates" sub={state.marketMode === 'HISTORY' ? 'Spot INR per unit · real FY 2025-26 moves' : 'Spot INR per unit · simulated market'} icon="chart" onClick={() => onGo('fico')}>
          {(['EUR', 'USD'] as const).map((c, i) => (
            <div key={c} className="flex items-center justify-between gap-2 py-0.5">
              <div>
                <div className="text-[11px] text-muted">{c}/INR</div>
                <div className="tabular text-xl font-light">{state.fx[c].toFixed(2)}</div>
              </div>
              <Sparkline values={fxHist.map((h) => (c === 'EUR' ? h.eur : h.usd))} color={SERIES[i]} width={96} />
            </div>
          ))}
        </Tile>
        <Tile code="LOG" title="Decision log & report" sub="For faculty submission" icon="book" kpi={num(state.decisions.length)} kpiLabel="decisions logged" footer="Download CSV / JSON" onClick={() => onGo('log')} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card guide="cash-chart" title="Cash balance" subtitle="Below zero = drawing the cash credit; the bank lends only up to drawing power (stock + young receivables)">
          <LineChart
            series={[
              { name: 'Cash', color: SERIES[0], values: hist.map((h) => h.cash) },
              { name: 'Usable credit limit (−drawing power)', color: '#bb0000', dashed: true, values: hist.map((h) => -(h.limit ?? state.market.odLimit)) },
            ]}
            x={hist.map((h) => h.day)}
            xFormat={dateLabel}
            format={inrShort}
          />
        </Card>
        <Card title="Customer demand vs shipments" subtitle="Units per day, 7-day average – a widening gap means a growing backlog">
          <LineChart
            series={[
              { name: 'Ordered', color: SERIES[0], values: rolling(state.history.map((h) => h.demand), 7).slice(-hist60.length) },
              { name: 'Shipped', color: SERIES[1], values: rolling(state.history.map((h) => h.shipped), 7).slice(-hist60.length) },
            ]}
            x={hist60.map((h) => h.day)}
            xFormat={dateLabel}
            format={(n) => num(n)}
          />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card guide="inbox" title="Situation inbox" subtitle={`${al.length} item${al.length === 1 ? '' : 's'} need attention`}>
          {al.length === 0 ? (
            <Empty>All clear – nothing urgent today.</Empty>
          ) : (
            <ul className="space-y-2">
              {al.slice(0, 9).map((a, i) => (
                <li key={i}>
                  <button onClick={() => onGo(a.module)} className="flex w-full items-start gap-2 rounded-md border border-line px-3 py-2 text-left text-[13px] hover:border-brand/50">
                    <Icon name={a.severity === 'info' ? 'info' : 'alert'} size={16} className={cx('mt-0.5 shrink-0', a.severity === 'critical' ? 'text-bad' : a.severity === 'warning' ? 'text-warn' : 'text-brand')} />
                    <span className="flex-1">{a.text}</span>
                    <Badge tone="neutral">{a.module.toUpperCase()}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card guide="market" title="Active disruptions & market effects" subtitle="Effects stay until their end day">
          {state.effects.length === 0 ? (
            <Empty>No active disruptions. Enjoy it while it lasts.</Empty>
          ) : (
            <ul className="space-y-2">
              {state.effects.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-2 rounded-md border border-line px-3 py-2 text-[13px]">
                  <span>{e.label}</span>
                  <Badge tone="warn">{e.end - state.day + 1} d left</Badge>
                </li>
              ))}
            </ul>
          )}
          <MarketPanel />
        </Card>
        <Card title="Latest news" subtitle={state.day ? `As of day ${state.day} (${dateLabel(state.day)})` : 'Before the year starts'}>
          <NewsList items={state.news.slice(-6).reverse()} />
        </Card>
      </div>

      {state.quarters.length > 0 && (
        <Card title="Quarter results" className="mt-4" bodyClass="p-0">
          <Table className="rounded-none border-0">
            <thead>
              <tr>
                <th className={th}>Quarter</th>
                <th className={thR}>Revenue</th>
                <th className={thR}>EBIT</th>
                <th className={thR}>Margin</th>
                <th className={thR}>Closing cash</th>
                <th className={thR}>OTIF</th>
                <th className={thR}>CCC (days)</th>
                <th className={thR}>Score</th>
              </tr>
            </thead>
            <tbody>
              {state.quarters.map((x) => (
                <tr key={x.quarter}>
                  <td className={td}>Q{x.quarter}</td>
                  <td className={tdR}>{inrShort(x.revenue)}</td>
                  <td className={cx(tdR, x.ebit < 0 && 'text-bad')}>{inrShort(x.ebit)}</td>
                  <td className={tdR}>{pct(x.opMargin)}</td>
                  <td className={cx(tdR, x.closingCash < 0 && 'text-bad')}>{inrShort(x.closingCash)}</td>
                  <td className={tdR}>{pct(x.otif, 0)}</td>
                  <td className={tdR}>{num(x.ccc)}</td>
                  <td className={tdR}>
                    <Badge tone={x.score >= 65 ? 'good' : x.score >= 50 ? 'warn' : 'bad'}>
                      {x.score} · {x.grade}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
      <p className="mt-3 text-xs text-muted">Hubs: {HUB_IDS.map((h) => `${HUBS[h].name} (${HUBS[h].port})`).join(' · ')}</p>
    </div>
  );
}

function MarketPanel() {
  const { state } = useSim();
  const m = state.market;
  const hist = state.marketMode === 'HISTORY';
  const metalNote = hist ? (m.metalsMonth === '2025-03' ? 'Mar 2025 avg' : `${monthLabel(m.metalsMonth)} avg`) : state.day > 30 ? 'last month avg' : 'opening';
  const rows: [string, string][] = [
    ['Container freight China → India', `${m.freightIndex.CN_IN.toFixed(2)}× April level`],
    ['Container freight Europe → India', `${m.freightIndex.EU_IN.toFixed(2)}× April level`],
    [`Copper · zinc · aluminium (${metalNote})`, `$${num(m.metals.cu)} · $${num(m.metals.zn)} · $${num(m.metals.al)} /t`],
    ['Brass core / enclosure list price vs April', `${signed((m.metalFactor.BRASS.INR * m.priceFactor.BRASS.domestic - 1) * 100)} % / ${signed((m.metalFactor.ENCL.INR * m.priceFactor.ENCL.domestic - 1) * 100)} %`],
    ['Repo · your cash-credit rate', `${(m.repoRate * 100).toFixed(2)} % · ${(m.odRate * 100).toFixed(2)} %`],
    ['MCU customs duty (BCD)', `${(m.bcd.MCU * 100).toFixed(1)} %`],
    ['Reputation', Object.entries(state.reputation).map(([r, v]) => `${REGIONS[r as keyof typeof REGIONS].short} ${Math.round(v)}`).join(' · ')],
  ];
  return (
    <div className="mt-3 rounded-md border border-line">
      <div className="flex items-center justify-between border-b border-line bg-[#fafbfc] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
        <span>Market today</span>
        <span className={hist ? 'text-warn' : ''}>{marketLabel(state.marketMode)}</span>
      </div>
      <dl className="divide-y divide-line text-[12px]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 px-3 py-1">
            <dt className="text-muted">{k}</dt>
            <dd className="tabular text-right">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
const signed = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`;

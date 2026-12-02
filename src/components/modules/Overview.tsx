import { useState } from 'react';
import { DP_DEBTOR_MARGIN, DP_STOCK_MARGIN, HUB_IDS, HUBS, MATERIALS, PRODUCTS, REGION_IDS, REGIONS, REGISTRATIONS } from '../../data/masterData';
import { creditLimit, dateLabel, fxOf } from '../../engine/calc';
import { liveScore } from '../../engine/debrief';
import { HEADS, REGS, settle, sumHeads } from '../../engine/gst';
import { alerts, buildBalanceSheet, capacityView, creditView, fxExposure, kpis, mrp, netGst, plQTD, workingCapital } from '../../engine/selectors';
import type { CashCategory, FxCurrency, ModuleId } from '../../engine/types';
import { marketLabel, monthLabel } from '../../engine/market';
import { requestNav } from '../../hooks/guideNav';
import { useSim } from '../../hooks/useSimulation';
import { inr, inrShort, money, num, pct, signedShort } from '../../lib/format';
import { LineChart, SERIES } from '../charts';
import { Icon } from '../icons';
import { MiniTable, Row, Section, Sheet } from '../Inspector';
import { NewsList } from '../layout/NewsTicker';
import { ModuleHint } from '../layout/TutorialPanel';
import { MODULE_COLOR, RING } from '../theme';
import { Badge, Card, cx, Empty, Table, td, tdR, th, thR } from '../ui';
import { CF_LABEL } from './FinanceWorkspace';
import { Bento, Chip, Pill, Spark, type Tone } from '../bento';
import { MARGIN_FROM } from './headlines';
import { Count } from '../Count';

/** Thin capsule that fills with colour only as released work builds up */
function Capsule({ label, days, sub }: { label: string; days: number; sub: string }) {
  const full = 5; // five days of released work fills the capsule
  const share = Math.max(0, Math.min(1, days / full));
  return (
    <div>
      <div className="flex items-baseline justify-between text-[12px]">
        <span className="font-medium text-ink">{label}</span>
        <span className="tabular text-muted">{days.toFixed(1)} days of work</span>
      </div>
      <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-tint/[0.06]">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${share * 100}%`, background: 'linear-gradient(90deg, #f0957f, #e5674f)' }} />
      </div>
      <div className="mt-0.5 text-[12px] text-muted">{sub}</div>
    </div>
  );
}

/** Three concentric rings like Apple's activity rings: profit, service, cash */
function Rings({ parts, size = 104 }: { parts: { profit: number; service: number; cash: number }; size?: number }) {
  const rings = [
    { r: 44, v: parts.profit, c: RING.profit },
    { r: 32, v: parts.service, c: RING.service },
    { r: 20, v: parts.cash, c: RING.cash },
  ];
  return (
    <svg width={size} height={size} viewBox="0 0 104 104" className="shrink-0" aria-hidden="true">
      {rings.map(({ r, v, c }) => {
        const len = 2 * Math.PI * r;
        return (
          <g key={r} transform="rotate(-90 52 52)">
            <circle cx="52" cy="52" r={r} fill="none" stroke={c} strokeOpacity="0.16" strokeWidth="9" />
            <circle cx="52" cy="52" r={r} fill="none" stroke={c} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${Math.max(0.001, Math.min(1, v)) * len} ${len}`} style={{ transition: 'stroke-dasharray 0.6s ease' }} />
          </g>
        );
      })}
    </svg>
  );
}

const rolling = (vals: number[], w: number) => vals.map((_, i) => {
  const a = vals.slice(Math.max(0, i - w + 1), i + 1);
  return a.reduce((x, y) => x + y, 0) / a.length;
});

const SEV_ICON = { critical: 'alert', warning: 'alert', info: 'info' } as const;
const MOD_ICON: Record<ModuleId, string> = { overview: 'home', fico: 'coins', mm: 'cart', pp: 'factory', sd: 'globe', fx: 'chart', log: 'book' };
const MOD_NAME: Record<ModuleId, string> = { overview: 'Overview', fico: 'Finance', mm: 'Materials', pp: 'Production', sd: 'Sales', fx: 'Treasury & FX', log: 'Decision log' };

type InspectId = 'cash' | 'score' | 'wc' | 'inv' | 'otif' | 'gst' | 'margin' | 'factory' | 'orders' | 'materials' | 'fx';

export function Overview({ onGo }: { onGo: (m: ModuleId) => void; onMessages?: () => void; onHints?: () => void }) {
  const { state } = useSim();
  const [ins, setIns] = useState<InspectId | null>(null);
  const k = kpis(state);
  const al = alerts(state);
  const m = mrp(state);
  const low = m.materials.filter((x) => x.coverOnHand < 7).length;
  const openPOs = state.pos.filter((p) => p.status === 'open').length;
  const caps = HUB_IDS.map((h) => capacityView(state, h));
  const openSO = state.salesOrders.filter((o) => o.status === 'open');
  const late = openSO.filter((o) => o.dueDay < state.day).length;
  const hist = state.history.slice(-120);
  const hist60 = state.history.slice(-61);
  const sc = liveScore(state);
  const ringParts = sc.started ? { profit: sc.parts.profit / 35, service: sc.parts.service / 30, cash: (sc.parts.liquidity + sc.parts.efficiency) / 35 } : { profit: 0, service: 0, cash: 0 };
  const limit = creditLimit(state);
  const cashTone: Tone = k.cash >= 0 ? 'good' : k.cash > -0.7 * limit ? 'warn' : 'bad';
  const cashLabel = k.cash >= 0 ? 'Healthy' : k.cash > -0.7 * limit ? 'Using cash credit' : k.cash > -limit ? 'Close to the bank limit' : 'Over the bank limit';
  const wc = workingCapital(state);
  const bs = buildBalanceSheet(state);
  const ca = bs.assets.filter((l) => !l.label.startsWith('Plant')).reduce((a, l) => a + l.value, 0);
  const cl = bs.liabilities.reduce((a, l) => a + l.value, 0);
  const gst = netGst(state);
  const otifTone: Tone = k.otif === null ? 'neutral' : k.otif >= 0.95 ? 'good' : k.otif >= 0.85 ? 'warn' : 'bad';
  const marginTone: Tone = k.opMargin === null ? 'neutral' : k.opMargin >= 0.18 ? 'good' : k.opMargin >= 0.08 ? 'warn' : 'bad';
  const eur = fxExposure(state, 'EUR');
  const busy = caps.reduce((a, c) => a + c.loadToday, 0) / caps.length;
  const idleFactory = state.prodOrders.every((o) => o.status === 'done') && caps.every((c) => c.daysOfLoad < 0.05);
  const plq = plQTD(state);
  const earlyMargin = plq.netRevenue < MARGIN_FROM;
  const st = state.stats;
  const stages = [
    { v: state.balances.RM, l: 'raw materials' },
    { v: state.balances.WIP, l: 'work in process' },
    { v: state.balances.FG, l: 'finished goods' },
  ].sort((a, b) => b.v - a.v);
  const scoreBits = [
    { l: 'Profit', c: RING.profit, v: sc.parts.profit, max: 35 },
    { l: 'On time', c: RING.service, v: sc.parts.service, max: 30 },
    { l: 'Cash', c: RING.cash, v: sc.parts.liquidity + sc.parts.efficiency, max: 35 },
  ];

  return (
    <div>
      <ModuleHint module="overview" />

      <div data-guide="kpi" className="grid grid-cols-12 gap-3 sm:gap-4">
        {/* Cash: the hero card with its chart */}
        <section data-guide="cash-chart" className="col-span-12 flex flex-col rounded-[22px] border border-surface/70 bg-surface/85 p-5 shadow-card backdrop-blur-xl xl:col-span-8 xl:row-span-2">
          <button onClick={() => setIns('cash')} className="group flex w-full flex-wrap items-end justify-between gap-3 text-left">
            <div>
              <div className="flex items-center gap-2 text-[13px] font-medium text-ink-2">
                <Chip module="fico" icon="coins" size={24} /> Cash Balance
              </div>
              <div className={cx('tabular mt-2 text-[44px] font-semibold leading-none tracking-[-0.035em]', k.cash < 0 ? 'text-bad' : 'text-ink')}><Count value={k.cash} format={inrShort} /></div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pb-1">
              <Pill tone={cashTone}>{cashLabel}</Pill>
              <Pill>{signedShort(k.cashDelta)} QTD</Pill>
              <span className="ml-1 text-[12px] font-medium text-brand-ink opacity-70 transition group-hover:opacity-100">Details ›</span>
            </div>
          </button>
          <div className="mt-4 flex-1">
            <LineChart
              series={[
                { name: 'Cash', color: SERIES[0], values: hist.map((h) => h.cash) },
                { name: 'Cash-credit limit', color: '#c8362b', dashed: true, values: hist.map((h) => -(h.limit ?? state.market.odLimit)) },
              ]}
              x={hist.map((h) => h.day)}
              xFormat={dateLabel}
              format={inrShort}
              height={250}
              area
              domain={[0, 2_50_00_000, -limit * 1.2]}
              bands={[
                { from: 0, to: -limit, color: 'rgba(233,176,74,0.10)', label: 'Using cash credit' },
                { from: -limit, to: -1e12, color: 'rgba(200,54,43,0.09)', label: 'Over the bank limit' },
              ]}
            />
          </div>
          <p className="mt-1 text-[12px] text-muted">Hover to see any day. Below ₹0 you are borrowing on cash credit; the dotted line is today's bank limit. Tap the number for the full calculation.</p>
        </section>

        {/* Board score rings */}
        <button onClick={() => setIns('score')} className="group col-span-12 flex items-center gap-4 rounded-[20px] border border-surface/70 bg-surface/80 p-4 text-left shadow-card backdrop-blur-xl transition hover:-translate-y-0.5 hover:bg-surface hover:shadow-lift sm:col-span-6 xl:col-span-4">
          <Rings parts={ringParts} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[13px] font-medium text-ink-2">
              <Chip module="overview" icon="flag" size={24} /> Board Score
            </div>
            <div className="tabular mt-2 text-[28px] font-semibold leading-none tracking-[-0.025em] text-ink">
              {sc.started ? <><Count value={sc.score} format={(n) => String(Math.round(n))} /> <span className={cx('text-[18px]', sc.score >= 65 ? 'text-good' : sc.score >= 50 ? 'text-warn' : 'text-bad')}>· {sc.grade}</span></> : <span className="text-[17px] text-muted">Starts on day 1</span>}
            </div>
            <ul className="mt-2.5 space-y-1 text-[12.5px]">
              {scoreBits.map((b) => (
                <li key={b.l} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: b.c }} />
                  <span className="text-ink-2">{b.l}</span>
                  <span className="tabular ml-auto text-muted">{sc.started ? `${b.v} / ${b.max}` : `– / ${b.max}`}</span>
                </li>
              ))}
            </ul>
          </div>
        </button>

        {/* Factory load */}
        <button onClick={() => setIns('factory')} className="group col-span-12 flex flex-col rounded-[20px] border border-surface/70 bg-surface/80 p-4 text-left shadow-card backdrop-blur-xl transition hover:-translate-y-0.5 hover:bg-surface hover:shadow-lift sm:col-span-6 xl:col-span-4">
          <div className="flex items-center gap-2 text-[13px] font-medium text-ink-2">
            <Chip module="pp" icon="factory" size={24} /> Factory Load
            <span className="tabular ml-auto text-[20px] font-semibold tracking-[-0.02em] text-ink">{Math.round(busy * 100)} %</span>
          </div>
          <div className="mt-3 space-y-2.5">
            {caps.map((c) => {
              const orders = state.prodOrders.filter((o) => o.hub === c.hub && o.status !== 'done');
              return <Capsule key={c.hub} label={HUBS[c.hub].name.split(' ')[0]} days={c.daysOfLoad} sub={idleFactory ? (state.prodOrders.length ? 'No work queued' : 'Nothing released yet') : `${orders.filter((o) => o.status === 'running').length} batches running · ${orders.filter((o) => o.status === 'waiting').length} waiting for parts`} />;
            })}
          </div>
          {idleFactory && <p className="mt-3 rounded-xl bg-coral-soft px-3 py-2 text-[12.5px] leading-snug text-coral-ink">{state.prodOrders.length ? 'Both plants have run out of released work and are still paying wages. Release the next production orders in Production.' : 'Both plants are idle and still paying wages. Release production orders in Production to start the first batches.'}</p>}
        </button>

        {/* One hero number per card */}
        <Bento className="col-span-6 md:col-span-4 xl:col-span-3" module="fico" icon="scale" title="Working Capital" hero={<Count value={wc} format={inrShort} />} pill={<Pill>Current ratio {cl > 0 ? (ca / cl).toFixed(1) : '—'}×</Pill>} onClick={() => setIns('wc')} />
        <Bento className="col-span-6 md:col-span-4 xl:col-span-3" module="mm" icon="box" title="Inventory" hero={<Count value={k.inventory} format={inrShort} />} visual={hist.length > 1 ? <Spark values={hist.map((h) => h.inv)} color="#b7862a" /> : undefined} pill={<Pill>{k.inventory > 0 ? `${pct(stages[0].v / k.inventory, 0)} ${stages[0].l}` : 'No stock'}</Pill>} onClick={() => setIns('inv')} />
        <Bento className="col-span-6 md:col-span-4 xl:col-span-3" module="sd" icon="truck" title="On-time Delivery" hero={k.otif === null ? 'No deliveries yet' : <Count value={k.otif * 100} format={(n) => `${Math.round(n)} %`} />} heroQuiet={k.otif === null} caption={k.otif === null ? 'Shows the share of orders delivered on time and in full' : `${num(st.ordersOTIF)} of ${num(st.ordersClosed)} delivered orders arrived on time and in full`} pill={late ? <Pill tone="bad">{late} open order{late === 1 ? '' : 's'} already late</Pill> : <Pill tone={otifTone}>{k.otif === null ? 'Nothing late so far' : otifTone === 'good' ? 'Healthy' : otifTone === 'warn' ? 'Watch' : 'At risk'}</Pill>} onClick={() => setIns('otif')} />
        <Bento className="col-span-6 md:col-span-4 xl:col-span-3" module="fico" icon="receipt" title={gst >= 0 ? 'Net GST Payable' : 'Net GST Credit'} hero={<Count value={Math.abs(gst)} format={inrShort} />} pill={<Pill>{gst >= 0 ? 'Filed on the 20th' : 'Input credit carried'}</Pill>} onClick={() => setIns('gst')} />
        <Bento className="col-span-6 md:col-span-4 xl:col-span-3" module="fico" icon="chart" title={earlyMargin ? 'Operating Profit so far' : 'Operating Margin'} hero={earlyMargin ? <Count value={plq.ebit} format={signedShort} /> : pct(k.opMargin ?? 0)} heroTone={earlyMargin ? undefined : (k.opMargin ?? 0) < 0 ? 'bad' : undefined} caption={earlyMargin ? `Too early for a margin – it appears once sales pass ${inrShort(MARGIN_FROM)} (now ${inrShort(plq.netRevenue)})` : undefined} pill={earlyMargin ? <Pill>Board target: 18 % margin</Pill> : <Pill tone={marginTone}>Board target 18 %</Pill>} onClick={() => setIns('margin')} />
        <Bento className="col-span-6 md:col-span-4 xl:col-span-3" module="sd" icon="globe" title="Open Orders" hero={<Count value={openSO.length} format={(n) => num(Math.round(n))} />} pill={openSO.length === 0 ? <Pill>No orders yet</Pill> : <Pill tone={late ? 'bad' : 'good'}>{late ? `${late} late` : 'All on time'}</Pill>} onClick={() => setIns('orders')} />
        <Bento className="col-span-6 md:col-span-4 xl:col-span-3" module="mm" icon="cart" title="Parts Running Low" hero={num(low)} caption="parts with under 7 days of stock" pill={<Pill tone={low ? 'warn' : 'good'}>{openPOs} purchase order{openPOs === 1 ? '' : 's'} open</Pill>} onClick={() => setIns('materials')} />
        <Bento className="col-span-6 md:col-span-4 xl:col-span-3" module="fx" icon="chart" title="EUR / INR" hero={state.fx.EUR.toFixed(2)} caption={`Open euro exposure ${inrShort(Math.abs(eur.netINR))}`} visual={state.history.length > 1 ? <Spark values={state.history.slice(-60).map((h) => h.eur)} color="#2f6fb0" /> : undefined} pill={<Pill tone={eur.hedgeRatio < 0.2 ? 'warn' : 'good'}>{pct(eur.hedgeRatio, 0)} hedged</Pill>} onClick={() => setIns('fx')} />

        <Card className="col-span-12 self-start xl:col-span-8" title="Customer demand vs shipments" subtitle="Units per day, 7-day average – a widening gap means a growing backlog">
          <LineChart
            series={[
              { name: 'Ordered', color: SERIES[0], values: rolling(state.history.map((h) => h.demand), 7).slice(-hist60.length) },
              { name: 'Shipped', color: SERIES[1], values: rolling(state.history.map((h) => h.shipped), 7).slice(-hist60.length) },
            ]}
            x={hist60.map((h) => h.day)}
            xFormat={dateLabel}
            format={(n) => num(n)}
            domain={[0, 50]}
          />
        </Card>
        <Card guide="inbox" className="col-span-12 xl:col-span-4" title="Situation inbox" subtitle={`${al.length} item${al.length === 1 ? '' : 's'} need attention`}>
          {al.length === 0 ? (
            <Empty>All clear – nothing urgent today.</Empty>
          ) : (
            <ul className="space-y-2">
              {al.slice(0, 5).map((a, i) => (
                <li key={i}>
                  <button onClick={() => { onGo(a.module); if (a.tab || a.target) requestNav({ module: a.module, tab: a.tab, target: a.target }); }} className="flex w-full items-start gap-3 rounded-2xl border border-line/70 bg-subtle px-3 py-2.5 text-left transition hover:border-line-strong hover:bg-surface">
                    <Chip module={a.module} icon={MOD_ICON[a.module]} size={26} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2 text-[12px] font-semibold uppercase tracking-wide text-muted">
                        {MOD_NAME[a.module]}
                        <span className={cx('inline-flex items-center gap-1 normal-case tracking-normal', a.severity === 'critical' ? 'text-bad' : a.severity === 'warning' ? 'text-warn' : 'text-brand-ink')}>
                          <Icon name={SEV_ICON[a.severity]} size={13} /> {a.severity === 'critical' ? 'Urgent' : a.severity === 'warning' ? 'Soon' : 'FYI'}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-ink">{a.text}</span>
                    </span>
                  </button>
                </li>
              ))}
              {al.length > 5 && <li className="px-1 text-[12px] text-muted">+ {al.length - 5} more – the sidebar badges show where.</li>}
            </ul>
          )}
        </Card>

        <Card guide="market" className="col-span-12 lg:col-span-6" title="Active disruptions & market" subtitle="Effects stay until their end day">
          {state.effects.length === 0 ? (
            <Empty>No active disruptions. Enjoy it while it lasts.</Empty>
          ) : (
            <ul className="space-y-2">
              {state.effects.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-2 rounded-xl border border-line/70 bg-subtle px-3 py-2 text-[13px]">
                  <span>{e.label}</span>
                  <Badge tone="warn">{e.end - state.day + 1} d left</Badge>
                </li>
              ))}
            </ul>
          )}
          <MarketPanel />
        </Card>
        <Card className="col-span-12 lg:col-span-6" title="Latest news" subtitle={state.day ? `As of ${dateLabel(state.day)}` : 'Before the year starts'}>
          <NewsList items={state.news.slice(-5).reverse()} />
        </Card>

        {state.quarters.length > 0 && (
          <Card title="Quarter results" className="col-span-12" bodyClass="p-0">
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
      </div>
      <p className="mt-3 text-xs text-muted">Hubs: {HUB_IDS.map((h) => `${HUBS[h].name} (${HUBS[h].port})`).join(' · ')}</p>

      {ins && <Inspector id={ins} onClose={() => setIns(null)} onGo={onGo} />}
    </div>
  );
}

// ── Inspector sheets ─────────────────────────────────────────
function Inspector({ id, onClose, onGo }: { id: InspectId; onClose: () => void; onGo: (m: ModuleId) => void }) {
  const { state } = useSim();
  const open = (module: ModuleId, tab?: string, target?: string, label?: string) => (
    <button
      onClick={() => {
        onClose();
        onGo(module);
        if (tab || target) requestNav({ module, tab, target });
      }}
      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-brand px-4 text-[14px] font-semibold text-white shadow-sm transition hover:bg-brand-dark active:scale-[0.99]"
    >
      {label ?? `Open ${MOD_NAME[module]}`} <Icon name="arrowRight" size={15} />
    </button>
  );
  const k = kpis(state);
  const b = state.balances;
  const limit = creditLimit(state);

  switch (id) {
    case 'cash': {
      const inventory = b.RM + b.WIP + b.FG;
      const paidStock = Math.max(0, inventory + b.AP + b.GRIR);
      const debtors = state.arItems.filter((i) => i.status === 'open' && state.day - i.day <= 90).reduce((a, i) => a + i.bookedINR, 0);
      const cats = Object.keys(CF_LABEL) as CashCategory[];
      return (
        <Sheet title="Cash & bank limit" subtitle={`${inrShort(k.cash)} today · ${signedShort(k.cashDelta)} this quarter`} icon="coins" color={MODULE_COLOR.fico} onClose={onClose} footer={open('fico', 'cash', 'fi-credit', 'Open cash flow')}>
          <Section title="Position today">
            <Row label="Cash & bank (INR)" value={inr(Math.max(0, b.CASH))} />
            <Row label="Cash credit in use" value={inr(Math.max(0, -b.CASH))} tone={b.CASH < 0 ? 'warn' : undefined} />
            <Row label="Usable limit (lower of sanctioned and drawing power)" value={inr(limit)} strong />
            <Row label="Headroom left" value={inr(k.odHeadroom)} tone={k.odHeadroom < limit * 0.3 ? 'bad' : 'good'} strong />
            <Row label="Cash-credit interest rate" value={`${(state.market.odRate * 100).toFixed(2)} % a year`} />
          </Section>
          <Section title="How the bank works out drawing power" note="Recalculated from the month-end stock statement. Only stock you have paid for and receivables younger than 90 days count.">
            <Row label="Paid-for stock (stock − unpaid suppliers − GR/IR)" value={inr(paidStock)} />
            <Row label={`× ${Math.round((1 - DP_STOCK_MARGIN) * 100)} %`} value={inr((1 - DP_STOCK_MARGIN) * paidStock)} indent />
            <Row label="Receivables up to 90 days" value={inr(debtors)} />
            <Row label={`× ${Math.round((1 - DP_DEBTOR_MARGIN) * 100)} %`} value={inr((1 - DP_DEBTOR_MARGIN) * debtors)} indent />
            <Row label="Drawing power on the last statement" value={inr(state.market.drawingPower)} strong />
            <Row label="Sanctioned limit" value={inr(state.market.odLimit)} />
          </Section>
          <Section title="Cash in and out this quarter">
            <Row label="Opening cash" value={inr(state.quarterOpeningCash)} strong />
            {cats.filter((c) => Math.abs(state.cashFlow[c]) >= 1).map((c) => (
              <Row key={c} label={CF_LABEL[c]} value={inr(state.cashFlow[c])} tone={state.cashFlow[c] < 0 ? 'bad' : undefined} indent />
            ))}
            <Row label="Cash today" value={inr(b.CASH)} strong />
          </Section>
        </Sheet>
      );
    }
    case 'score': {
      const sc = liveScore(state);
      const st = state.stats;
      return (
        <Sheet title="Board score this quarter" subtitle="The same rules the board uses at the quarter-end debrief" icon="flag" color={MODULE_COLOR.overview} onClose={onClose} footer={open('log', undefined, undefined, 'See past debriefs in the Decision log')}>
          <Section title={`Score so far: ${sc.started ? `${sc.score} / 100 · grade ${sc.grade}` : 'starts on day 1'}`} note="Grades: A ≥ 80 · B ≥ 65 · C ≥ 50 · D ≥ 35.">
            <Row label="Profit (35)" sub={`Operating margin ${pct(sc.opMargin)} – full marks at 18 %`} value={`${sc.parts.profit} / 35`} strong />
            <Row label="Service (30)" sub={`On time ${sc.otif === null ? '—' : pct(sc.otif, 0)} – scored from 70 % to 98 %`} value={`${sc.parts.service} / 30`} strong />
            <Row label="Liquidity (20)" sub={`${st.daysInOD} days on cash credit · ${st.daysOverLimit} days over the limit${st.msmeInterest > 1000 ? ' · MSME interest paid' : ''}`} value={`${sc.parts.liquidity} / 20`} strong />
            <Row label="Working capital (15)" sub={`Cash conversion cycle ${num(sc.ccc)} days – full marks at 45 or less`} value={`${sc.parts.efficiency} / 15`} strong />
          </Section>
        </Sheet>
      );
    }
    case 'wc': {
      const bs = buildBalanceSheet(state);
      const ca = bs.assets.filter((l) => !l.label.startsWith('Plant'));
      const caT = ca.reduce((a, l) => a + l.value, 0);
      const clT = bs.liabilities.reduce((a, l) => a + l.value, 0);
      return (
        <Sheet title="Working capital" subtitle={`${inrShort(caT - clT)} = current assets − current liabilities`} icon="scale" color={MODULE_COLOR.fico} onClose={onClose} footer={open('fico', 'bs', undefined, 'Open the balance sheet')}>
          <Section title="Current assets">
            {ca.filter((l) => Math.abs(l.value) >= 1).map((l) => <Row key={l.label} label={l.label} value={inr(l.value)} indent={l.indent} />)}
            <Row label="Total" value={inr(caT)} strong />
          </Section>
          <Section title="Current liabilities" note={`Current ratio ${clT > 0 ? (caT / clT).toFixed(2) : '—'} : 1`}>
            {bs.liabilities.filter((l) => Math.abs(l.value) >= 1).map((l) => <Row key={l.label} label={l.label} value={inr(l.value)} />)}
            <Row label="Total" value={inr(clT)} strong />
          </Section>
        </Sheet>
      );
    }
    case 'inv': {
      const plan = mrp(state);
      return (
        <Sheet title="Inventory" subtitle={`${inrShort(k.inventory)} at moving-average cost`} icon="box" color={MODULE_COLOR.mm} onClose={onClose} footer={open('mm', 'stock', 'mm-stock', 'Open stock & reorder points')}>
          <Section title="Value by stage">
            <Row label="Raw materials (RM)" value={inr(b.RM)} />
            <Row label="Work in process (WIP)" value={inr(b.WIP)} />
            <Row label="Finished goods (FG)" value={inr(b.FG)} />
            <Row label="Total" value={inr(k.inventory)} strong />
          </Section>
          <Section title="Units by plant" note="Components must be at the same plant as the production order.">
            <MiniTable
              head={['Item', ...HUB_IDS.map((h) => HUBS[h].name.split(' ')[0]), 'Days of cover']}
              rows={[
                ...plan.materials.map((x) => [MATERIALS[x.material].name, ...HUB_IDS.map((h) => num(state.inventory[h][x.material])), x.coverOnHand >= 99 ? '99+' : x.coverOnHand.toFixed(1)]),
                ...plan.products.map((x) => [PRODUCTS[x.product].name, ...HUB_IDS.map((h) => num(state.inventory[h][x.product])), Math.max(0, x.cover).toFixed(1)]),
              ]}
            />
          </Section>
        </Sheet>
      );
    }
    case 'otif': {
      const st = state.stats;
      const cv = creditView(state);
      return (
        <Sheet title="On-time delivery" subtitle="OTIF = orders delivered on time and in full" icon="truck" color={MODULE_COLOR.sd} onClose={onClose} footer={open('sd', 'orders', 'sd-orders', 'Open sales orders')}>
          <Section title="This quarter">
            <Row label="Orders closed" value={num(st.ordersClosed)} />
            <Row label="Delivered on time and in full" value={num(st.ordersOTIF)} />
            <Row label="OTIF" value={k.otif === null ? '—' : pct(k.otif, 0)} strong tone={k.otif !== null && k.otif < 0.85 ? 'bad' : undefined} />
            <Row label="Fill rate (units on time)" value={k.fill === null ? '—' : pct(k.fill, 0)} />
            <Row label="Rolling 30 days" value={pct(k.otif30, 0)} />
          </Section>
          <Section title="Open orders by customer" note="Late orders cost late-delivery penalties (LD), reputation and future demand.">
            <MiniTable
              head={['Customer', 'Open', 'Late', 'Credit-blocked', 'Reputation']}
              rows={REGION_IDS.map((r) => {
                const os = state.salesOrders.filter((o) => o.status === 'open' && o.region === r);
                return [REGIONS[r].customer, num(os.length), num(os.filter((o) => o.dueDay < state.day).length), num(cv.find((c) => c.region === r)?.blockedCount ?? 0), Math.round(state.reputation[r])];
              })}
            />
          </Section>
        </Sheet>
      );
    }
    case 'gst': {
      return (
        <Sheet title="GST position" subtitle="Each state registration (GSTIN) has its own ledgers; GSTR-3B is filed on the 20th" icon="receipt" color={MODULE_COLOR.fico} onClose={onClose} footer={open('fico', 'gst', 'fi-gst', 'Open GST & export incentives')}>
          {REGS.map((reg) => {
            const L = state.gst.reg[reg];
            const sim = settle(L.out, L.itc);
            return (
              <Section key={reg} title={`${REGISTRATIONS[reg].name} · ${REGISTRATIONS[reg].gstin}`} note={`Credit left after set-off ${inr(sumHeads(sim.creditLeft))}. Credit in one state cannot pay tax in the other.`}>
                <MiniTable head={['Head', 'Output tax', 'Input credit', 'Cash if filed today']} rows={[...HEADS.map((h) => [h, inr(L.out[h]), inr(L.itc[h]), inr(sim.cash[h])]), [<b key="t">Total</b>, inr(sumHeads(L.out)), inr(sumHeads(L.itc)), <b key="c">{inr(sumHeads(sim.cash))}</b>]]} />
              </Section>
            );
          })}
        </Sheet>
      );
    }
    case 'margin': {
      const pl = plQTD(state);
      return (
        <Sheet title="Operating margin" subtitle={`EBIT ${inrShort(pl.ebit)} on net revenue ${inrShort(pl.netRevenue)} this quarter`} icon="chart" color={MODULE_COLOR.fico} onClose={onClose} footer={open('fico', 'pl', 'fi-pl', 'Open profit & loss')}>
          <Section title="Profit and loss, quarter to date">
            {pl.lines.filter((l) => Math.abs(l.value) >= 1 || l.level === 0).map((l) => (
              <Row key={l.key} label={l.label} value={inr(l.value)} strong={l.level === 0} indent={l.level === 2} tone={l.value < 0 && l.level === 0 ? 'bad' : undefined} />
            ))}
          </Section>
        </Sheet>
      );
    }
    case 'factory': {
      return (
        <Sheet title="Factory load" subtitle="Released production work queued at each plant" icon="factory" color={MODULE_COLOR.pp} onClose={onClose} footer={open('pp', 'prod', 'pp-capacity', 'Open production orders')}>
          {HUB_IDS.map((h) => {
            const c = capacityView(state, h);
            const orders = state.prodOrders.filter((o) => o.hub === h && o.status !== 'done');
            return (
              <Section key={h} title={HUBS[h].name} note="Paid hours that are not used become idle-labour cost.">
                <Row label="Regular hours per working day" value={num(c.regular)} />
                <Row label="Overtime hours per day" value={state.settings.overtime[h] ? num(c.ot) : 'off'} />
                <Row label="Released work (hours)" value={num(c.running)} />
                <Row label="Days of work queued" value={c.daysOfLoad.toFixed(1)} strong tone={c.daysOfLoad < 1 ? 'warn' : undefined} />
                <Row label="Batches running / waiting for parts" value={`${orders.filter((o) => o.status === 'running').length} / ${orders.filter((o) => o.status === 'waiting').length}`} />
                <Row label="Overtime used this quarter" value={`${num(c.otUsed)} of ${num(c.otCap)} h`} />
              </Section>
            );
          })}
        </Sheet>
      );
    }
    case 'orders': {
      return (
        <Sheet title="Open sales orders" subtitle="Orders ship automatically when stock is available" icon="globe" color={MODULE_COLOR.sd} onClose={onClose} footer={open('sd', 'orders', 'sd-orders', 'Open sales orders')}>
          <Section title="By customer">
            <MiniTable
              head={['Customer', 'Orders', 'Late', 'Units to ship', 'Value']}
              rows={REGION_IDS.map((r) => {
                const os = state.salesOrders.filter((o) => o.status === 'open' && o.region === r);
                const units = os.reduce((a, o) => a + o.qty - o.shipped, 0);
                const value = os.reduce((a, o) => a + (o.qty - o.shipped) * o.priceFC * fxOf(state, o.currency), 0);
                return [REGIONS[r].customer, num(os.length), num(os.filter((o) => o.dueDay < state.day).length), num(units), inrShort(value)];
              })}
            />
          </Section>
          <Section title="Credit limits">
            {creditView(state).map((c) => (
              <Row key={c.region} label={REGIONS[c.region].customer} sub={c.blockedCount ? `${c.blockedCount} order(s) credit-blocked` : undefined} value={`${pct(c.utilisation, 0)} used`} tone={c.utilisation > 0.9 ? 'bad' : c.utilisation > 0.7 ? 'warn' : undefined} />
            ))}
          </Section>
        </Sheet>
      );
    }
    case 'materials': {
      const plan = mrp(state);
      return (
        <Sheet title="Parts and purchase orders" subtitle="Stock on hand against daily use, with what is already on order" icon="cart" color={MODULE_COLOR.mm} onClose={onClose} footer={open('mm', 'stock', 'mm-stock', 'Open stock & reorder points')}>
          <Section title="Cover" note="Domestic suppliers deliver in 4–6 days; imports take 20–34 days.">
            <MiniTable head={['Part', 'On hand', 'On order', 'Use / day', 'Days on hand']} rows={plan.materials.map((x) => [MATERIALS[x.material].name, num(x.stock), num(x.ordered), num(x.usagePerDay), x.coverOnHand >= 99 ? '99+' : x.coverOnHand.toFixed(1)])} />
          </Section>
          <Section title="Open purchase orders">
            {state.pos.filter((p) => p.status === 'open').slice(0, 8).map((p) => (
              <Row key={p.id} label={`${p.id} · ${MATERIALS[p.materialId].name}`} sub={`${num(p.qty)} units`} value={`due ${dateLabel(p.promisedEta)}`} />
            ))}
            {!state.pos.some((p) => p.status === 'open') && <Row label="No open purchase orders" value="" />}
          </Section>
        </Sheet>
      );
    }
    case 'fx': {
      const ex = (['EUR', 'USD'] as FxCurrency[]).map((c) => fxExposure(state, c));
      return (
        <Sheet title="Currency exposure" subtitle={`EUR/INR ${state.fx.EUR.toFixed(2)} · USD/INR ${state.fx.USD.toFixed(2)}`} icon="chart" color={MODULE_COLOR.fx} onClose={onClose} footer={open('fx', undefined, 'fi-forward', 'Open Treasury & FX')}>
          <Section title="Open exposure" note="Positive net = you will receive foreign currency; a stronger rupee would cost you money. Forwards fix the rate for part of it.">
            <MiniTable
              head={['', 'EUR', 'USD']}
              rows={[
                ['Receivables', money(ex[0].ar, 'EUR'), money(ex[1].ar, 'USD')],
                ['Open export orders', money(ex[0].backlog, 'EUR'), money(ex[1].backlog, 'USD')],
                ['EEFC balance', money(ex[0].eefc, 'EUR'), money(ex[1].eefc, 'USD')],
                ['Payables & open import POs', money(-(ex[0].ap + ex[0].po), 'EUR'), money(-(ex[1].ap + ex[1].po), 'USD')],
                ['Forwards (sold − bought)', money(-(ex[0].sold - ex[0].bought), 'EUR'), money(-(ex[1].sold - ex[1].bought), 'USD')],
                [<b key="n">Net open</b>, <b key="e">{money(ex[0].net, 'EUR')}</b>, <b key="u">{money(ex[1].net, 'USD')}</b>],
                ['Net in ₹', inrShort(ex[0].netINR), inrShort(ex[1].netINR)],
                ['Hedged share of inflows', pct(ex[0].hedgeRatio, 0), pct(ex[1].hedgeRatio, 0)],
              ]}
            />
          </Section>
        </Sheet>
      );
    }
  }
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
    <div className="mt-3 overflow-hidden rounded-xl border border-line">
      <div className="flex items-center justify-between border-b border-line bg-subtle px-3 py-1.5 text-[12px] font-semibold uppercase tracking-wide text-muted">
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

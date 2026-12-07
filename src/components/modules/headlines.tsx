// Headline cards at the top of each workspace: four numbers that matter most there.
// Tapping a card opens the tab (or scrolls to the panel) that explains it.
import { HUB_IDS, HUBS, MATERIALS, PRODUCTS, REGION_IDS, REGIONS } from '../../data/masterData';
import { dateLabel } from '../../engine/calc';
import { capacityView, creditView, fxExposure, kpis, mrp, plQTD } from '../../engine/selectors';
import { requestNav } from '../../hooks/guideNav';
import { useSim } from '../../hooks/useSimulation';
import { inrShort, num, pct, plural, signedShort } from '../../lib/format';
import { Bento, Pill, Spark } from '../bento';
import { Count } from '../Count';
import type { ReactNode } from 'react';

/** A margin on a handful of early invoices says little: show operating profit in ₹ until sales pass this */
export const MARGIN_FROM = 50_00_000;

const money = (v: number) => <Count value={v} format={inrShort} />;
const count = (v: number) => <Count value={v} format={(n) => num(Math.round(n))} />;

function Row({ children }: { children: ReactNode }) {
  return <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;
}

export function FinanceHeadlines({ onTab }: { onTab: (t: 'pl' | 'aging') => void }) {
  const { state: s } = useSim();
  const pl = plQTD(s);
  const early = pl.netRevenue < MARGIN_FROM;
  const margin = pl.netRevenue > 0 ? pl.ebit / pl.netRevenue : 0;
  const arOverdue = s.arItems.filter((i) => i.status === 'open' && i.dueDay < s.day).length;
  const apOverdue = s.apItems.filter((i) => i.status === 'open' && i.dueDay < s.day).length;
  const holds = Object.keys(s.vendorHold).length;

  return (
    <Row>
      <Bento compact module="fico" icon="chart" title="Net revenue this quarter" hero={money(pl.netRevenue)} pill={<Pill>After penalties and claims</Pill>} onClick={() => onTab('pl')} />
      <Bento
        compact
        module="fico"
        icon="scale"
        title="Operating profit"
        hero={<Count value={pl.ebit} format={signedShort} />}
        heroTone={!early && pl.ebit < 0 ? 'bad' : undefined}
        pill={early ? <Pill>Too early for a margin</Pill> : <Pill tone={margin >= 0.18 ? 'good' : margin >= 0.08 ? 'warn' : 'bad'}>{pct(margin)} margin · target 18 %</Pill>}
        onClick={() => onTab('pl')}
      />
      <Bento compact module="fico" icon="receipt" title="Customers owe us" hero={money(s.balances.AR)} pill={arOverdue ? <Pill tone="bad">{plural(arOverdue, 'invoice')} overdue</Pill> : <Pill tone="good">Nothing overdue</Pill>} onClick={() => onTab('aging')} />
      <Bento
        compact
        module="fico"
        icon="coins"
        title="We owe suppliers"
        hero={money(-s.balances.AP)}
        pill={holds ? <Pill tone="bad">{plural(holds, 'supplier')} on delivery hold</Pill> : apOverdue ? <Pill tone="warn">{plural(apOverdue, 'invoice')} past due</Pill> : <Pill tone="good">All within terms</Pill>}
        onClick={() => onTab('aging')}
      />
    </Row>
  );
}

export function MaterialsHeadlines({ onTab }: { onTab: (t: 'stock' | 'orders' | 'miro') => void }) {
  const { state: s } = useSim();
  const m = mrp(s);
  const low = m.materials.filter((x) => x.coverOnHand < 7).length;
  const lowest = [...m.materials].sort((a, b) => a.coverOnHand - b.coverOnHand)[0];
  const open = s.pos.filter((p) => p.status === 'open');
  const late = open.filter((p) => p.promisedEta < s.day).length;
  const blocked = s.pos.filter((p) => p.invoice?.status === 'blocked').length;

  return (
    <Row>
      <Bento compact module="mm" icon="box" title="Raw-material stock" hero={money(s.balances.RM)} pill={low ? <Pill tone="warn">{plural(low, 'part')} under 7 days</Pill> : <Pill tone="good">All parts above 7 days</Pill>} onClick={() => onTab('stock')} />
      <Bento
        compact
        module="mm"
        icon="alert"
        title="Shortest cover"
        hero={lowest ? (lowest.coverOnHand >= 99 ? '99+ days' : `${lowest.coverOnHand.toFixed(1)} days`) : '—'}
        caption={lowest ? MATERIALS[lowest.material].name : undefined}
        pill={lowest && lowest.coverOnHand < 7 ? <Pill tone="warn">Order soon</Pill> : <Pill tone="good">Comfortable</Pill>}
        onClick={() => onTab('stock')}
      />
      <Bento compact module="mm" icon="cart" title="Open purchase orders" hero={count(open.length)} pill={open.length === 0 ? <Pill>None open</Pill> : late ? <Pill tone="bad">{late} past the promised date</Pill> : <Pill tone="good">On schedule</Pill>} onClick={() => onTab('orders')} />
      <Bento compact module="mm" icon="receipt" title="Supplier invoices on hold" hero={count(blocked)} pill={blocked ? <Pill tone="bad">Three-way match failed</Pill> : <Pill tone="good">All matched</Pill>} onClick={() => onTab('miro')} />
    </Row>
  );
}

export function ProductionHeadlines({ onTab }: { onTab: (t: 'mrp' | 'prod') => void }) {
  const { state: s } = useSim();
  const caps = HUB_IDS.map((h) => capacityView(s, h));
  const busy = caps.reduce((a, c) => a + c.loadToday, 0) / caps.length;
  const orders = s.prodOrders.filter((o) => o.status !== 'done');
  const running = orders.filter((o) => o.status === 'running').length;
  const waiting = orders.filter((o) => o.status === 'waiting').length;
  const fg = [...mrp(s).products].sort((a, b) => a.cover - b.cover)[0];
  const otUsed = caps.reduce((a, c) => a + c.otUsed, 0);
  const otCap = caps.reduce((a, c) => a + c.otCap, 0);
  const otOn = HUB_IDS.filter((h) => s.settings.overtime[h]).length;

  return (
    <Row>
      <Bento
        compact
        module="pp"
        icon="factory"
        title="Factory load today"
        hero={<Count value={busy * 100} format={(n) => `${Math.round(n)} %`} />}
        pill={<Pill tone={busy < 0.5 ? 'warn' : 'good'}>{caps.map((c) => `${HUBS[c.hub].name.split(' ')[0]} ${c.daysOfLoad.toFixed(1)} d`).join(' · ')}</Pill>}
        onClick={() => onTab('prod')}
      />
      <Bento compact module="pp" icon="box" title="Production orders" hero={count(orders.length)} caption={`${running} running · ${waiting} waiting for parts`} pill={waiting ? <Pill tone="warn">{waiting} waiting for parts</Pill> : orders.length ? <Pill tone="good">All have their parts</Pill> : <Pill tone="warn">Nothing released</Pill>} onClick={() => onTab('prod')} />
      <Bento
        compact
        module="pp"
        icon="truck"
        title="Finished-goods cover"
        hero={fg ? `${Math.max(0, fg.cover).toFixed(1)} days` : '—'}
        caption={fg ? `${PRODUCTS[fg.product].name} (the lower of the two)` : undefined}
        pill={fg && fg.cover < 5 ? <Pill tone="warn">Schedule production</Pill> : <Pill tone="good">Covered</Pill>}
        onClick={() => onTab('mrp')}
      />
      <Bento compact module="pp" icon="clock" title="Overtime this quarter" hero={`${num(otUsed)} h`} caption={`of ${num(otCap)} h legal cap`} pill={<Pill>{otOn ? `On at ${otOn} plant${otOn > 1 ? 's' : ''}` : 'Overtime off'}</Pill>} onClick={() => onTab('prod')} />
    </Row>
  );
}

export function SalesHeadlines({ onTab }: { onTab: (t: 'orders' | 'credit' | 'pricing') => void }) {
  const { state: s } = useSim();
  const k = kpis(s);
  const open = s.salesOrders.filter((o) => o.status === 'open');
  const late = open.filter((o) => o.dueDay < s.day).length;
  const blocked = creditView(s).reduce((a, c) => a + c.blockedCount, 0);
  const weakest = [...REGION_IDS].sort((a, b) => s.reputation[a] - s.reputation[b])[0];
  const rep = s.reputation[weakest];

  return (
    <Row>
      <Bento compact module="sd" icon="globe" title="Open sales orders" hero={count(open.length)} pill={open.length === 0 ? <Pill>No orders yet</Pill> : late ? <Pill tone="bad">{late} late</Pill> : <Pill tone="good">All on time</Pill>} onClick={() => onTab('orders')} />
      <Bento
        compact
        module="sd"
        icon="truck"
        title="On-time delivery"
        hero={k.otif === null ? 'No deliveries yet' : <Count value={k.otif * 100} format={(n) => `${Math.round(n)} %`} />}
        heroQuiet={k.otif === null}
        pill={late ? <Pill tone="bad">{late} open already late</Pill> : <Pill tone={k.otif === null || k.otif >= 0.95 ? 'good' : k.otif >= 0.85 ? 'warn' : 'bad'}>{k.otif === null ? 'Nothing late so far' : 'Delivered orders'}</Pill>}
        onClick={() => onTab('orders')}
      />
      <Bento compact module="sd" icon="scale" title="Credit-blocked orders" hero={count(blocked)} pill={blocked ? <Pill tone="bad">Held by the credit check</Pill> : <Pill tone="good">None blocked</Pill>} onClick={() => onTab('credit')} />
      <Bento
        compact
        module="sd"
        icon="user"
        title="Weakest reputation"
        hero={<Count value={rep} format={(n) => `${Math.round(n)} / 100`} />}
        caption={REGIONS[weakest].customer}
        pill={<Pill tone={rep < 50 ? 'bad' : rep < 70 ? 'warn' : 'good'}>{rep < 50 ? 'Demand at risk' : rep < 70 ? 'Watch' : 'Strong'}</Pill>}
        onClick={() => onTab('pricing')}
      />
    </Row>
  );
}

export function TreasuryHeadlines() {
  const { state: s } = useSim();
  const eur = fxExposure(s, 'EUR');
  const usd = fxExposure(s, 'USD');
  const open = s.forwards.filter((f) => f.status === 'open');
  const next = [...open].sort((a, b) => a.maturity - b.maturity)[0];
  const hist = s.history.slice(-60);
  const go = (target: string) => requestNav({ module: 'fx', target });

  return (
    <Row>
      <Bento compact module="fx" icon="chart" title="EUR / INR" hero={s.fx.EUR.toFixed(2)} visual={hist.length > 1 ? <Spark values={hist.map((h) => h.eur)} color="#2f6fb0" /> : <Pill>Spot rate today</Pill>} onClick={() => go('fi-exposure')} />
      <Bento compact module="fx" icon="chart" title="USD / INR" hero={s.fx.USD.toFixed(2)} visual={hist.length > 1 ? <Spark values={hist.map((h) => h.usd)} color="#2f6fb0" /> : <Pill>Spot rate today</Pill>} onClick={() => go('fi-exposure')} />
      <Bento
        compact
        module="fx"
        icon="alert"
        title="Unhedged exposure"
        hero={money(Math.abs(eur.netINR) + Math.abs(usd.netINR))}
        pill={<Pill tone={eur.hedgeRatio < 0.2 ? 'warn' : 'good'}>EUR {pct(eur.hedgeRatio, 0)} · USD {pct(usd.hedgeRatio, 0)} hedged</Pill>}
        onClick={() => go('fi-exposure')}
      />
      <Bento compact module="fx" icon="receipt" title="Open forward contracts" hero={count(open.length)} pill={next ? <Pill>Next matures {dateLabel(next.maturity)}</Pill> : <Pill>None booked</Pill>} onClick={() => go('fi-forward')} />
    </Row>
  );
}

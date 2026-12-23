import { useEffect, useState } from 'react';
import { HUB_IDS, HUBS, LABOUR_RATE, MATERIALS, OT_HOURS_PER_WORKER_DAY, OT_RATE, PRODUCT_IDS, PRODUCTS, REGIONS, STO_DAYS, STO_FIXED, STO_PER_UNIT, TOTAL_DAYS, VENDOR_IDS, VENDORS, BENCHMARK_VENDOR, MATERIAL_IDS } from '../../data/masterData';
import { dateLabel, dayNote, expectedDemand, isPlantDay, isProduct, itemName, stoDelay } from '../../engine/calc';
import { capacityView, hubUnits, mrp, prodEta } from '../../engine/selectors';
import type { HubId, ItemId, ProductId } from '../../engine/types';
import { takeTab, useTabRequest } from '../../hooks/guideNav';
import { useSim } from '../../hooks/useSimulation';
import { inr, inrShort, num } from '../../lib/format';
import { LineChart, SERIES } from '../charts';
import { ModuleHint } from '../layout/TutorialPanel';
import { Badge, Button, Card, cx, Empty, Field, Input, Progress, Select, Table, Tabs, TCode, td, tdR, th, thR, Toggle } from '../ui';
import { REGION_IDS } from '../../data/masterData';
import { ProductionHeadlines } from './headlines';
import { oneOf } from '../../lib/ids';

const TABS = ['mrp', 'prod', 'wh', 'track'] as const;

type Tab = (typeof TABS)[number];

const PLANT_FOR: Record<ProductId, HubId> = { VALVE: 'KOCHI', SGC: 'PUNE' };

export function ProductionWorkspace() {
  const { state, dispatch } = useSim();
  const [tab, setTab] = useState<Tab>(() => takeTab('pp', TABS, 'mrp'));
  useTabRequest('pp', TABS, setTab);
  useEffect(() => {
    dispatch({ type: 'VISIT', key: `pp:${tab}` });
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const setT = (t: Tab) => {
    setTab(t);
    dispatch({ type: 'VISIT', key: `pp:${t}` });
  };

  const waiting = state.prodOrders.filter((o) => o.status === 'waiting').length;
  const inbound = state.pos.filter((p) => p.status === 'open').length + state.transfers.filter((t) => t.status === 'transit').length;

  return (
    <div>
      <ModuleHint module="pp" />
      <ProductionHeadlines onTab={setT} />
      <Tabs<Tab>
        value={tab}
        onChange={setT}
        tabs={[
          { id: 'mrp', label: 'MRP & demand forecast' },
          { id: 'prod', label: 'Production orders & capacity', badge: waiting || undefined, badgeTone: 'warn' },
          { id: 'wh', label: 'Warehouses & transfers' },
          { id: 'track', label: 'Shipment tracker', badge: inbound },
        ]}
      />
      {tab === 'mrp' && <MrpView />}
      {tab === 'prod' && <ProdView />}
      {tab === 'wh' && <WarehouseView />}
      {tab === 'track' && <TrackerView />}
    </div>
  );
}

// ── MRP ──────────────────────────────────────────────────────
function MrpView() {
  const { state, dispatch } = useSim();
  const [h, setH] = useState(21);
  const m = mrp(state, h);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [plant, setPlant] = useState<Record<string, HubId>>({});
  const [vend, setVend] = useState<Record<string, string>>({});
  const hist = state.history.slice(-45);
  const all = state.history;

  const past = all
    .map((_, i) => {
      const w = all.slice(Math.max(0, i - 6), i + 1);

      return w.reduce((sum, y) => sum + y.demand, 0) / w.length;
    })
    .slice(-hist.length);

  const fut: number[] = [];

  for (let d = state.day + 1; d <= Math.min(TOTAL_DAYS, state.day + h); d++) fut.push(REGION_IDS.reduce((a, r) => a + PRODUCT_IDS.reduce((b, p) => b + expectedDemand(state, r, p, d), 0), 0));
  const xs = [...hist.map((x) => x.day), ...fut.map((_, i) => state.day + 1 + i)];

  return (
    <div className="space-y-4">
      <Card guide="pp-mrp"
        title={<span>Finished goods – net requirements <TCode>MD04</TCode></span>}
        subtitle="Gross requirement = forecast for the horizon + open order backlog + safety stock (5 days); net = gross − FG stock − work in process"
        actions={
          <Field label="Planning horizon">
            <Select value={h} onChange={(e) => setH(Number(e.target.value))}>
              <option value={14}>14 days</option>
              <option value={21}>21 days</option>
              <option value={30}>30 days</option>
            </Select>
          </Field>
        }
        bodyClass="p-0"
      >
        <Table className="rounded-none border-0">
          <thead>
            <tr>
              <th className={th}>Product</th>
              <th className={thR}>Forecast {h} d</th>
              <th className={thR}>Backlog</th>
              <th className={thR}>Safety</th>
              <th className={thR}>FG Kochi / Pune</th>
              <th className={thR}>WIP</th>
              <th className={thR}>Net req.</th>
              <th className={thR}>Cover</th>
              <th className={th}>Create production order</th>
            </tr>
          </thead>
          <tbody>
            {m.products.map((r) => {
              const p = PRODUCTS[r.product];
              const pl = plant[r.product] ?? PLANT_FOR[r.product];
              const buildable = Math.floor(Math.min(...p.bom.map((b) => state.inventory[pl][b.material] / b.qty)) / 10) * 10;
              const q = qty[r.product] ?? String(Math.max(10, Math.min(r.suggested || 100, buildable || 100)));

              return (
                <tr key={r.product}>
                  <td className={td}>
                    <div className="font-medium">{p.name}</div>
                    <div className="text-[12px] text-muted">
                      BOM: {p.bom.map((b) => `${b.qty}× ${MATERIALS[b.material].name}`).join(' + ')} + {p.hours} h
                    </div>
                  </td>
                  <td className={tdR}>
                    {num(r.forecast)}
                    <div className="text-[12px] text-muted">{num(r.perDay, 1)}/day</div>
                  </td>
                  <td className={tdR}>{num(r.backlog)}</td>
                  <td className={tdR}>{num(r.safety)}</td>
                  <td className={tdR}>
                    {num(state.inventory.KOCHI[r.product])} / {num(state.inventory.PUNE[r.product])}
                  </td>
                  <td className={tdR}>{num(r.wip)}</td>
                  <td className={cx(tdR, 'font-semibold', r.net > 0 && 'text-warn')}>{num(r.net)}</td>
                  <td className={tdR}>
                    <Badge tone={r.cover < 3 ? 'bad' : r.cover < 7 ? 'warn' : 'good'}>{r.cover > 60 ? '60+' : Math.max(0, r.cover).toFixed(1)} d</Badge>
                  </td>
                  <td className={td}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Select className="h-8 text-xs" value={pl} onChange={(e) => setPlant({ ...plant, [r.product]: oneOf(HUB_IDS, e.target.value, pl) })}>
                        <option value="KOCHI">Kochi</option>
                        <option value="PUNE">Pune</option>
                      </Select>
                      <Input className="h-8 w-20 text-xs" type="number" min={10} step={10} value={q} onChange={(e) => setQty({ ...qty, [r.product]: e.target.value })} />
                      <Button size="sm" variant="primary" disabled={state.finished} onClick={() => dispatch({ type: 'CREATE_PROD', productId: r.product, hub: pl, qty: Number(q) })}>
                        Release
                      </Button>
                    </div>
                    <div className={cx('mt-1 text-[12px]', Number(q) > buildable ? 'font-semibold text-warn' : 'text-muted')}>Buildable now at {pl === 'KOCHI' ? 'Kochi' : 'Pune'}: {num(buildable)}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
      <Card guide="pp-components" title="Components – dependent requirements" subtitle="From planned production (net requirement) + orders waiting for parts, plus 7 days of safety stock" bodyClass="p-0">
        <Table className="rounded-none border-0">
          <thead>
            <tr>
              <th className={th}>Material</th>
              <th className={thR}>Kochi / Pune</th>
              <th className={thR}>On order</th>
              <th className={thR}>Dependent req.</th>
              <th className={thR}>Safety</th>
              <th className={thR}>Shortfall</th>
              <th className={thR}>Cover incl. POs</th>
              <th className={th}>Quick purchase order</th>
            </tr>
          </thead>
          <tbody>
            {m.materials.map((r) => {
              const mat = MATERIALS[r.material];
              const vid = vend[r.material] ?? BENCHMARK_VENDOR[r.material];
              const v = VENDORS[vid];
              const q = Math.max(v.moq, Math.ceil(Math.max(r.shortfall, r.usagePerDay * 10) / 100) * 100);

              return (
                <tr key={r.material}>
                  <td className={cx(td, 'font-medium')}>{mat.name}</td>
                  <td className={tdR}>
                    {num(state.inventory.KOCHI[r.material])} / {num(state.inventory.PUNE[r.material])}
                  </td>
                  <td className={tdR}>{num(r.ordered)}</td>
                  <td className={tdR}>{num(r.dependent)}</td>
                  <td className={tdR}>{num(r.safety)}</td>
                  <td className={cx(tdR, 'font-semibold', r.shortfall > 0 && 'text-bad')}>{num(r.shortfall)}</td>
                  <td className={tdR}>{r.cover > 90 ? '90+' : r.cover.toFixed(1)} d</td>
                  <td className={td}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Select className="h-8 max-w-[15rem] text-xs" value={vid} onChange={(e) => setVend({ ...vend, [r.material]: e.target.value })}>
                        {VENDOR_IDS.filter((x) => VENDORS[x].prices[r.material] !== undefined).map((x) => (
                          <option key={x} value={x}>
                            {VENDORS[x].name.split(' ').slice(0, 2).join(' ')} · {VENDORS[x].type === 'import' ? 'import' : 'dom.'} {VENDORS[x].leadMin}–{VENDORS[x].leadMax} d
                          </option>
                        ))}
                      </Select>
                      <Button size="sm" variant="secondary" disabled={state.finished || !!state.vendorHold[vid]} onClick={() => dispatch({ type: 'CREATE_PO', vendorId: vid, materialId: r.material, qty: q, hub: PLANT_FOR[mat.usedIn] })}>
                        Order {num(q)} → {PLANT_FOR[mat.usedIn] === 'KOCHI' ? 'Kochi' : 'Pune'}
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
      <Card title="Demand: actual orders vs forecast" subtitle="All products, units per day. Forecast uses today's prices, terms, reputation, seasonality and known disruptions – not events that have not happened yet.">
        <LineChart
          series={[
            { name: 'Actual orders (7-day avg)', color: SERIES[0], values: [...past, ...fut.map(() => null)] },
            { name: 'Forecast', color: SERIES[1], dashed: true, values: [...past.map(() => null), ...fut] },
          ]}
          x={xs}
          xFormat={dateLabel}
          format={(n) => num(n)}
        />
      </Card>
    </div>
  );
}

// ── Production orders & capacity ─────────────────────────────
function ProdView() {
  const { state, dispatch } = useSim();
  const [product, setProduct] = useState<ProductId>('VALVE');
  const [hub, setHub] = useState<HubId>('KOCHI');
  const [qtyStr, setQtyStr] = useState('300');
  const qty = Math.round(Number(qtyStr) || 0);
  const p = PRODUCTS[product];
  const cv = capacityView(state, hub);
  const etaDays = Math.ceil((cv.running + qty * p.hours) / Math.max(1, cv.daily));
  const orders = [...state.prodOrders].sort((a, b) => (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0) || b.day - a.day).slice(0, 40);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {HUB_IDS.map((h) => {
          const c = capacityView(state, h);

          return (
            <Card guide="pp-capacity"
              key={h}
              title={HUBS[h].name}
              subtitle={`${HUBS[h].workers} workers × 8 h = ${HUBS[h].capacityHours} regular h per working day (Mon–Sat) · ₹${LABOUR_RATE}/h, paid even when idle`}
              actions={!isPlantDay(Math.max(1, state.day), h) && state.day > 0 ? <Badge tone="warn">{dayNote(state.day) ?? 'Closed today'}</Badge> : undefined}
            >
              <div className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <div className="text-[12px] text-muted">Capacity today</div>
                  <div className="tabular text-lg font-semibold">{num(c.daily)} h</div>
                  {c.regular < HUBS[h].capacityHours && <Badge tone="warn">reduced</Badge>}
                </div>
                <div>
                  <div className="text-[12px] text-muted">Released work queued</div>
                  <div className="tabular text-lg font-semibold">{num(c.running)} h</div>
                </div>
                <div>
                  <div className="text-[12px] text-muted">Days of work</div>
                  <div className={cx('tabular text-lg font-semibold', c.daysOfLoad < 1 ? 'text-bad' : c.daysOfLoad < 2 ? 'text-warn' : 'text-good')}>{c.daysOfLoad.toFixed(1)}</div>
                </div>
              </div>
              <Progress value={c.loadToday} tone={c.loadToday < 0.8 ? 'warn' : 'good'} className="mt-3" />
              <div className="mt-1 text-[12px] text-muted">Today's regular hours that will be used: {Math.round(c.loadToday * 100)} %</div>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
                <Toggle checked={state.settings.overtime[h]} onChange={(v) => dispatch({ type: 'SET_OVERTIME', hub: h, on: v })} label={<span className="text-sm">Overtime ({OT_HOURS_PER_WORKER_DAY} h/worker/day at 2× = ₹{OT_RATE}/h)</span>} disabled={state.finished} />
                <span className="text-xs text-muted">{state.prodOrders.filter((o) => o.hub === h && o.status === 'waiting').length} waiting for parts</span>
              </div>
              <div className="mt-2">
                <div className="flex justify-between text-[12px] text-muted">
                  <span>Overtime used this quarter (legal cap 144 h × {HUBS[h].workers} workers)</span>
                  <span className="tabular">
                    {num(c.otUsed)} / {num(c.otCap)} h
                  </span>
                </div>
                <Progress value={c.otUsed / c.otCap} tone={c.otLeft < 0.15 * c.otCap ? 'bad' : c.otLeft < 0.4 * c.otCap ? 'warn' : 'info'} />
              </div>
            </Card>
          );
        })}
      </div>
      <Card guide="pp-create" title={<span>Create production order <TCode>CO01</TCode></span>} subtitle="Components are issued from the chosen plant when the order is released">
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Product">
            <Select
              value={product}
              onChange={(e) => {
                const np = oneOf(PRODUCT_IDS, e.target.value, product);
                setProduct(np);
                setHub(PLANT_FOR[np]);
              }}
            >
              {PRODUCT_IDS.map((x) => (
                <option key={x} value={x}>
                  {PRODUCTS[x].name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Plant">
            <Select value={hub} onChange={(e) => setHub(oneOf(HUB_IDS, e.target.value, hub))}>
              {HUB_IDS.map((x) => (
                <option key={x} value={x}>
                  {HUBS[x].name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Batch size (units)" hint={`${num(qty * p.hours)} labour hours`}>
            <Input type="number" min={10} step={10} value={qtyStr} onChange={(e) => setQtyStr(e.target.value)} />
          </Field>
          <div className="flex items-end">
            <Button variant="primary" className="w-full" disabled={qty < 10 || state.finished} onClick={() => dispatch({ type: 'CREATE_PROD', productId: product, hub, qty })}>
              Release order
            </Button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-[13px]">
          {p.bom.map((b) => {
            const need = b.qty * qty;
            const have = state.inventory[hub][b.material];

            return (
              <Badge key={b.material} tone={have >= need ? 'good' : 'bad'}>
                {MATERIALS[b.material].name}: need {num(need)}, have {num(have)} at {hub === 'KOCHI' ? 'Kochi' : 'Pune'}
              </Badge>
            );
          })}
          <Badge tone="neutral">Est. completion ≈ {dateLabel(state.day + etaDays)} (FIFO after queued work; Sundays off)</Badge>
        </div>
      </Card>
      <Card title={<span>Production orders <TCode>COOIS</TCode></span>} bodyClass="p-0">
        {orders.length === 0 ? (
          <div className="p-4">
            <Empty>No production orders yet.</Empty>
          </div>
        ) : (
          <Table className="rounded-none border-0">
            <thead>
              <tr>
                <th className={th}>Order</th>
                <th className={th}>Product</th>
                <th className={th}>Plant</th>
                <th className={thR}>Qty</th>
                <th className={th}>Progress</th>
                <th className={thR}>Created</th>
                <th className={thR}>Completion</th>
                <th className={thR}>WIP value</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const eta = prodEta(state, o.id);

                return (
                  <tr key={o.id}>
                    <td className={cx(td, 'tabular font-medium')}>{o.id}</td>
                    <td className={td}>{PRODUCTS[o.productId].short}</td>
                    <td className={td}>{o.hub === 'KOCHI' ? 'Kochi' : 'Pune'}</td>
                    <td className={tdR}>{num(o.qty)}</td>
                    <td className={cx(td, 'min-w-[9rem]')}>
                      <Progress value={o.unitsDone / o.qty} tone={o.status === 'done' ? 'good' : o.status === 'waiting' ? 'warn' : 'info'} />
                      <div className="mt-1 text-[12px] text-muted">
                        {num(o.unitsDone)} / {num(o.qty)} ·{' '}
                        {o.status === 'waiting' ? <span className="font-semibold text-warn">waiting for components</span> : o.status === 'done' ? 'completed' : 'in process'}
                      </div>
                    </td>
                    <td className={tdR}>{dateLabel(o.day)}</td>
                    <td className={tdR}>{o.status === 'done' ? dateLabel(o.doneDay ?? o.day) : eta ? `≈ ${dateLabel(eta)}` : '—'}</td>
                    <td className={tdR}>{o.status === 'running' ? inrShort(o.wipValue) : '—'}</td>
                    <td className={cx(td, 'text-right')}>
                      {o.status === 'waiting' && (
                        <Button size="sm" variant="danger" onClick={() => dispatch({ type: 'CANCEL_PROD', id: o.id })}>
                          Cancel
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

// ── Warehouses & transfers ───────────────────────────────────
const ITEMS: ItemId[] = [...MATERIAL_IDS, ...PRODUCT_IDS];

function WarehouseView() {
  const { state, dispatch } = useSim();
  const [item, setItem] = useState<ItemId>('VALVE');
  const [from, setFrom] = useState<HubId>('KOCHI');
  const [qtyStr, setQtyStr] = useState('400');
  const to: HubId = from === 'KOCHI' ? 'PUNE' : 'KOCHI';
  const qty = Math.round(Number(qtyStr) || 0);
  const cost = STO_FIXED + qty * STO_PER_UNIT[isProduct(item) ? 'FG' : 'RM'];
  const transfers = [...state.transfers].reverse().slice(0, 20);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {HUB_IDS.map((h) => {
          const units = hubUnits(state, h);
          const cap = HUBS[h].storageUnits;

          return (
            <Card guide="pp-wh" key={h} title={HUBS[h].name} subtitle={`${HUBS[h].city} · ships via ${HUBS[h].port}`}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-muted">Storage used</span>
                <span className={cx('tabular font-semibold', units > cap && 'text-bad')}>
                  {num(units)} / {num(cap)} units
                </span>
              </div>
              <Progress value={units / cap} tone={units > cap ? 'bad' : units > 0.85 * cap ? 'warn' : 'info'} />
              <Table className="mt-3">
                <thead>
                  <tr>
                    <th className={th}>Item</th>
                    <th className={thR}>Qty</th>
                    <th className={thR}>Value (MAP)</th>
                  </tr>
                </thead>
                <tbody>
                  {ITEMS.map((i) => (
                    <tr key={i}>
                      <td className={td}>
                        {itemName(i)} {isProduct(i) && <Badge tone="info">FG</Badge>}
                      </td>
                      <td className={tdR}>{num(state.inventory[h][i])}</td>
                      <td className={tdR}>{inrShort(state.inventory[h][i] * state.map[i])}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <p className="mt-2 text-[12px] text-muted">
                Primary hub for: {Object.values(REGIONS).filter((r) => r.primaryHub === h).map((r) => r.short).join(', ')} orders. Shipping from the other hub costs extra per unit.
              </p>
            </Card>
          );
        })}
      </div>
      <Card guide="pp-sto" title={<span>Stock transport order (Kochi ⇄ Pune) <TCode>ME21N · UB</TCode></span>} subtitle={`~1,150 km by road · ${STO_DAYS + stoDelay(state)} days · ${inr(STO_FIXED)} per truck + ₹${STO_PER_UNIT.RM}/unit (parts) or ₹${STO_PER_UNIT.FG}/unit (finished goods)`}>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Item">
            <Select value={item} onChange={(e) => setItem(oneOf(ITEMS, e.target.value, item))}>
              {ITEMS.map((i) => (
                <option key={i} value={i}>
                  {itemName(i)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="From → to">
            <Select value={from} onChange={(e) => setFrom(oneOf(HUB_IDS, e.target.value, from))}>
              <option value="KOCHI">Kochi → Pune</option>
              <option value="PUNE">Pune → Kochi</option>
            </Select>
          </Field>
          <Field label="Quantity" hint={`Available at ${from === 'KOCHI' ? 'Kochi' : 'Pune'}: ${num(state.inventory[from][item])}`}>
            <Input type="number" min={1} step={50} value={qtyStr} onChange={(e) => setQtyStr(e.target.value)} />
          </Field>
          <div className="flex items-end">
            <Button variant="primary" className="w-full" disabled={qty <= 0 || qty > state.inventory[from][item] || state.finished} onClick={() => dispatch({ type: 'CREATE_STO', itemId: item, from, to, qty })}>
              Dispatch · {inrShort(cost)}
            </Button>
          </div>
        </div>
      </Card>
      <Card title={<span>Transfers <TCode>MB5T</TCode></span>} bodyClass="p-0">
        {transfers.length === 0 ? (
          <div className="p-4">
            <Empty>No stock transfers yet.</Empty>
          </div>
        ) : (
          <Table className="rounded-none border-0">
            <thead>
              <tr>
                <th className={th}>STO</th>
                <th className={th}>Item</th>
                <th className={thR}>Qty</th>
                <th className={th}>Route</th>
                <th className={thR}>Dispatched</th>
                <th className={thR}>Arrival</th>
              </tr>
            </thead>
            <tbody>
              {transfers.map((t) => (
                <tr key={t.id}>
                  <td className={cx(td, 'tabular font-medium')}>{t.id}</td>
                  <td className={td}>{itemName(t.itemId)}</td>
                  <td className={tdR}>{num(t.qty)}</td>
                  <td className={td}>
                    {t.from === 'KOCHI' ? 'Kochi → Pune' : 'Pune → Kochi'}
                  </td>
                  <td className={tdR}>{dateLabel(t.day)}</td>
                  <td className={tdR}>{t.status === 'done' ? <Badge tone="good">Arrived {dateLabel(t.eta)}</Badge> : <Badge tone="info">{dateLabel(t.eta)}</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

// ── Shipment tracker ─────────────────────────────────────────
function TrackerView() {
  const { state } = useSim();
  const redSea = state.effects.some((e) => e.eventId === 'RED_SEA');

  const route = (lane: string, hub: HubId) =>
    lane === 'EU_IN' ? `Rotterdam → ${redSea ? 'Cape of Good Hope (Red Sea diversion)' : 'Suez Canal'} → ${HUBS[hub].port}` : lane === 'CN_IN' ? `South China → Strait of Malacca → ${HUBS[hub].port}` : `Road freight → ${HUBS[hub].name}`;

  const inbound = state.pos.filter((p) => p.status === 'open').sort((a, b) => a.eta - b.eta);

  const exportsShipped = state.salesOrders
    .filter((o) => o.region !== 'IN' && o.lastShipDay !== undefined)
    .sort((a, b) => (b.lastShipDay ?? 0) - (a.lastShipDay ?? 0))
    .slice(0, 14);

  const stages = (imp: boolean) => (imp ? ['Booked', 'On the water', 'Port & customs', 'Goods receipt'] : ['Dispatched', 'On the road', 'Goods receipt']);

  return (
    <div className="space-y-4">
      <Card title="Inbound shipments" subtitle={`${inbound.length} purchase orders on the way`}>
        {inbound.length === 0 ? (
          <Empty>Nothing in transit. Is that intentional?</Empty>
        ) : (
          <ul className="space-y-3">
            {inbound.map((p) => {
              const v = VENDORS[p.vendorId];
              const imp = v.type === 'import';
              const total = Math.max(1, p.promisedEta - p.day);
              const el = state.day - p.day;
              const st = stages(imp);
              const idx = imp ? (el <= 2 ? 0 : p.promisedEta - state.day <= 2 ? 2 : 1) : el <= 1 ? 0 : 1;

              return (
                <li key={p.id} className="rounded-md border border-line p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <div>
                      <span className="tabular font-semibold">{p.id}</span> · {num(p.qty)} {MATERIALS[p.materialId].name} from {v.name}
                      <div className="text-xs text-muted">{route(v.lane, p.hub)}</div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {p.eventDelay > 0 && <Badge tone="warn">+{p.eventDelay} d disruption</Badge>}
                      {p.delayNotified && !p.expedited && <Badge tone="warn">Vendor delay</Badge>}
                      {p.expedited && <Badge tone="neutral">Air / express</Badge>}
                      <Badge tone="info">ETA {dateLabel(p.promisedEta)} · {p.promisedEta - state.day} d</Badge>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-1">
                    {st.map((label, i) => (
                      <div key={label} className="flex-1">
                        <div className={cx('h-1.5 rounded-full', i < idx ? 'bg-good' : i === idx ? 'bg-brand' : 'bg-line-soft')} />
                        <div className={cx('mt-1 text-[12px]', i === idx ? 'font-semibold text-brand' : 'text-muted')}>{label}</div>
                      </div>
                    ))}
                  </div>
                  <Progress value={el / total} className="mt-2 hidden" />
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Card title="Outbound export shipments" subtitle="FOB Indian port – ownership and freight pass to the buyer at loading; shown for visibility" bodyClass="p-0">
        {exportsShipped.length === 0 ? (
          <div className="p-4">
            <Empty>No export shipments yet.</Empty>
          </div>
        ) : (
          <Table className="rounded-none border-0">
            <thead>
              <tr>
                <th className={th}>Sales order</th>
                <th className={th}>Customer</th>
                <th className={thR}>Shipped</th>
                <th className={th}>Lane</th>
                <th className={thR}>Loaded</th>
                <th className={thR}>Est. arrival</th>
              </tr>
            </thead>
            <tbody>
              {exportsShipped.map((o) => {
                const r = REGIONS[o.region];
                const transit = o.region === 'EU' ? (redSea ? 33 : 24) : 6;
                const arr = (o.lastShipDay ?? 0) + transit;

                return (
                  <tr key={o.id}>
                    <td className={cx(td, 'tabular font-medium')}>{o.id}</td>
                    <td className={td}>{r.customer}</td>
                    <td className={tdR}>
                      {num(o.shipped)} × {PRODUCTS[o.productId].short}
                    </td>
                    <td className={td}>{o.region === 'EU' ? `${HUBS[r.primaryHub].port.split('/')[0].trim()} → Hamburg` : 'Cochin → Jebel Ali'}</td>
                    <td className={tdR}>{dateLabel(o.lastShipDay ?? o.day)}</td>
                    <td className={tdR}>{arr <= state.day ? <Badge tone="good">Delivered</Badge> : dateLabel(arr)}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { HUB_IDS, HUBS, IN_DESTINATIONS, PRODUCT_IDS, PRODUCTS, REGION_IDS, REGIONS, STATE_NAME } from '../../data/masterData';
import { PRIORITY_LABEL } from '../../engine/actions';
import { activeRival, agreedExtraDays, dateLabel, expectedDemand, fxOf, termOf } from '../../engine/calc';
import { bookQty, orderValueINR } from '../../engine/ops';
import { capacityView, creditView, openBacklog, wipUnits } from '../../engine/selectors';
import type { RegionId } from '../../engine/types';
import { takeTab, useTabRequest } from '../../hooks/guideNav';
import { useSim } from '../../hooks/useSimulation';
import { inr, inrShort, money, num, pct } from '../../lib/format';
import { DocLink } from '../DocFlow';
import { Icon } from '../icons';
import { ModuleHint } from '../layout/TutorialPanel';
import { Badge, Button, Card, cx, Empty, Field, Input, Progress, Select, Stat, Table, Tabs, TCode, Toggle, td, tdR, th, thR } from '../ui';
import { SalesHeadlines } from './headlines';
import { keysOf, oneOf } from '../../lib/ids';

const TABS = ['pricing', 'terms', 'credit', 'orders', 'requests'] as const;

type Tab = (typeof TABS)[number];

export function SalesWorkspace() {
  const { state, dispatch } = useSim();
  const [tab, setTab] = useState<Tab>(() => takeTab('sd', TABS, 'pricing'));
  useTabRequest('sd', TABS, setTab);
  useEffect(() => {
    dispatch({ type: 'VISIT', key: `sd:${tab}` });
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const setT = (t: Tab) => {
    setTab(t);
    dispatch({ type: 'VISIT', key: `sd:${t}` });
  };

  const late = state.salesOrders.filter((o) => o.status === 'open' && o.dueDay < state.day).length;
  const pending = state.offers.filter((o) => o.status === 'pending').length;
  const blocked = state.salesOrders.filter((o) => o.status === 'open' && o.creditBlock).length;

  return (
    <div>
      <ModuleHint module="sd" />
      <SalesHeadlines onTab={setT} />
      {pending > 0 && tab !== 'requests' && (
        <button onClick={() => setT('requests')} className="mb-4 flex w-full items-center gap-3 rounded-lg border border-bad/40 bg-bad-soft px-4 py-3 text-left text-sm text-bad">
          <Icon name="alert" /> <b>{pending} urgent customer request{pending > 1 ? 's' : ''}</b> waiting for your decision – open Customer requests
        </button>
      )}
      <Tabs<Tab>
        value={tab}
        onChange={setT}
        tabs={[
          { id: 'pricing', label: 'Pricing & demand' },
          { id: 'terms', label: 'Payment terms & delivery rules' },
          { id: 'credit', label: 'Credit management', badge: blocked || undefined, badgeTone: 'bad' },
          { id: 'orders', label: 'Open orders', badge: late || undefined, badgeTone: 'bad' },
          { id: 'requests', label: 'Customer requests', badge: pending || undefined, badgeTone: 'bad' },
        ]}
      />
      {tab === 'pricing' && <PricingView />}
      {tab === 'terms' && <TermsView />}
      {tab === 'credit' && <CreditView />}
      {tab === 'orders' && <OrdersView />}
      {tab === 'requests' && <RequestsView />}
    </div>
  );
}

function PricingView() {
  const { state, dispatch } = useSim();
  const day = Math.max(1, state.day);

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      {REGION_IDS.map((rid) => {
        const r = REGIONS[rid];
        const term = termOf(rid, state.settings.terms[rid]);
        const rep = state.reputation[rid];

        return (
          <Card guide="sd-pricing" key={rid} title={r.name} subtitle={`${r.customer} · ${r.city}`} actions={<Badge tone="neutral">{r.currency}</Badge>}>
            <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-md bg-canvas px-2 py-1.5">
                <div className="text-muted">Price elasticity</div>
                <div className="text-sm font-semibold">{r.elasticity.toFixed(1)}</div>
              </div>
              <div className="rounded-md bg-canvas px-2 py-1.5">
                <div className="text-muted">Credit terms</div>
                <div className="truncate text-sm font-semibold">{term.id}</div>
              </div>
              <div className="rounded-md bg-canvas px-2 py-1.5">
                <div className="text-muted">Reputation</div>
                <div className={cx('text-sm font-semibold', rep < 60 ? 'text-bad' : rep < 75 ? 'text-warn' : 'text-good')}>{Math.round(rep)}/100</div>
              </div>
            </div>
            <Progress value={rep / 100} tone={rep < 60 ? 'bad' : rep < 75 ? 'warn' : 'good'} />
            <p className="mb-3 mt-1 text-[12px] text-muted">On-time, in-full deliveries build reputation; late and cancelled orders erode it, cut future demand and make customers pay later.</p>
            {PRODUCT_IDS.map((p) => {
              const rv = activeRival(state, rid, p, day);

              return rv ? (
                <div key={p} className="mb-3 rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-[12px] text-warn-ink">
                  <b>{rv.rival}</b> sells {PRODUCTS[p].short}s at {pct(rv.priceIdx - 1)} vs our list until {dateLabel(rv.until)}. Customers compare our price with theirs – loyal ones (high reputation) switch less.
                </div>
              ) : null;
            })}
            {PRODUCT_IDS.map((p) => {
              const idx = state.settings.price[rid][p];
              const listFC = r.listPrice[p];
              const netFC = listFC * idx;
              const netINR = netFC * fxOf(state, r.currency);
              const dNow = expectedDemand(state, rid, p, day);
              const unitMargin = netINR - state.map[p] - r.freightOut;
              const set = (v: number) => dispatch({ type: 'SET_PRICE', region: rid, productId: p, index: Math.round(v * 1000) / 1000 });

              return (
                <div key={p} className="mb-3 rounded-md border border-line p-3 last:mb-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold">{PRODUCTS[p].name}</div>
                    <span className="text-xs text-muted">list {money(listFC, r.currency)}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <Button size="sm" variant="secondary" aria-label="Lower price 2.5 %" disabled={idx <= 0.8 || state.finished} onClick={() => set(idx - 0.025)}>
                      <Icon name="minus" size={14} />
                    </Button>
                    <div className="flex-1 text-center">
                      <div className="tabular text-lg font-semibold">{money(netFC, r.currency)}</div>
                      <div className={cx('text-[12px] font-semibold', idx > 1 ? 'text-good' : idx < 1 ? 'text-warn' : 'text-muted')}>
                        {idx === 1 ? 'at list price' : `${idx > 1 ? '+' : ''}${pct(idx - 1)} vs list`}
                      </div>
                    </div>
                    <Button size="sm" variant="secondary" aria-label="Raise price 2.5 %" disabled={idx >= 1.25 || state.finished} onClick={() => set(idx + 0.025)}>
                      <Icon name="plus" size={14} />
                    </Button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[12px]">
                    <span className="text-muted">₹ per unit</span>
                    <span className="tabular text-right">{inr(netINR)}</span>
                    <span className="text-muted">Unit margin*</span>
                    <span className={cx('tabular text-right', unitMargin < 0 && 'text-bad')}>{inr(unitMargin)}</span>
                    <span className="text-muted">Expected demand now</span>
                    <span className="tabular text-right">{num(dNow, 1)} /day</span>
                    <span className="text-muted">Contribution / day</span>
                    <span className="tabular text-right font-semibold">{inrShort(unitMargin * dNow)}</span>
                  </div>
                </div>
              );
            })}
            <p className="text-[12px] text-muted">* Price − moving-average product cost − outbound logistics (₹{r.freightOut}/unit). New prices apply to new orders only.</p>
          </Card>
        );
      })}
    </div>
  );
}

function TermsView() {
  const { state, dispatch } = useSim();

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-3">
        {REGION_IDS.map((rid) => {
          const r = REGIONS[rid];
          const openAR = state.arItems.filter((i) => i.status === 'open' && i.partnerId === rid).reduce((a, i) => a + i.bookedINR, 0);

          return (
            <Card guide="sd-terms" key={rid} title={r.name} subtitle={`Open receivables ${inrShort(openAR)}`}>
              <fieldset className="space-y-2">
                <legend className="sr-only">Credit terms for {r.name}</legend>
                {r.terms.map((t) => {
                  const active = state.settings.terms[rid] === t.id;

                  return (
                    <label key={t.id} className={cx('flex cursor-pointer gap-3 rounded-md border px-3 py-2.5', active ? 'border-brand bg-brand-soft/60' : 'border-line hover:border-brand/40')}>
                      <input type="radio" name={`terms-${rid}`} className="mt-1 h-4 w-4 accent-[var(--color-brand)]" checked={active} disabled={state.finished} onChange={() => dispatch({ type: 'SET_TERMS', region: rid, termId: t.id })} />
                      <span>
                        <span className="block text-sm font-semibold">{t.label}</span>
                        <span className="block text-xs text-muted">
                          {t.note} · demand ×{t.demandFactor.toFixed(2)} · paid {t.days ? `${t.days}+ days` : 'at dispatch'} after delivery
                        </span>
                      </span>
                    </label>
                  );
                })}
              </fieldset>
              {agreedExtraDays(state, rid) > 0 && (
                <p className="mt-2 rounded-md bg-warn-soft px-3 py-2 text-[12px] text-warn-ink">
                  Agreed with {r.customer}: {agreedExtraDays(state, rid)} extra days on open-account invoices issued until {dateLabel(state.partners.customers[rid].extraUntil)}.
                </p>
              )}
            </Card>
          );
        })}
      </div>
      <Card title="Delivery & allocation rules (ATP)" subtitle="Each morning the system ships open orders whose ship window has opened, in priority order, from the primary hub first">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="When stock is short, serve first…">
            <Select value={state.settings.priority} disabled={state.finished} onChange={(e) => dispatch({ type: 'SET_PRIORITY', rule: oneOf(keysOf(PRIORITY_LABEL), e.target.value, state.settings.priority) })}>
              {keysOf(PRIORITY_LABEL).map((k) => (
                <option key={k} value={k}>
                  {PRIORITY_LABEL[k]}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex flex-col justify-end gap-1">
            <Toggle checked={state.settings.partial} disabled={state.finished} onChange={(v) => dispatch({ type: 'SET_PARTIAL', on: v })} label="Allow partial deliveries" />
            <span className="text-xs text-muted">Partial shipments keep customers supplied but an order only counts as OTIF when it is complete by the due date. Urgent customer requests always allow partials.</span>
          </div>
        </div>
        <Table className="mt-4">
          <thead>
            <tr>
              <th className={th}>Region</th>
              <th className={th}>Ships from</th>
              <th className={thR}>Requested in</th>
              <th className={thR}>Ship window</th>
              <th className={thR}>Late penalty</th>
              <th className={thR}>Cancels after</th>
            </tr>
          </thead>
          <tbody>
            {REGION_IDS.map((rid) => {
              const r = REGIONS[rid];

              return (
                <tr key={rid}>
                  <td className={td}>{r.name}</td>
                  <td className={td}>
                    {rid === 'IN'
                      ? IN_DESTINATIONS.map((d) => `${d.city} (${STATE_NAME[d.state]}) ← ${d.hub === 'KOCHI' ? 'Kochi' : 'Pune'}`).join(' · ')
                      : `${HUBS[r.primaryHub].name.split(' ')[0]} (else ${HUBS[r.secondaryHub].name.split(' ')[0]} +₹${r.secondarySurcharge}/unit)`}
                  </td>
                  <td className={tdR}>{r.dueDays} days (next working day)</td>
                  <td className={tdR}>{r.shipWindow} days before due</td>
                  <td className={tdR}>
                    {pct(r.ldPerDay)}/day, max {pct(r.ldCap, 0)}
                  </td>
                  <td className={tdR}>{r.cancelAfter} days late</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}

function OrdersView() {
  const { state, dispatch } = useSim();
  const [region, setRegion] = useState<RegionId | 'ALL'>('ALL');
  const [status, setStatus] = useState<'open' | 'late' | 'blocked' | 'closed'>('open');

  const list = state.salesOrders
    .filter((o) => (region === 'ALL' || o.region === region) && (status === 'open' ? o.status === 'open' : status === 'late' ? o.status === 'open' && o.dueDay < state.day : status === 'blocked' ? o.status === 'open' && !!o.creditBlock : o.status !== 'open'))
    .sort((a, b) => (status === 'closed' ? b.day - a.day : a.dueDay - b.dueDay))
    .slice(0, 120);

  const open = state.salesOrders.filter((o) => o.status === 'open');

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {PRODUCT_IDS.map((p) => (
          <Stat key={p} label={`${PRODUCTS[p].short}: backlog vs stock`} value={`${num(openBacklog(state, p))} / ${num(bookQty(state, p))}`} sub={`WIP ${num(wipUnits(state, p))} units`} tone={openBacklog(state, p) > bookQty(state, p) ? 'warn' : undefined} />
        ))}
        <Stat label="Open orders" value={num(open.length)} sub={`${open.filter((o) => o.dueDay < state.day).length} past due`} />
        <Stat label="Backlog value" value={inrShort(open.reduce((a, o) => a + (o.qty - o.shipped) * o.priceFC * fxOf(state, o.currency), 0))} sub="at today's FX" />
      </div>
      <Card guide="sd-orders"
        title={<span>Sales orders <TCode>VA05</TCode></span>}
        subtitle="Click an order number for its document flow: order → delivery → goods issue → billing → payment"
        actions={
          <div className="flex flex-wrap gap-2">
            <Select className="h-9" value={region} onChange={(e) => setRegion(oneOf(['ALL', ...REGION_IDS], e.target.value, region))}>
              <option value="ALL">All regions</option>
              {REGION_IDS.map((r) => (
                <option key={r} value={r}>
                  {REGIONS[r].name}
                </option>
              ))}
            </Select>
            <Select className="h-9" value={status} onChange={(e) => setStatus(oneOf(['open', 'late', 'blocked', 'closed'], e.target.value, status))}>
              <option value="open">Open</option>
              <option value="late">Past due</option>
              <option value="blocked">Credit-blocked</option>
              <option value="closed">Closed / cancelled (recent)</option>
            </Select>
          </div>
        }
        bodyClass="p-0"
      >
        {list.length === 0 ? (
          <div className="p-4">
            <Empty>No orders in this view.</Empty>
          </div>
        ) : (
          <Table className="max-h-[560px] overflow-y-auto rounded-none border-0">
            <thead className="sticky top-0">
              <tr>
                <th className={th}>SO</th>
                <th className={th}>Customer</th>
                <th className={th}>Product</th>
                <th className={thR}>Qty / shipped</th>
                <th className={thR}>Price</th>
                <th className={thR}>Ordered</th>
                <th className={thR}>Due</th>
                <th className={th}>Status</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {list.map((o) => {
                const r = REGIONS[o.region];
                const lateBy = state.day - o.dueDay;

                return (
                  <tr key={o.id} className={cx(o.urgent && 'bg-warn-soft/40')}>
                    <td className={cx(td, 'tabular font-medium')}>
                      <DocLink kind="SO" id={o.id} />
                      {o.urgent && <div><Badge tone="warn">urgent</Badge></div>}
                    </td>
                    <td className={td}>
                      <div>{r.customer}</div>
                      <div className="text-[12px] text-muted">
                        {r.short}
                        {o.shipTo ? ` · ${IN_DESTINATIONS.find((d) => d.state === o.shipTo)?.city} (${o.shipTo}) · ${HUBS[o.hub].state === o.shipTo ? 'CGST+SGST' : 'IGST'}` : ' · zero-rated (LUT)'} · {o.termId} · from {o.hub === 'KOCHI' ? 'Kochi' : 'Pune'}
                      </div>
                    </td>
                    <td className={td}>{PRODUCTS[o.productId].short}</td>
                    <td className={tdR}>
                      {num(o.qty)} / {num(o.shipped)}
                    </td>
                    <td className={tdR}>{money(o.priceFC, o.currency)}</td>
                    <td className={tdR}>{dateLabel(o.day)}</td>
                    <td className={tdR}>{dateLabel(o.dueDay)}</td>
                    <td className={td}>
                      {o.status === 'open' && o.creditBlock ? (
                        <Badge tone="bad">credit block{lateBy > 0 ? ` · ${lateBy} d late` : ''}</Badge>
                      ) : o.status === 'open' ? (
                        lateBy > 0 ? (
                          <Badge tone="bad">{lateBy} d late</Badge>
                        ) : state.day >= o.dueDay - r.shipWindow ? (
                          <Badge tone="info">ready to ship</Badge>
                        ) : (
                          <Badge tone="neutral">in {o.dueDay - state.day} d</Badge>
                        )
                      ) : o.status === 'cancelled' ? (
                        <Badge tone="bad">cancelled</Badge>
                      ) : o.shippedOnTime >= o.qty ? (
                        <Badge tone="good">OTIF</Badge>
                      ) : (
                        <Badge tone="warn">delivered late</Badge>
                      )}
                    </td>
                    <td className={cx(td, 'whitespace-nowrap text-right')}>
                      {o.status === 'open' && (
                        <div className="flex justify-end gap-1">
                          {o.creditBlock ? (
                            <Button size="sm" variant="primary" onClick={() => dispatch({ type: 'RELEASE_CREDIT', soId: o.id })} title="Release the credit block (UKM_CASE) and accept the extra credit risk">
                              Release
                            </Button>
                          ) : (
                          <Button size="sm" variant="secondary" disabled={HUB_IDS.every((h) => state.inventory[h][o.productId] <= 0)} onClick={() => dispatch({ type: 'SHIP_NOW', soId: o.id })} title="Ship whatever stock is available now">
                            Ship now
                          </Button>
                          )}
                          <Button size="sm" variant="danger" onClick={() => dispatch({ type: 'CANCEL_SO', soId: o.id })} title="Cancel the remaining quantity">
                            Cancel
                          </Button>
                        </div>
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

function RequestsView() {
  const { state, dispatch } = useSim();
  const offers = [...state.offers].reverse();

  if (!offers.length) return <Empty>No special customer requests yet. They arrive with market events – watch for notifications in the top-right corner.</Empty>;

  return (
    <div className="space-y-4">
      {offers.map((o) => {
        const r = REGIONS[o.region];
        const p = PRODUCTS[o.productId];
        const fg = bookQty(state, o.productId);
        const wip = wipUnits(state, o.productId);
        const backlog = openBacklog(state, o.productId);
        const hoursNeeded = Math.max(0, o.qty + backlog - fg - wip) * p.hours;
        const daily = HUB_IDS.reduce((a, h) => a + capacityView(state, h).daily, 0);
        const value = o.qty * o.priceFC * fxOf(state, r.currency);
        const so = o.soId ? state.salesOrders.find((x) => x.id === o.soId) : undefined;

        return (
          <Card guide="sd-requests"
            key={o.id}
            title={`${o.id} · ${r.customer}`}
            subtitle={o.headline}
            actions={<Badge tone={o.status === 'pending' ? 'bad' : o.status === 'accepted' ? 'good' : 'neutral'}>{o.status === 'pending' ? `reply within ${Math.max(0, o.expires - state.day)} d` : o.status}</Badge>}
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Request" value={`${num(o.qty)} × ${p.short}`} sub={`due ${o.dueInDays} days after acceptance`} />
              <Stat label="Price (premium)" value={money(o.priceFC, r.currency)} sub={`≈ ${inrShort(value)} revenue`} />
              <Stat label="Available now (FG + WIP)" value={num(fg + wip)} sub={`existing backlog ${num(backlog)}`} />
              <Stat label="Extra labour needed" value={`${num(hoursNeeded)} h`} sub={`≈ ${(hoursNeeded / Math.max(1, daily)).toFixed(1)} days of total capacity`} tone={hoursNeeded / Math.max(1, daily) > o.dueInDays * 0.6 ? 'warn' : undefined} />
            </div>
            <p className="mt-3 text-xs text-muted">
              Late delivery costs {pct(r.ldPerDay)} per day (max {pct(r.ldCap, 0)}) and hurts reputation; declining costs a little goodwill. Check components for {p.bom.map((b) => `${num(b.qty * o.qty)} ${b.material}`).join(' + ')} before you commit.
            </p>
            {o.status === 'pending' ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="positive" onClick={() => dispatch({ type: 'RESPOND_OFFER', offerId: o.id, accept: true })}>
                  Accept & create sales order
                </Button>
                <Button variant="danger" onClick={() => dispatch({ type: 'RESPOND_OFFER', offerId: o.id, accept: false })}>
                  Decline politely
                </Button>
              </div>
            ) : so ? (
              <div className="mt-3 text-[13px]">
                Sales order <b className="tabular">{so.id}</b>: {num(so.shipped)} of {num(so.qty)} shipped · due {dateLabel(so.dueDay)} ·{' '}
                {so.status === 'open' ? (state.day > so.dueDay ? <Badge tone="bad">late</Badge> : <Badge tone="info">open</Badge>) : so.shippedOnTime >= so.qty ? <Badge tone="good">delivered on time</Badge> : <Badge tone="warn">closed late / cancelled</Badge>}
              </div>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}

// ── Credit management (UKM_BP / UKM_CASE) ─────────────────────────
function CreditView() {
  const { state, dispatch } = useSim();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const rows = creditView(state);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-line bg-surface px-4 py-3 text-[13px] text-muted">
        Every new sales order runs an <b className="text-ink">automatic credit check</b>: credit exposure = open receivables + open, unblocked orders (domestic incl. 18 % GST). If the order would push the customer above its limit, it is <b className="text-ink">blocked</b> and will not be delivered.
        Blocks lift automatically when the customer pays, or you can release an order yourself (UKM_CASE) or change the limit (UKM_BP). A higher limit wins sales but raises the loss if the customer pays late or defaults.
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        {rows.map((c) => {
          const r = REGIONS[c.region];
          const util = c.utilisation;
          const v = draft[c.region] ?? String(Math.round(c.limit / 1e5));
          const lakh = parseFloat(v);

          return (
            <Card guide="sd-credit" key={c.region} title={<span>{r.customer} <TCode>UKM_BP</TCode></span>} subtitle={`${r.name} · ${r.currency} · terms ${state.settings.terms[c.region]}`}>
              <div className="mb-1 flex items-baseline justify-between text-[13px]">
                <span className="text-muted">Exposure vs limit</span>
                <span className={cx('tabular font-semibold', util > 1 ? 'text-bad' : util > 0.85 ? 'text-warn' : 'text-ink')}>
                  {inrShort(c.exposure)} / {inrShort(c.limit)} ({Math.round(util * 100)} %)
                </span>
              </div>
              <Progress value={Math.min(1, util)} tone={util > 1 ? 'bad' : util > 0.85 ? 'warn' : 'good'} />
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-md bg-canvas px-2 py-1.5">
                  <dt className="text-muted">Open receivables</dt>
                  <dd className="tabular text-sm font-semibold">{inrShort(c.ar)}</dd>
                </div>
                <div className="rounded-md bg-canvas px-2 py-1.5">
                  <dt className="text-muted">of which overdue</dt>
                  <dd className={cx('tabular text-sm font-semibold', c.overdue > 0 && 'text-bad')}>{inrShort(c.overdue)}</dd>
                </div>
                <div className="rounded-md bg-canvas px-2 py-1.5">
                  <dt className="text-muted">Open orders</dt>
                  <dd className="tabular text-sm font-semibold">{inrShort(c.orders)}</dd>
                </div>
              </dl>
              <div className="mt-3 flex items-end gap-2">
                <Field label="Credit limit (₹ lakh)" className="flex-1">
                  <Input type="number" min={10} max={500} step={5} value={v} onChange={(e) => setDraft({ ...draft, [c.region]: e.target.value })} />
                </Field>
                <Button
                  variant="secondary"
                  disabled={!Number.isFinite(lakh) || Math.round(lakh * 1e5) === c.limit}
                  onClick={() => {
                    dispatch({ type: 'SET_CREDIT_LIMIT', region: c.region, limit: lakh * 1e5 });
                    setDraft({ ...draft, [c.region]: '' + lakh });
                  }}
                >
                  Save limit
                </Button>
              </div>
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-muted">
                    Blocked orders <TCode>UKM_CASE</TCode>
                  </span>
                  {c.blockedCount > 1 && (
                    <Button size="sm" variant="secondary" onClick={() => dispatch({ type: 'RELEASE_CREDIT', region: c.region })}>
                      Release all ({inrShort(c.blockedValue)})
                    </Button>
                  )}
                </div>
                {c.blocked.length ? (
                  <ul className="divide-y divide-line rounded-md border border-line">
                    {c.blocked.slice(0, 8).map((o) => (
                      <li key={o.id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-[12px]">
                        <span>
                          <DocLink kind="SO" id={o.id} /> · {num(o.qty - o.shipped)} × {PRODUCTS[o.productId].short}
                          <span className={cx('ml-1', o.dueDay < state.day ? 'text-bad' : 'text-muted')}>· due {dateLabel(o.dueDay)}</span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="tabular">{inrShort(orderValueINR(state, o))}</span>
                          <Button size="sm" variant="primary" onClick={() => dispatch({ type: 'RELEASE_CREDIT', soId: o.id })}>
                            Release
                          </Button>
                        </span>
                      </li>
                    ))}
                    {c.blocked.length > 8 && <li className="px-3 py-1.5 text-[12px] text-muted">+{c.blocked.length - 8} more</li>}
                  </ul>
                ) : (
                  <p className="text-[12px] text-muted">No blocked orders.</p>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

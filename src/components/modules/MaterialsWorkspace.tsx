import { useEffect, useState } from 'react';
import {
  EXPEDITE_DOM_FIXED,
  EXPEDITE_DOM_PER_UNIT,
  EXPEDITE_IMPORT_FIXED,
  HUB_IDS,
  HUBS,
  IMPORT_FIXED,
  DOM_INBOUND_FIXED,
  MATERIAL_IDS,
  MATERIALS,
  PRODUCTS,
  VENDOR_IDS,
  VENDORS,
} from '../../data/masterData';
import { agreedPriceFactor, creditLimit, dateLabel, effectiveReliability, isVendorSlow, landedEstimate, relLabel } from '../../engine/calc';
import { bookQty, inTransitSTO, onOrder as openPoQty } from '../../engine/ops';
import { hubUnits, mrp } from '../../engine/selectors';
import type { HubId, MaterialId, PurchaseOrder } from '../../engine/types';
import { takeTab, useTabRequest } from '../../hooks/guideNav';
import { useSim } from '../../hooks/useSimulation';
import { inr, inrShort, money, num, pct, signedShort } from '../../lib/format';
import { DocLink } from '../DocFlow';
import { Icon } from '../icons';
import { ModuleHint } from '../layout/TutorialPanel';
import { Badge, Button, Card, cx, Empty, Field, Input, Progress, Select, Stat, Table, Tabs, TCode, Toggle, td, tdR, th, thR, type Tone } from '../ui';
import { MaterialsHeadlines } from './headlines';
import { oneOf } from '../../lib/ids';

const TABS = ['stock', 'vendors', 'po', 'orders', 'miro'] as const;

type Tab = (typeof TABS)[number];

export function MaterialsWorkspace() {
  const { state, dispatch } = useSim();
  const [tab, setTab] = useState<Tab>(() => takeTab('mm', TABS, 'stock'));
  useTabRequest('mm', TABS, setTab);
  useEffect(() => {
    dispatch({ type: 'VISIT', key: `mm:${tab}` });
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const [preset, setPreset] = useState<{ mat: MaterialId; n: number }>({ mat: 'BRASS', n: 0 });

  const setT = (t: Tab) => {
    setTab(t);
    dispatch({ type: 'VISIT', key: `mm:${t}` });
  };

  const open = state.pos.filter((p) => p.status === 'open').length;
  const blockedInv = state.pos.filter((p) => p.invoice?.status === 'blocked').length;

  const order = (mat: MaterialId) => {
    setPreset({ mat, n: preset.n + 1 });
    setT('po');
  };

  return (
    <div>
      <ModuleHint module="mm" />
      <MaterialsHeadlines onTab={setT} />
      <Tabs<Tab>
        value={tab}
        onChange={setT}
        tabs={[
          { id: 'stock', label: 'Stock & reorder points' },
          { id: 'vendors', label: 'Vendor comparison' },
          { id: 'po', label: 'Create purchase order' },
          { id: 'orders', label: 'Purchase orders', badge: open },
          { id: 'miro', label: 'Invoice verification (MIRO)', badge: blockedInv || undefined, badgeTone: 'bad' },
        ]}
      />
      {tab === 'stock' && <StockView onOrder={order} />}
      {tab === 'vendors' && <VendorsView onOrder={order} />}
      {tab === 'po' && <CreatePO key={preset.n} initialMat={preset.mat} />}
      {tab === 'orders' && <OrdersView />}
      {tab === 'miro' && <InvoiceView />}
    </div>
  );
}

// ── Stock & reorder ──────────────────────────────────────────
function StockView({ onOrder }: { onOrder: (m: MaterialId) => void }) {
  const { state } = useSim();
  const m = mrp(state);

  return (
    <div className="space-y-4">
      <Card guide="mm-stock" title={<span>Raw-material stock overview <TCode>MMBE</TCode></span>} subtitle="Usage per day is derived from the 21-day demand forecast × bill of materials" bodyClass="p-0">
        <Table className="rounded-none border-0">
          <thead>
            <tr>
              <th className={th}>Material</th>
              <th className={thR}>Kochi</th>
              <th className={thR}>Pune</th>
              <th className={thR}>In transfer</th>
              <th className={thR}>On order (PO)</th>
              <th className={thR}>Usage / day</th>
              <th className={thR}>Days on hand</th>
              <th className={thR}>Days incl. POs</th>
              <th className={thR}>Moving avg. price</th>
              <th className={thR}>Stock value</th>
              <th className={th} />
            </tr>
          </thead>
          <tbody>
            {m.materials.map((r) => {
              const mat = MATERIALS[r.material];
              const tone = r.coverOnHand < 5 ? 'bad' : r.coverOnHand < 9 ? 'warn' : 'good';

              return (
                <tr key={r.material}>
                  <td className={cx(td, 'min-w-[13rem]')}>
                    <div className="whitespace-nowrap font-medium">{mat.name}</div>
                    <div className="whitespace-nowrap text-[12px] text-muted">
                      HSN {mat.hsn} · for {PRODUCTS[mat.usedIn].short}
                    </div>
                  </td>
                  <td className={tdR}>{num(state.inventory.KOCHI[r.material])}</td>
                  <td className={tdR}>{num(state.inventory.PUNE[r.material])}</td>
                  <td className={tdR}>{num(inTransitSTO(state, r.material))}</td>
                  <td className={tdR}>{num(openPoQty(state, r.material))}</td>
                  <td className={tdR}>{num(r.usagePerDay)}</td>
                  <td className={tdR}>
                    <Badge tone={tone}>{r.coverOnHand > 90 ? '90+' : r.coverOnHand.toFixed(1)} d</Badge>
                  </td>
                  <td className={tdR}>{r.cover > 90 ? '90+' : r.cover.toFixed(1)} d</td>
                  <td className={tdR}>{inr(state.map[r.material])}</td>
                  <td className={tdR}>{inrShort(bookQty(state, r.material) * state.map[r.material])}</td>
                  <td className={cx(td, 'text-right')}>
                    <Button size="sm" variant="secondary" onClick={() => onOrder(r.material)}>
                      Order
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
      <Card guide="mm-rop" title="Reorder-point automation (MRP type VB)" subtitle="When stock + open POs fall to the reorder point, a PO for the lot size is created automatically every morning">
        <div className="grid gap-3 lg:grid-cols-2">
          {MATERIAL_IDS.map((mid) => (
            <RuleEditor key={mid} mat={mid} />
          ))}
        </div>
      </Card>
    </div>
  );
}

function RuleEditor({ mat }: { mat: MaterialId }) {
  const { state, dispatch } = useSim();
  const rule = state.settings.reorder[mat];
  const [r, setR] = useState(rule);
  const vendors = VENDOR_IDS.filter((v) => VENDORS[v].prices[mat] !== undefined);
  const dirty = JSON.stringify(r) !== JSON.stringify(rule);

  return (
    <div className={cx('rounded-md border p-3', rule.enabled ? 'border-brand/40 bg-brand-soft/40' : 'border-line')}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-sm font-semibold">{MATERIALS[mat].name}</div>
        <Toggle checked={r.enabled} onChange={(v) => setR({ ...r, enabled: v })} label={<span className="text-xs">{r.enabled ? 'Active' : 'Off'}</span>} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Field label="Reorder point">
          <Input type="number" min={0} step={50} value={r.rop} onChange={(e) => setR({ ...r, rop: Number(e.target.value) })} />
        </Field>
        <Field label="Lot size">
          <Input type="number" min={100} step={100} value={r.qty} onChange={(e) => setR({ ...r, qty: Number(e.target.value) })} />
        </Field>
        <Field label="Vendor">
          <Select value={r.vendorId} onChange={(e) => setR({ ...r, vendorId: e.target.value })}>
            {vendors.map((v) => (
              <option key={v} value={v}>
                {VENDORS[v].name.split(' ')[0]} ({VENDORS[v].type === 'import' ? 'import' : 'dom.'})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Deliver to">
          <Select value={r.hub} onChange={(e) => setR({ ...r, hub: oneOf(HUB_IDS, e.target.value, r.hub) })}>
            {HUB_IDS.map((h) => (
              <option key={h} value={h}>
                {h === 'KOCHI' ? 'Kochi' : 'Pune'}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-[12px] text-muted">Position now: {num(bookQty(state, mat) + openPoQty(state, mat))} · MOQ {num(VENDORS[r.vendorId].moq)}</span>
        <Button size="sm" variant={dirty ? 'primary' : 'secondary'} disabled={!dirty} onClick={() => dispatch({ type: 'SET_REORDER', materialId: mat, rule: r })}>
          Save rule
        </Button>
      </div>
    </div>
  );
}

// ── Vendor comparison ────────────────────────────────────────
function VendorsView({ onOrder }: { onOrder: (m: MaterialId) => void }) {
  const { state } = useSim();
  const [mat, setMat] = useState<MaterialId>('BRASS');
  const [qty, setQty] = useState(2000);
  const [hub, setHub] = useState<HubId>('KOCHI');

  const rows = VENDOR_IDS.filter((v) => VENDORS[v].prices[mat] !== undefined)
    .map((v) => ({ v: VENDORS[v], e: landedEstimate(state, v, mat, qty, hub) }))
    .sort((a, b) => a.e.effective - b.e.effective);

  const best = rows[0]?.e.effective;

  return (
    <div className="space-y-4">
      <Card guide="mm-vendors"
        title="Vendor comparison – landed cost per unit"
        subtitle={`Live: uses today's FX, container-freight index, customs duty and defect risk.${mat === 'BRASS' ? ' Brass cores are re-priced on the 1st of each month with copper & zinc (≈45 % of the price).' : mat === 'ENCL' ? ' Enclosures are re-priced on the 1st of each month with aluminium (≈30 % of the price).' : ''}`}
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Material">
              <Select value={mat} onChange={(e) => setMat(oneOf(MATERIAL_IDS, e.target.value, mat))}>
                {MATERIAL_IDS.map((m) => (
                  <option key={m} value={m}>
                    {MATERIALS[m].name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Lot size">
              <Input type="number" className="w-28" min={100} step={100} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value)))} />
            </Field>
            <Field label="Deliver to">
              <Select value={hub} onChange={(e) => setHub(oneOf(HUB_IDS, e.target.value, hub))}>
                <option value="KOCHI">Kochi</option>
                <option value="PUNE">Pune</option>
              </Select>
            </Field>
          </div>
        }
        bodyClass="p-0"
      >
        <Table className="rounded-none border-0">
          <thead>
            <tr>
              <th className={th}>Vendor</th>
              <th className={thR}>Unit price</th>
              <th className={thR}>₹ equiv.</th>
              <th className={thR}>Freight & fixed</th>
              <th className={thR}>Customs duty</th>
              <th className={th}>GST / ITC at delivery hub</th>
              <th className={thR}>Landed ₹/unit</th>
              <th className={thR}>Exp. rejects</th>
              <th className={thR}>Effective ₹/good unit</th>
              <th className={thR}>Lead time</th>
              <th className={thR}>On-time</th>
              <th className={th}>Relationship</th>
              <th className={th}>Payment terms</th>
              <th className={thR}>MOQ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ v, e }) => (
              <tr key={v.id} className={cx(e.effective === best && 'bg-good-soft/50')}>
                <td className={cx(td, 'min-w-[14rem]')}>
                  <div className="font-medium">{v.name}</div>
                  <div className="text-[12px] text-muted">
                    {v.city}, {v.country}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge tone={v.type === 'domestic' ? 'info' : 'neutral'}>{v.type === 'domestic' ? 'Domestic' : `Import · ${v.currency}`}</Badge>
                    {v.msme && <Badge tone="info">MSME</Badge>}
                    {!v.vetted && <Badge tone="warn">Unvetted</Badge>}
                    {state.vendorHold[v.id] && <Badge tone="bad">Credit hold</Badge>}
                  </div>
                </td>
                <td className={tdR}>{money(e.priceFC, v.currency)}</td>
                <td className={tdR}>{inr(e.priceINR)}</td>
                <td className={tdR}>{inr(e.freight)}</td>
                <td className={tdR}>
                  {e.duty ? inr(e.duty) : '—'}
                  {e.antiDumping > 0 && <div className="text-[12px] font-semibold text-bad">incl. ADD {inr(e.antiDumping)}</div>}
                </td>
                <td className={td}>
                  {e.gstRecoverable ? <Badge tone="good">{e.gstType} {inr(e.gst)} – ITC</Badge> : <Badge tone="bad">ITC blocked +{inr(e.gst)}</Badge>}
                  <div className="mt-0.5 max-w-[14rem] text-[12px] text-muted">{v.gstNote}</div>
                </td>
                <td className={cx(tdR, 'font-semibold')}>{inr(e.landed)}</td>
                <td className={cx(tdR, e.defectRate > 0.04 && 'text-bad')}>{pct(e.defectRate)}</td>
                <td className={cx(tdR, 'font-bold', e.effective === best ? 'text-good' : '')}>
                  {inr(e.effective)}
                  {e.effective === best && <div className="text-[12px] font-semibold uppercase text-good">Best</div>}
                </td>
                <td className={tdR}>
                  {e.leadMin}–{e.leadMax} d
                </td>
                <td className={tdR}>
                  {pct(effectiveReliability(state, v), 0)}
                  {isVendorSlow(state, v.id) && <div className="text-[12px] font-semibold text-bad">deprioritising us</div>}
                </td>
                <td className={td}>
                  {(() => {
                    const rel = state.partners.vendors[v.id]?.rel ?? 70;
                    const l = relLabel(rel);

                    return (
                      <span title="Paying on time builds the relationship; late payments, credit holds and hard refusals erode it. It affects on-time delivery and how negotiations go.">
                        <Badge tone={l.tone}>{l.label} · {Math.round(rel)}</Badge>
                      </span>
                    );
                  })()}
                  {(() => {
                    const f = agreedPriceFactor(state, v.id, mat);
                    const next = state.partners.vendors[v.id]?.priceSteps.find((x) => x.m === mat && x.from > state.day);

                    return (
                      <>
                        {Math.abs(f - 1) > 0.0001 && <div className="mt-0.5 text-[12px] text-muted">agreed price change {f > 1 ? '+' : ''}{pct(f - 1)}</div>}
                        {next && <div className="mt-0.5 text-[12px] font-semibold text-warn">+{pct(next.pct)} from {dateLabel(next.from)}</div>}
                      </>
                    );
                  })()}
                </td>
                <td className={cx(td, 'text-xs')}>{v.termsLabel}</td>
                <td className={tdR}>{num(v.moq)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="How landed cost is built">
          <ul className="list-disc space-y-1 pl-4 text-[13px] text-muted">
            <li>
              <b className="text-ink">Domestic:</b> price + truck freight ({inr(DOM_INBOUND_FIXED)} per PO ÷ lot) + GST only if the credit is blocked. Same-state supplies carry CGST + SGST, inter-state supplies IGST; valid GST is recovered as ITC, so it is not a cost.
            </li>
            <li>
              <b className="text-ink">Import:</b> FOB price × (spot + 0.25 % bank margin) + ocean freight (× freight index) + {inr(IMPORT_FIXED)} clearing charges ÷ lot + customs duty. Assessable value = FOB + freight + 1.125 % deemed insurance; duty = BCD + AIDC (on BCD) + 10 % SWS on (BCD + AIDC) + any anti-dumping duty. IGST at 18 % on the duty-paid value is paid at the port and claimable as ITC; RoDTEP e-scrips pay BCD automatically.
            </li>
            <li>
              <b className="text-ink">Effective cost</b> spreads expected rejects over good units. Vetted vendors credit rejected parts (you lose only freight & duty on them); unvetted ones give no credit.
            </li>
          </ul>
        </Card>
        <Card title="What the table does not show">
          <ul className="list-disc space-y-1 pl-4 text-[13px] text-muted">
            <li>Cash timing: Ningbo wants 100 % advance and Shenzhen 30 %; domestic MSMEs give Net 30.</li>
            <li>FX risk: the rupee price of an import changes until you pay the vendor – hedge with a forward buy.</li>
            <li>Lead-time risk: 20–34 days from order to receipt (sea transit, customs ~3 days), exposed to Red Sea and port disruptions.</li>
            <li>The relationship: vetted suppliers warn you before a delivery is late; any supplier serves good payers first.</li>
          </ul>
          <Button className="mt-3" variant="primary" onClick={() => onOrder(mat)}>
            <Icon name="cart" size={16} /> Create PO for {MATERIALS[mat].name}
          </Button>
        </Card>
      </div>
    </div>
  );
}

// ── Create PO ────────────────────────────────────────────────
function CreatePO({ initialMat }: { initialMat: MaterialId }) {
  const { state, dispatch } = useSim();
  const [mat, setMat] = useState<MaterialId>(initialMat);
  const vendors = VENDOR_IDS.filter((v) => VENDORS[v].prices[mat] !== undefined);
  const defaultHub: HubId = MATERIALS[mat].usedIn === 'VALVE' ? 'KOCHI' : 'PUNE';
  const [vendorId, setVendorId] = useState(vendors[0]);
  const [hub, setHub] = useState<HubId>(defaultHub);
  const v = VENDORS[vendors.includes(vendorId) ? vendorId : vendors[0]];
  const [qtyStr, setQtyStr] = useState(String(Math.max(v.moq, 1000)));
  const qty = Math.round(Number(qtyStr) || 0);
  const e = landedEstimate(state, v.id, mat, qty, hub);
  const fcTotal = e.priceFC * qty;
  const advance = e.priceINR * qty * v.advancePct;
  const onArrival = v.type === 'domestic' ? DOM_INBOUND_FIXED : (e.freight + e.duty + e.gst) * qty;
  const balance = v.type === 'domestic' ? (e.priceINR + e.gst) * qty : e.priceINR * qty * (1 - v.advancePct);
  const storageAfter = hubUnits(state, hub) + qty;
  const usage = mrp(state).materials.find((x) => x.material === mat)!;
  const warnings: { tone: 'bad' | 'warn'; text: string }[] = [];

  if (qty < v.moq) warnings.push({ tone: 'bad', text: `Below the minimum order quantity of ${num(v.moq)}.` });

  if (state.vendorHold[v.id]) warnings.push({ tone: 'bad', text: 'Vendor has you on credit hold – pay overdue invoices first.' });

  if (!v.gstValid) warnings.push({ tone: 'bad', text: `GSTIN suspended: ${inr(e.gst * qty)} of GST becomes a cost (no ITC).` });

  if (!v.vetted) warnings.push({ tone: 'warn', text: `Unvetted vendor: expected ${pct(e.defectRate)} rejects, no credit for defective parts.` });

  if (storageAfter > HUBS[hub].storageUnits) warnings.push({ tone: 'warn', text: `${HUBS[hub].name} would hold ${num(storageAfter)} units (capacity ${num(HUBS[hub].storageUnits)}) – overflow goes to a 3PL at extra cost.` });

  if (usage.coverOnHand < e.leadMin) warnings.push({ tone: 'warn', text: `Only ${usage.coverOnHand.toFixed(1)} days of stock on hand but this vendor needs ${e.leadMin}+ days – risk of a stock-out.` });

  if (v.advancePct > 0 && state.balances.CASH - advance < -creditLimit(state)) warnings.push({ tone: 'bad', text: 'The advance would exceed your usable cash credit (drawing power).' });

  if (e.antiDumping > 0) warnings.push({ tone: 'warn', text: `Anti-dumping duty applies to this origin: ${inr(e.antiDumping * qty)} on this lot.` });

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <Card guide="mm-create-po" title={<span>New purchase order <TCode>ME21N</TCode></span>} subtitle="Prices are confirmed at order; FX for imports is fixed only when you pay">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Material">
            <Select
              value={mat}
              onChange={(ev) => {
                const m = oneOf(MATERIAL_IDS, ev.target.value, mat);
                setMat(m);
                const vs = VENDOR_IDS.filter((x) => VENDORS[x].prices[m] !== undefined);
                setVendorId(vs[0]);
                setHub(MATERIALS[m].usedIn === 'VALVE' ? 'KOCHI' : 'PUNE');
                setQtyStr(String(Math.max(VENDORS[vs[0]].moq, 1000)));
              }}
            >
              {MATERIAL_IDS.map((m) => (
                <option key={m} value={m}>
                  {MATERIALS[m].name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Vendor">
            <Select
              value={v.id}
              onChange={(ev) => {
                setVendorId(ev.target.value);
                const nv = VENDORS[ev.target.value];

                if (qty < nv.moq) setQtyStr(String(nv.moq));
              }}
            >
              {vendors.map((x) => (
                <option key={x} value={x}>
                  {VENDORS[x].name} – {VENDORS[x].city.split(',').pop()?.trim()}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={`Quantity (${MATERIALS[mat].unit})`} hint={`MOQ ${num(v.moq)} · usage ≈ ${num(usage.usagePerDay)}/day → this lot lasts ~${usage.usagePerDay > 0 ? Math.round(qty / usage.usagePerDay) : '—'} days`}>
            <Input type="number" min={v.moq} step={100} value={qtyStr} onChange={(ev) => setQtyStr(ev.target.value)} />
          </Field>
          <Field label="Deliver to plant / hub" hint={`Used at ${MATERIALS[mat].usedIn === 'VALVE' ? 'the valve line' : 'the controller line'}; production needs parts at the same plant`}>
            <Select value={hub} onChange={(ev) => setHub(oneOf(HUB_IDS, ev.target.value, hub))}>
              {HUB_IDS.map((h) => (
                <option key={h} value={h}>
                  {HUBS[h].name} ({num(hubUnits(state, h))}/{num(HUBS[h].storageUnits)} units)
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {warnings.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {warnings.map((w) => (
              <li key={w.text} className={cx('flex items-start gap-2 rounded-md px-3 py-2 text-[13px]', w.tone === 'bad' ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn')}>
                <Icon name="alert" size={16} className="mt-0.5 shrink-0" /> {w.text}
              </li>
            ))}
          </ul>
        )}
        <Button variant="primary" className="mt-4 w-full" disabled={qty < v.moq || !!state.vendorHold[v.id] || state.finished} onClick={() => dispatch({ type: 'CREATE_PO', vendorId: v.id, materialId: mat, qty, hub })}>
          Create purchase order · {inrShort(e.landed * qty)}
        </Button>
      </Card>
      <Card title="Cost & cash preview" subtitle={`${v.name} · ${v.termsLabel}`}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px]">
          <span className="text-muted">Order value</span>
          <span className="tabular text-right">{money(fcTotal, v.currency)}{v.currency !== 'INR' && ` @ ${(e.priceINR / e.priceFC).toFixed(2)}`}</span>
          <span className="text-muted">Landed cost per unit</span>
          <span className="tabular text-right font-semibold">{inr(e.landed)}</span>
          <span className="text-muted">Effective per good unit</span>
          <span className="tabular text-right">{inr(e.effective)}</span>
          <span className="text-muted">Inventory value added</span>
          <span className="tabular text-right">{inr(e.landed * qty)}</span>
          <span className="text-muted">GST / IGST {e.gstRecoverable ? '(ITC, recoverable)' : '(blocked – cost)'}</span>
          <span className={cx('tabular text-right', !e.gstRecoverable && 'text-bad')}>{inr(e.gst * qty)}</span>
          <span className="text-muted">Expected arrival</span>
          <span className="tabular text-right">
            {dateLabel(state.day + e.leadMin)} – {dateLabel(state.day + e.leadMax)}
          </span>
        </div>
        <div className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">Cash-out timeline</div>
        <ol className="mt-2 space-y-2">
          {[
            { when: 'Today (PO)', what: v.advancePct ? `${Math.round(v.advancePct * 100)} % advance by T/T` : 'No advance', amt: advance },
            { when: `On arrival (~${dateLabel(state.day + e.leadMin)})`, what: v.type === 'domestic' ? 'Truck freight' : 'Ocean freight, clearing, BCD + SWS, IGST at the port', amt: onArrival },
            { when: v.netDays ? `~${v.netDays} days after arrival` : 'Settled by advance', what: v.type === 'domestic' ? 'Vendor invoice incl. 18 % GST' : `Balance to vendor in ${v.currency} at the spot rate on that day`, amt: balance },
          ].map((x) => (
            <li key={x.when} className="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2 text-[13px]">
              <div>
                <div className="font-medium">{x.when}</div>
                <div className="text-xs text-muted">{x.what}</div>
              </div>
              <span className="tabular font-semibold">{inr(x.amt)}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-muted">
          Cash today: {inrShort(state.balances.CASH)} · cash-credit headroom {inrShort(creditLimit(state) + Math.min(0, state.balances.CASH))}.{' '}
          {v.currency !== 'INR' && `Foreign-currency payments use your ${v.currency} EEFC balance (${money(state.eefc[v.currency].fc, v.currency)}) first, then the bank at spot + 0.25 %.`}
        </p>
      </Card>
    </div>
  );
}

// ── PO list ──────────────────────────────────────────────────
function OrdersView() {
  const { state, dispatch } = useSim();
  const list = [...state.pos].sort((a, b) => (a.status === b.status ? b.day - a.day : a.status === 'open' ? -1 : 1)).slice(0, 80);
  const expediteCost = (p: PurchaseOrder) => (VENDORS[p.vendorId].type === 'import' ? p.qty * MATERIALS[p.materialId].airFreight + EXPEDITE_IMPORT_FIXED : p.qty * EXPEDITE_DOM_PER_UNIT + EXPEDITE_DOM_FIXED);

  if (!list.length) return <Empty>No purchase orders yet. Create one from Stock or Vendor comparison.</Empty>;

  return (
    <Card guide="mm-orders" title={<span>Purchase orders <TCode>ME2M</TCode></span>} subtitle="Open orders first · expediting switches imports to air freight (arrives in 4 days) or domestic to express trucks (−2 days)" bodyClass="p-0">
      <Table className="rounded-none border-0">
        <thead>
          <tr>
            <th className={th}>PO</th>
            <th className={th}>Vendor</th>
            <th className={th}>Material</th>
            <th className={thR}>Qty</th>
            <th className={th}>Hub</th>
            <th className={thR}>Ordered</th>
            <th className={th}>Progress</th>
            <th className={thR}>Arrival</th>
            <th className={thR}>Landed/unit</th>
            <th className={thR}>Rejects</th>
            <th className={th}>Invoice</th>
            <th className={th} />
          </tr>
        </thead>
        <tbody>
          {list.map((p) => {
            const v = VENDORS[p.vendorId];
            const total = Math.max(1, p.promisedEta - p.day);
            const prog = p.status === 'received' ? 1 : (state.day - p.day) / total;
            const canExpedite = p.status === 'open' && !p.expedited && (v.type === 'import' ? p.eta - state.day > 4 : p.eta - state.day > 1);

            return (
              <tr key={p.id}>
                <td className={cx(td, 'tabular font-medium')}>
                  <DocLink kind="PO" id={p.id} />
                  {p.auto && <div><Badge tone="neutral">auto (ROP)</Badge></div>}
                </td>
                <td className={td}>
                  <div>{v.name}</div>
                  <div className="text-[12px] text-muted">{v.type === 'import' ? `${v.city} → ${HUBS[p.hub].port.split('–')[0].trim()}` : `${v.city} → ${HUBS[p.hub].name}`}</div>
                </td>
                <td className={td}>{MATERIALS[p.materialId].name}</td>
                <td className={tdR}>{num(p.qty)}</td>
                <td className={td}>{p.hub === 'KOCHI' ? 'Kochi' : 'Pune'}</td>
                <td className={tdR}>{dateLabel(p.day)}</td>
                <td className={cx(td, 'min-w-[8rem]')}>
                  <Progress value={prog} tone={p.status === 'received' ? 'good' : p.eventDelay || p.delayNotified ? 'warn' : 'info'} />
                  <div className="mt-1 flex flex-wrap gap-1">
                    {p.status === 'received' ? <Badge tone="good">Received {dateLabel(p.receivedDay ?? p.day)}</Badge> : <Badge tone="info">{v.type === 'import' ? (state.day - p.day > 3 ? 'On the water' : 'Booked / loading') : 'In transit'}</Badge>}
                    {p.eventDelay > 0 && <Badge tone="warn">+{p.eventDelay} d disruption</Badge>}
                    {p.expedited && <Badge tone="neutral">Expedited</Badge>}
                  </div>
                </td>
                <td className={tdR}>{p.status === 'received' ? dateLabel(p.receivedDay ?? p.day) : `${dateLabel(p.promisedEta)} (${p.promisedEta - state.day} d)`}</td>
                <td className={tdR}>{p.landedUnitCost ? inr(p.landedUnitCost) : '—'}</td>
                <td className={cx(tdR, (p.defectQty ?? 0) / p.qty > 0.04 && 'text-bad')}>{p.defectQty === undefined ? '—' : num(p.defectQty)}</td>
                <td className={td}>{p.invoice ? <InvoiceBadge status={p.invoice.status} /> : <span className="text-muted">—</span>}</td>
                <td className={cx(td, 'text-right')}>
                  {canExpedite && (
                    <Button size="sm" variant="secondary" onClick={() => dispatch({ type: 'EXPEDITE_PO', poId: p.id })} title="Pay to speed up delivery">
                      Expedite {inrShort(expediteCost(p))}
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </Card>
  );
}

// ── Invoice verification (MIRO) ─────────────────────────────
const INV_STATUS: Record<string, { tone: Tone; text: string }> = {
  expected: { tone: 'neutral', text: 'Awaited' },
  blocked: { tone: 'bad', text: 'Blocked' },
  creditRequested: { tone: 'warn', text: 'Credit memo due' },
  posted: { tone: 'good', text: 'Posted' },
  credited: { tone: 'good', text: 'Credited' },
};

function InvoiceBadge({ status }: { status: string }) {
  const x = INV_STATUS[status];

  return <Badge tone={x.tone}>{x.text}</Badge>;
}

function InvoiceView() {
  const { state, dispatch } = useSim();
  const withInv = state.pos.filter((p) => p.invoice);
  const attention = withInv.filter((p) => p.invoice!.status === 'blocked' || p.invoice!.status === 'creditRequested');
  const awaited = withInv.filter((p) => p.invoice!.status === 'expected');
  const posted = withInv.filter((p) => p.invoice!.status === 'posted' || p.invoice!.status === 'credited').sort((a, b) => (b.invoice!.postedDay ?? 0) - (a.invoice!.postedDay ?? 0)).slice(0, 25);
  const apOf = (id?: string) => state.apItems.find((i) => i.id === id);
  let grni = 0;
  let irnr = 0;

  for (const p of state.pos) {
    if (p.grir > 0) grni += p.grir;
    else irnr -= p.grir;
  }

  const blockedValue = attention.reduce((a, p) => a + (apOf(p.invoice!.apId)?.bookedINR ?? 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Blocked for payment" value={num(attention.length)} sub={inrShort(blockedValue)} tone={attention.length ? 'bad' : undefined} />
        <Stat label="Invoices awaited" value={num(awaited.length)} sub="Goods received, bill not yet in" />
        <Stat label="GR/IR – received, not invoiced" value={inrShort(grni)} sub={irnr > 0.5 ? `Invoiced, not received ${inrShort(irnr)}` : 'Accrued liability'} />
        <Stat label="F110 payment run" value={state.settings.paymentStrategy === 'DISCOUNT' ? 'Take discounts' : 'Pay on due date'} sub="Change in Finance › Cash flow" />
      </div>
      <Card guide="mm-miro"
        title={<span>Blocked invoices <TCode>MIRO · MRBR</TCode></span>}
        subtitle="Three-way match: the invoice must agree with the purchase order price (±1 %) and with the quantity received. Mismatches are posted with a payment block."
        bodyClass="p-0"
      >
        {attention.length ? (
          <Table className="rounded-none border-0">
            <thead>
              <tr>
                <th className={th}>Invoice</th>
                <th className={th}>Vendor / PO</th>
                <th className={th}>Three-way match</th>
                <th className={thR}>Amount</th>
                <th className={thR}>Net due</th>
                <th className={th}>Status</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {attention.map((p) => {
                const inv = p.invoice!;
                const v = VENDORS[p.vendorId];
                const ap = apOf(inv.apId);
                const cur = v.currency;
                const priceBad = Math.abs(inv.price - p.unitPrice) / p.unitPrice > 0.01;
                const qtyBad = inv.qty > (p.grQty ?? 0);

                return (
                  <tr key={p.id}>
                    <td className={td}>
                      <div className="tabular font-medium">{inv.doc}</div>
                      <div className="text-[12px] text-muted">MIRO {inv.miroDoc} · {dateLabel(inv.postedDay ?? inv.arrival)}</div>
                    </td>
                    <td className={td}>
                      <div>{v.name}</div>
                      <DocLink kind="PO" id={p.id} className="text-[12px]" />
                    </td>
                    <td className={td}>
                      <table className="text-[12px]">
                        <thead>
                          <tr className="text-muted">
                            <td className="pr-3" />
                            <td className="pr-3 text-right">Qty</td>
                            <td className="text-right">Price</td>
                          </tr>
                        </thead>
                        <tbody className="tabular">
                          <tr>
                            <td className="pr-3 text-muted">PO</td>
                            <td className="pr-3 text-right">{num(p.qty)}</td>
                            <td className="text-right">{money(p.unitPrice, cur)}</td>
                          </tr>
                          <tr>
                            <td className="pr-3 text-muted">GR</td>
                            <td className="pr-3 text-right">{num(p.grQty ?? 0)}</td>
                            <td className="text-right text-muted">—</td>
                          </tr>
                          <tr className="font-semibold">
                            <td className="pr-3 text-muted">Invoice</td>
                            <td className={cx('pr-3 text-right', qtyBad && 'text-bad')}>{num(inv.qty)}</td>
                            <td className={cx('text-right', priceBad && 'text-bad')}>{money(inv.price, cur)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </td>
                    <td className={tdR}>
                      {ap ? money(ap.fcOpen, ap.currency) : '—'}
                      {(() => {
                        const over = Math.max(0, inv.varianceINR ?? 0) + Math.max(0, inv.qty - (p.grQty ?? 0)) * p.unitPrice * (cur === 'INR' ? 1 : state.fx[cur]);

                        return over > 0.5 ? <div className="text-[12px] text-bad">over-billed {inr(over)}{cur === 'INR' ? ' + GST' : ''}</div> : null;
                      })()}
                    </td>
                    <td className={cx(tdR, ap && ap.dueDay < state.day && 'text-bad')}>{ap ? `${dateLabel(ap.dueDay)}${ap.msme ? ' · MSME' : ''}` : '—'}</td>
                    <td className={td}>
                      <InvoiceBadge status={inv.status} />
                      {inv.status === 'creditRequested' && <div className="mt-0.5 text-[12px] text-muted">expected ~{dateLabel(inv.creditDue ?? state.day)}</div>}
                      {inv.creditRejected && <div className="mt-0.5 text-[12px] text-bad">Vendor refused credit</div>}
                      <div className="mt-0.5 max-w-[14rem] text-[12px] text-muted">{inv.reason}</div>
                    </td>
                    <td className={cx(td, 'text-right')}>
                      <div className="flex flex-col items-end gap-1">
                        {inv.status === 'blocked' && !inv.creditRejected && (
                          <Button size="sm" variant="primary" onClick={() => dispatch({ type: 'REQUEST_CREDIT_MEMO', poId: p.id })} title="Ask the vendor to correct the invoice">
                            Request credit memo
                          </Button>
                        )}
                        <Button size="sm" variant="secondary" onClick={() => dispatch({ type: 'ACCEPT_INVOICE', poId: p.id })} title="Accept the invoice as billed and release the payment block">
                          Accept & release
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        ) : (
          <div className="p-4">
            <Empty>No blocked invoices. Every posted invoice matched its purchase order and goods receipt.</Empty>
          </div>
        )}
      </Card>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title={<span>Goods received, invoice awaited <TCode>MB5S</TCode></span>} subtitle="Domestic vendors bill a few days after delivery; import documents arrive with the goods" bodyClass="p-0">
          {awaited.length ? (
            <Table className="rounded-none border-0">
              <thead>
                <tr>
                  <th className={th}>PO</th>
                  <th className={th}>Vendor</th>
                  <th className={thR}>GR date</th>
                  <th className={thR}>GR/IR</th>
                  <th className={thR}>Invoice due in</th>
                </tr>
              </thead>
              <tbody>
                {awaited.map((p) => (
                  <tr key={p.id}>
                    <td className={td}>
                      <DocLink kind="PO" id={p.id} />
                    </td>
                    <td className={td}>{VENDORS[p.vendorId].name}</td>
                    <td className={tdR}>{dateLabel(p.receivedDay ?? p.day)}</td>
                    <td className={tdR}>{inr(p.grir)}</td>
                    <td className={tdR}>~{Math.max(0, p.invoice!.arrival - state.day)} d</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <div className="p-4">
              <Empty>All received goods have been invoiced.</Empty>
            </div>
          )}
        </Card>
        <Card title="Recently posted invoices" subtitle="Price differences within tolerance go to stock (moving average price) or, if the stock is gone, to price differences" bodyClass="p-0">
          {posted.length ? (
            <Table className="rounded-none border-0">
              <thead>
                <tr>
                  <th className={th}>Invoice</th>
                  <th className={th}>Vendor</th>
                  <th className={thR}>Posted</th>
                  <th className={thR}>Price diff.</th>
                  <th className={th}>Payment</th>
                </tr>
              </thead>
              <tbody>
                {posted.map((p) => {
                  const inv = p.invoice!;
                  const ap = apOf(inv.apId);

                  return (
                    <tr key={p.id}>
                      <td className={td}>
                        <div className="tabular">{inv.doc}</div>
                        <DocLink kind="PO" id={p.id} className="text-[12px]" />
                      </td>
                      <td className={td}>{VENDORS[p.vendorId].name}</td>
                      <td className={tdR}>{dateLabel(inv.postedDay ?? 0)}</td>
                      <td className={cx(tdR, (inv.varianceINR ?? 0) > 0.5 && 'text-bad')}>{inv.varianceINR ? signedShort(-inv.varianceINR) : '—'}</td>
                      <td className={td}>
                        {!ap ? <Badge tone="neutral">Advance</Badge> : ap.status === 'cleared' ? <Badge tone="good">Paid {dateLabel(ap.clearedDay ?? 0)}</Badge> : <Badge tone={ap.dueDay < state.day ? 'bad' : 'info'}>Due {dateLabel(ap.dueDay)}</Badge>}
                        {inv.status === 'credited' && <Badge tone="good" className="ml-1">Credited {inrShort(inv.creditINR ?? 0)}</Badge>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          ) : (
            <div className="p-4">
              <Empty>No vendor invoices yet.</Empty>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

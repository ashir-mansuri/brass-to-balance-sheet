// Document flow (SAP "Display document flow"): every business document
// in the chain behind a purchase order or a sales order, with the
// accounting entry each one posted.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { HUBS, MATERIALS, PRODUCTS, REGIONS, VENDORS } from '../data/masterData';
import { dateLabel } from '../engine/calc';
import { ACCOUNTS } from '../engine/ledger';
import type { JournalEntry, SimState } from '../engine/types';
import { useSim } from '../hooks/useSimulation';
import { inr, money, num } from '../lib/format';
import { Icon } from './icons';
import { Badge, Button, cx, Modal, type Tone } from './ui';

type Target = { kind: 'PO' | 'SO'; id: string } | null;
const Ctx = createContext<(t: Target) => void>(() => {});

export function DocFlowProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<Target>(null);
  return (
    <Ctx.Provider value={setT}>
      {children}
      {t && <DocFlowModal target={t} onClose={() => setT(null)} />}
    </Ctx.Provider>
  );
}

/** A document number that opens its document flow */
export function DocLink({ kind, id, className }: { kind: 'PO' | 'SO'; id: string; className?: string }) {
  const open = useContext(Ctx);
  return (
    <button onClick={() => open({ kind, id })} className={cx('tabular font-medium text-brand underline decoration-brand/30 underline-offset-2 hover:decoration-brand', className)} title="Display document flow">
      {id}
    </button>
  );
}

interface Node {
  tcode: string;
  title: string;
  doc?: string;
  day?: number;
  status?: { tone: Tone; text: string };
  lines?: string[];
  je?: number;
  pending?: boolean;
}

function poNodes(s: SimState, id: string): { head: string; nodes: Node[] } | null {
  const p = s.pos.find((x) => x.id === id);
  if (!p) return null;
  const v = VENDORS[p.vendorId];
  const m = MATERIALS[p.materialId];
  const cur = v.currency;
  const inv = p.invoice;
  const ap = inv?.apId ? s.apItems.find((i) => i.id === inv.apId) : undefined;
  const nodes: Node[] = [
    {
      tcode: 'ME21N', title: 'Purchase order', doc: p.id, day: p.day, status: { tone: 'good', text: 'Created' },
      lines: [`${num(p.qty)} × ${m.name} @ ${money(p.unitPrice, cur)} = ${money(p.qty * p.unitPrice, cur)}`, `${v.name} → ${HUBS[p.hub].name} · terms: ${v.termsLabel}`, `Promised arrival ${dateLabel(p.promisedEta)}`],
    },
  ];
  if (p.advanceFC > 0)
    nodes.push({ tcode: 'F-48', title: 'Down payment to vendor', day: p.day, je: p.advanceJe, status: { tone: 'good', text: 'Paid' }, lines: [`${money(p.advanceFC, cur)} = ${inr(p.advanceINR)} (Dr Advances to vendors)`] });
  nodes.push(
    p.grDoc
      ? {
          tcode: 'MIGO 101', title: 'Goods receipt', doc: p.grDoc, day: p.receivedDay, je: p.grJe, status: { tone: (p.defectQty ?? 0) > 0 ? 'warn' : 'good', text: 'Posted' },
          lines: [`${num(p.grQty ?? 0)} accepted into stock at ${HUBS[p.hub].name}${p.defectQty ? ` · ${num(p.defectQty)} rejected at inspection${v.vetted ? ' (returned, movement 122)' : ' (scrapped, movement 551)'}` : ''}`, 'Dr Raw materials · Cr GR/IR clearing at PO price'],
        }
      : { tcode: 'MIGO 101', title: 'Goods receipt', pending: true, lines: [`Expected ${dateLabel(p.promisedEta)}`] },
  );
  if (inv) {
    const st: Record<string, { tone: Tone; text: string }> = {
      expected: { tone: 'neutral', text: `Expected ${dateLabel(inv.arrival)}` },
      blocked: { tone: 'bad', text: `Blocked: ${inv.block === 'PRICE' ? 'price' : inv.block === 'QTY' ? 'quantity' : 'price + quantity'}` },
      creditRequested: { tone: 'warn', text: 'Credit memo requested' },
      posted: { tone: 'good', text: 'Posted · free for payment' },
      credited: { tone: 'good', text: 'Credit memo received' },
    };
    nodes.push({
      tcode: 'MIRO', title: `Vendor invoice ${inv.doc}`, doc: inv.miroDoc, day: inv.postedDay, je: inv.je, pending: inv.status === 'expected', status: st[inv.status],
      lines: [
        `Billed ${num(inv.qty)} @ ${money(inv.price, cur)} = ${money(inv.qty * inv.price, cur)}`,
        `Three-way match: PO ${num(p.qty)} @ ${money(p.unitPrice, cur)} · GR ${num(p.grQty ?? 0)} · invoice ${num(inv.qty)} @ ${money(inv.price, cur)}`,
        ...(inv.reason ? [`Variance: ${inv.reason}`] : []),
        ...(inv.varianceINR ? [`Price difference ${inr(inv.varianceINR)} → ${inv.varianceAcc === 'RM' ? 'stock (moving average price)' : 'price-difference account'}`] : []),
        ...(inv.creditRejected ? ['Vendor refused a credit memo'] : []),
      ],
    });
    if (inv.status === 'credited') nodes.push({ tcode: 'MIRO', title: 'Subsequent credit (credit memo)', day: inv.creditDue, status: { tone: 'good', text: 'Posted' }, lines: [`${inr(inv.creditINR ?? 0)} credited, payment block removed`] });
  }
  if (ap)
    nodes.push(
      ap.status === 'cleared'
        ? { tcode: 'F110', title: 'Outgoing payment', day: ap.clearedDay, je: ap.clearingJe, status: { tone: 'good', text: 'Cleared' }, lines: [`${money(ap.fcAmount, cur)} paid${ap.discountPct && ap.clearedDay !== undefined && ap.clearedDay <= (ap.discountUntil ?? -1) ? ` less ${(ap.discountPct * 100).toFixed(1)} % cash discount` : ''}`] }
        : { tcode: 'F110', title: 'Outgoing payment', pending: true, status: ap.blocked ? { tone: 'bad', text: 'Payment block' } : undefined, lines: [`${money(ap.fcOpen, cur)} due ${dateLabel(ap.dueDay)}${ap.discountUntil && ap.discountUntil >= s.day ? ` · discount until ${dateLabel(ap.discountUntil)}` : ''}`] },
    );
  else if (inv && inv.status !== 'expected' && p.advanceFC > 0) nodes.push({ tcode: 'F110', title: 'Outgoing payment', status: { tone: 'good', text: 'Settled by down payment' } });
  if (p.grDoc)
    nodes.push({
      tcode: 'MR11', title: 'GR/IR clearing account', status: Math.abs(p.grir) < 0.01 ? { tone: 'good', text: 'Balanced' } : { tone: 'warn', text: `${p.grir > 0 ? 'Credit' : 'Debit'} ${inr(Math.abs(p.grir))}` },
      lines: [p.grir > 0.01 ? 'Goods received, not yet invoiced – an accrued liability' : p.grir < -0.01 ? 'Invoiced quantity above goods received' : p.grirCleared ? `Residue of ${inr(Math.abs(p.grirCleared))} written off at period end` : 'GR value = invoice value at PO price'],
    });
  return { head: `Purchase order ${p.id} · ${v.name} · ${m.name}`, nodes };
}

function soNodes(s: SimState, id: string): { head: string; nodes: Node[] } | null {
  const o = s.salesOrders.find((x) => x.id === id);
  if (!o) return null;
  const r = REGIONS[o.region];
  const p = PRODUCTS[o.productId];
  const nodes: Node[] = [
    {
      tcode: 'VA01', title: 'Sales order', doc: o.id, day: o.day,
      status: o.creditBlock ? { tone: 'bad', text: 'Credit block' } : o.status === 'cancelled' ? { tone: 'bad', text: 'Cancelled' } : o.status === 'closed' ? { tone: 'good', text: 'Completed' } : { tone: 'info', text: 'Open' },
      lines: [`${num(o.qty)} × ${p.short} @ ${money(o.priceFC, o.currency)} for ${r.customer}${o.shipTo ? ` (ship-to ${o.shipTo})` : ''}`, `Requested delivery ${dateLabel(o.dueDay)} · payment term ${o.termId}`, ...(o.creditReleased ? ['Released from credit block manually (VKM3)'] : [])],
    },
  ];
  for (const f of o.flow) {
    const ar = s.arItems.find((i) => i.id === f.arId);
    nodes.push({ tcode: 'VL01N', title: 'Outbound delivery', doc: f.delivery, day: f.day, status: { tone: 'good', text: 'Picked & packed' }, lines: [`${num(f.qty)} units`] });
    nodes.push({ tcode: 'VL02N', title: 'Post goods issue', doc: f.pgi, day: f.day, je: f.pgiJe, status: { tone: 'good', text: 'Posted' }, lines: ['Dr Cost of goods sold · Cr Finished goods (moving average price), outbound freight paid'] });
    nodes.push({ tcode: 'VF01', title: 'Billing document', doc: f.billing, day: f.day, je: f.je, status: { tone: 'good', text: 'Posted to FI' }, lines: [`Dr Trade receivables · Cr Revenue${o.currency === 'INR' ? ' + GST output tax' : ' (zero-rated export under LUT)'}`] });
    if (ar)
      nodes.push(
        ar.status === 'cleared'
          ? { tcode: 'F-28', title: 'Incoming payment', day: ar.clearedDay, je: ar.clearingJe, status: { tone: 'good', text: 'Cleared' }, lines: [`${money(ar.fcAmount, ar.currency)} received`] }
          : { tcode: 'F-28', title: 'Incoming payment', pending: true, status: ar.dueDay < s.day ? { tone: 'bad', text: 'Overdue' } : undefined, lines: [`${money(ar.fcOpen, ar.currency)} due ${dateLabel(ar.dueDay)}`] },
      );
  }
  if (!o.flow.length && o.status === 'open') nodes.push({ tcode: 'VL01N', title: 'Outbound delivery', pending: true, lines: [o.creditBlock ? 'Blocked – no delivery until credit release' : 'Waiting for stock / ship window'] });
  return { head: `Sales order ${o.id} · ${r.customer} · ${p.short}`, nodes };
}

function JeLines({ je }: { je: JournalEntry }) {
  return (
    <table className="mt-1.5 w-full text-[11px]">
      <tbody>
        {je.lines.map((l, i) => (
          <tr key={i} className="text-muted">
            <td className={cx('py-px', l.amt < 0 && 'pl-5')}>
              <span className="tabular mr-1.5 text-[10px]">{ACCOUNTS[l.acc].gl}</span>
              {ACCOUNTS[l.acc].name}
            </td>
            <td className="tabular py-px text-right">{l.amt > 0 ? `Dr ${inr(l.amt)}` : ''}</td>
            <td className="tabular py-px pl-3 text-right">{l.amt < 0 ? `Cr ${inr(-l.amt)}` : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function DocFlowModal({ target, onClose }: { target: NonNullable<Target>; onClose: () => void }) {
  const { state, dispatch } = useSim();
  const [showJe, setShowJe] = useState(true);
  useEffect(() => {
    dispatch({ type: 'VISIT', key: `docflow:${target.kind}` });
  }, [target.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = target.kind === 'PO' ? poNodes(state, target.id) : soNodes(state, target.id);
  return (
    <Modal open onClose={onClose} wide title={<span className="flex items-center gap-2"><Icon name="book" /> Document flow</span>} footer={<Button variant="primary" onClick={onClose}>Close</Button>}>
      {!data ? (
        <p className="text-sm text-muted">This document has been archived (only recent documents are kept in the cockpit).</p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold">{data.head}</div>
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <input type="checkbox" checked={showJe} onChange={(e) => setShowJe(e.target.checked)} /> Show accounting entries
            </label>
          </div>
          <ol className="relative space-y-2 border-l-2 border-line pl-5">
            {data.nodes.map((n, i) => {
              const je = n.je ? state.journal.find((j) => j.id === n.je) : undefined;
              return (
                <li key={i} className="relative">
                  <span className={cx('absolute -left-[27px] top-2.5 h-3 w-3 rounded-full border-2 border-white', n.pending ? 'bg-line' : n.status?.tone === 'bad' ? 'bg-bad' : n.status?.tone === 'warn' ? 'bg-warn' : 'bg-good')} />
                  <div className={cx('rounded-md border px-3 py-2', n.pending ? 'border-dashed border-line bg-canvas/60' : 'border-line bg-white')}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-shell px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">{n.tcode}</span>
                      <span className="text-[13px] font-semibold">{n.title}</span>
                      {n.doc && <span className="tabular text-[12px] text-muted">{n.doc}</span>}
                      {n.day !== undefined && <span className="text-[12px] text-muted">· {dateLabel(n.day)}</span>}
                      {n.status && <Badge tone={n.status.tone}>{n.status.text}</Badge>}
                      {n.je ? <span className="ml-auto text-[11px] text-muted">FI doc #{n.je}</span> : null}
                    </div>
                    {n.lines?.map((l, k) => (
                      <div key={k} className="mt-0.5 text-[12px] text-muted">
                        {l}
                      </div>
                    ))}
                    {showJe && je && <JeLines je={je} />}
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </Modal>
  );
}

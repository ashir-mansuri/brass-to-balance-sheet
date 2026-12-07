// ─────────────────────────────────────────────────────────────
// GST sub-ledgers. Malabar has two registrations – Kerala (Kochi)
// and Maharashtra (Pune) – each with its own electronic liability
// and credit ledgers split into IGST / CGST / SGST. The general
// ledger keeps the totals (GST_OUT, GST_ITC); this module keeps the
// split and applies the credit-utilisation order (s.49, Rule 88A).
// ─────────────────────────────────────────────────────────────
import { GST_RATE, HUBS } from '../data/masterData';
import { r2 } from './ledger';
import type { GstLedger, HubId, RegCode, SimState, StateCode, TaxHead } from './types';

export const REGS: RegCode[] = ['KL', 'MH'];
export const HEADS: TaxHead[] = ['IGST', 'CGST', 'SGST'];
export const zeroHeads = (): Record<TaxHead, number> => ({ IGST: 0, CGST: 0, SGST: 0 });
export const emptyLedger = (): GstLedger => ({ out: zeroHeads(), itc: zeroHeads() });
export const regOf = (hub: HubId): RegCode => HUBS[hub].state;
export const sumHeads = (h: Record<TaxHead, number>) => r2(h.IGST + h.CGST + h.SGST);

/** Tax on a taxable value: CGST+SGST within a state, IGST across states. */
export function taxHeads(taxable: number, from: StateCode, to: StateCode): Record<TaxHead, number> {
  const tax = r2(taxable * GST_RATE);

  if (from === to) {
    const half = r2(tax / 2);

    return { IGST: 0, CGST: half, SGST: r2(tax - half) };
  }

  return { IGST: tax, CGST: 0, SGST: 0 };
}

export function addOutput(s: SimState, reg: RegCode, h: Record<TaxHead, number>) {
  for (const k of HEADS) s.gst.reg[reg].out[k] = r2(s.gst.reg[reg].out[k] + h[k]);
}

export function addItc(s: SimState, reg: RegCode, h: Record<TaxHead, number>) {
  for (const k of HEADS) s.gst.reg[reg].itc[k] = r2(s.gst.reg[reg].itc[k] + h[k]);
}

/**
 * Set off liabilities against credit in the legal order:
 * IGST credit → IGST, then CGST, then SGST (Rule 88A: IGST credit first);
 * CGST credit → CGST, then IGST; SGST credit → SGST, then IGST.
 * CGST credit can never pay SGST and vice versa.
 */
export function settle(out: Record<TaxHead, number>, itc: Record<TaxHead, number>) {
  const L = { ...out };
  const C = { ...itc };

  const use = (from: TaxHead, to: TaxHead) => {
    const x = Math.max(0, Math.min(C[from], L[to]));
    C[from] = r2(C[from] - x);
    L[to] = r2(L[to] - x);
  };

  use('IGST', 'IGST');
  use('IGST', 'CGST');
  use('IGST', 'SGST');
  use('CGST', 'CGST');
  use('CGST', 'IGST');
  use('SGST', 'SGST');
  use('SGST', 'IGST');
  const creditUsed = { IGST: r2(itc.IGST - C.IGST), CGST: r2(itc.CGST - C.CGST), SGST: r2(itc.SGST - C.SGST) };

  return { cash: L, creditUsed, creditLeft: C };
}

export function cloneLedger(l: GstLedger): GstLedger {
  return { out: { ...l.out }, itc: { ...l.itc } };
}

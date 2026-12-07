// ─────────────────────────────────────────────────────────────
// Procure-to-pay document flow, SAP style:
//   ME21N purchase order → MIGO goods receipt (Dr stock / Cr GR/IR)
//   → MIRO invoice verification, three-way match PO ↔ GR ↔ invoice
//     (Dr GR/IR + GST credit / Cr vendor; mismatches = payment block)
//   → credit memo or release (MRBR) → F110 payment run (tick.ts)
// ─────────────────────────────────────────────────────────────
import { BENCHMARK_VENDOR, CREDIT_MEMO_DAYS, DOM_INBOUND_FIXED, HUBS, IMPORT_FIXED, MATERIALS, PRICE_TOLERANCE, VENDORS } from '../data/masterData';
import { inrShort, money, num } from '../lib/format';
import { clamp, customsDuty, defectAdd, freightFactor, fxOf, hubState, nextWorkingDay, vendorPrice } from './calc';
import { addItc, regOf, sumHeads, taxHeads } from './gst';
import { JE, post, r2 } from './ledger';
import { addNews, bookQty } from './ops';
import type { Rng } from './rng';
import type { MaterialId, OpenItem, PurchaseOrder, SimState, TaxHead } from './types';

const pad = (n: number) => String(n).padStart(8, '0');

function addToMap(s: SimState, m: MaterialId, value: number, qty: number) {
  const before = bookQty(s, m);

  if (before + qty > 0) s.map[m] = r2((before * s.map[m] + value) / (before + qty));
}

/** Post a value change (price difference) into stock at moving average price */
function revalueMap(s: SimState, m: MaterialId, value: number) {
  const q = bookQty(s, m);

  if (q > 0) s.map[m] = r2(s.map[m] + value / q);
}

// ── MIGO: goods receipt (movement type 101) ─────────────────
export function goodsReceipt(s: SimState, rng: Rng, po: PurchaseOrder) {
  const v = VENDORS[po.vendorId];
  const m = MATERIALS[po.materialId];
  const reg = regOf(po.hub);
  const defectRate = clamp(v.defectRate + defectAdd(s, v.id), 0, 0.6);
  const defectQty = Math.min(po.qty, Math.round(po.qty * defectRate * (0.6 + 0.8 * rng.next())));
  const good = po.qty - defectQty;
  // vetted vendors take rejects back (return delivery 122); unvetted ones don't – we accept and scrap (551)
  const accept = v.vetted ? good : po.qty;
  const grDoc = `50${pad(++s.counters.gr)}`;
  let goodsINR: number;
  let stockValue: number;
  let scrap = 0;

  if (v.type === 'domestic') {
    goodsINR = r2(accept * po.unitPrice);
    stockValue = goodsINR + DOM_INBOUND_FIXED;
    const je = new JE(`MIGO 101 · GR ${grDoc} for PO ${po.id}: ${num(accept)} ${m.name}${v.vetted && defectQty ? ` (${num(defectQty)} rejected – return delivery 122)` : ''}`, grDoc);
    je.dr('RM', stockValue).cr('GRIR', goodsINR).cr('CASH', DOM_INBOUND_FIXED, 'customs');
    po.grJe = post(s, je);
    s.stats.domesticReceiptsValue += stockValue;
  } else {
    const spot = fxOf(s, v.currency);
    const fcTotal = po.qty * po.unitPrice;
    goodsINR = r2(accept * po.unitPrice * spot);
    const sea = r2(po.qty * m.seaFreight * freightFactor(s, v.lane));
    const freight = sea + IMPORT_FIXED;
    const c = customsDuty(s, m.id, v, fcTotal * spot, sea);
    const duty = r2(c.duty);
    const igst = r2(c.igst);
    const scripUse = r2(Math.min(s.incentives.scrips, c.bcd));
    s.incentives.scrips = r2(s.incentives.scrips - scripUse);
    s.stats.scripsUsed += scripUse;
    const extras = freight + duty;
    const extrasStock = v.vetted ? r2((extras * good) / po.qty) : extras;
    const extrasScrap = r2(extras - extrasStock);
    stockValue = goodsINR + extrasStock;
    scrap += extrasScrap;
    const je = new JE(`Bill of entry + MIGO 101 · GR ${grDoc} for PO ${po.id}: ${num(accept)} ${m.name} (duty ${num(duty)}, IGST ${num(igst)})`, grDoc);
    je.dr('RM', stockValue).dr('QUALITY', extrasScrap).dr('GST_ITC', igst);
    je.cr('GRIR', goodsINR).cr('EXP_INC_RCV', scripUse).cr('CASH', freight + duty + igst - scripUse, 'customs');
    addItc(s, reg, { IGST: igst, CGST: 0, SGST: 0 });
    po.grJe = post(s, je);
    s.stats.importReceiptsValue += stockValue + extrasScrap;
    addNews(
      s,
      `Import ${po.id} cleared at ${HUBS[po.hub].port}: ${num(accept)} ${m.name} · duty ${inrShort(duty)}${c.add ? ` (incl. anti-dumping ${inrShort(c.add)})` : ''} · IGST ${inrShort(igst)} (ITC)${scripUse ? ` · ${inrShort(scripUse)} paid by RoDTEP scrips` : ''}`,
      'logistics',
      defectQty / po.qty >= 0.05 ? 'warning' : 'info',
      defectQty ? `${num(defectQty)} parts rejected at incoming inspection${v.vetted ? ' – returned, the supplier will bill only good parts' : ' – unvetted supplier, scrapped at our cost'}.` : undefined,
    );
  }

  addToMap(s, m.id, stockValue, accept);
  s.inventory[po.hub][m.id] += accept;

  if (!v.vetted && defectQty > 0) {
    const sv = r2(defectQty * s.map[m.id]);
    post(s, new JE(`MIGO 551 · scrap ${num(defectQty)} rejected ${m.name} from PO ${po.id} (no supplier credit)`, grDoc).dr('QUALITY', sv).cr('RM', sv));
    s.inventory[po.hub][m.id] -= defectQty;
    scrap += sv;
  }

  po.grDoc = grDoc;
  po.grQty = accept;
  po.grir = r2(po.grir + goodsINR);
  po.status = 'received';
  po.receivedDay = s.day;
  po.goodQty = good;
  po.defectQty = defectQty;
  po.landedUnitCost = accept ? r2(stockValue / accept) : 0;
  const bench = VENDORS[BENCHMARK_VENDOR[m.id]];

  if (bench.id !== v.id) s.stats.importSavings += (vendorPrice(s, bench, m.id) + DOM_INBOUND_FIXED / po.qty) * good - (stockValue + scrap);
  s.stats.purchasesValue += stockValue + scrap;
  s.stats.defectUnits += defectQty;
  s.stats.qualityLoss += scrap;

  if (v.type === 'domestic' && defectQty / po.qty >= 0.04)
    addNews(s, `Quality: ${num(defectQty)} of ${num(po.qty)} ${m.name} rejected on ${po.id} (${v.name})`, 'quality', 'warning', v.vetted ? 'Returned to the supplier (movement 122).' : 'Unvetted supplier – scrapped at our cost (movement 551).');

  // The vendor's invoice: domestic invoices reach AP a few days later; import documents travel with the goods.
  let qty = accept;
  let price = v.type === 'domestic' ? vendorPrice(s, v, m.id) : po.unitPrice; // domestic vendors bill their current list price

  if (rng.next() < v.invoiceError) {
    const kind = rng.next();

    if (v.vetted && defectQty > 0 && kind < 0.5) qty = po.qty; // billed the parts we sent back → quantity block
    else if (kind < 0.75) price = Math.round(price * (1.03 + 0.04 * rng.next()) * 100) / 100; // wrong price → price block
    else qty = Math.max(1, accept - Math.round(accept * (0.03 + 0.07 * rng.next()))); // short-billed: no block, GR/IR residue for MR11
  }

  const lag = rng.int(v.invoiceLag[0], v.invoiceLag[1]);
  po.invoice = { doc: `${v.invPrefix}/27-28/${++s.counters.vinv}`, arrival: v.type === 'domestic' ? nextWorkingDay(s.day + lag) : s.day, qty, price, status: 'expected' };
}

// ── MIRO: invoice verification with three-way match ─────────
export function postInvoice(s: SimState, po: PurchaseOrder) {
  const inv = po.invoice!;
  const v = VENDORS[po.vendorId];
  const m = MATERIALS[po.materialId];
  const reg = regOf(po.hub);
  const grQty = po.grQty ?? 0;
  const miroDoc = `51${pad(++s.counters.miro)}`;
  const pDiff = (inv.price - po.unitPrice) / po.unitPrice;
  const priceBlock = Math.abs(pDiff) > PRICE_TOLERANCE + 1e-9;
  const qtyBlock = inv.qty > grQty;
  const block = priceBlock && qtyBlock ? 'PRICE+QTY' : priceBlock ? 'PRICE' : qtyBlock ? 'QTY' : undefined;
  const reasons: string[] = [];

  if (priceBlock) reasons.push(`price ${money(inv.price, v.currency)} vs PO ${money(po.unitPrice, v.currency)} (${pDiff > 0 ? '+' : ''}${(pDiff * 100).toFixed(1)} %)`);

  if (qtyBlock) reasons.push(`invoiced ${num(inv.qty)} vs received ${num(grQty)}`);
  const varAcc: 'RM' | 'PRICE_DIFF' = bookQty(s, m.id) >= inv.qty ? 'RM' : 'PRICE_DIFF';
  const je = new JE(`MIRO ${miroDoc} · vendor invoice ${inv.doc} (${v.name}) for PO ${po.id}${block ? ' – blocked for payment' : ''}`, miroDoc);
  let variance: number;
  let ap: OpenItem | undefined;

  if (v.type === 'domestic') {
    const net = r2(inv.qty * inv.price);
    const grirDr = r2(inv.qty * po.unitPrice);
    variance = r2(net - grirDr);
    const heads = taxHeads(net, v.state ?? hubState(po.hub), hubState(po.hub));
    const gst = sumHeads(heads);
    je.dr('GRIR', grirDr).dr(varAcc, variance);

    if (v.gstValid) {
      je.dr('GST_ITC', gst);
      addItc(s, reg, heads);
    } else {
      je.dr(varAcc, gst); // non-deductible input tax becomes part of material cost
      s.stats.itcBlocked += gst;

      if (varAcc === 'RM') revalueMap(s, m.id, gst);
    }

    je.cr('AP', net + gst);
    po.grir = r2(po.grir - grirDr);
    ap = {
      id: `AP-${++s.counters.item}`, kind: 'AP', day: s.day, partner: v.name, partnerId: v.id, ref: inv.doc, currency: 'INR',
      fcAmount: r2(net + gst), fcOpen: r2(net + gst), bookedINR: r2(net + gst), dueDay: s.day + v.netDays, payDay: s.day + v.netDays,
      msme: v.msme, status: 'open', blocked: !!block, poId: po.id, docNo: miroDoc,
      discountPct: v.cashDiscount?.pct, discountUntil: v.cashDiscount ? s.day + v.cashDiscount.days : undefined,
    };
  } else {
    const spot = fxOf(s, v.currency);
    const invFC = r2(inv.qty * inv.price);
    const grirDr = r2(inv.qty * po.unitPrice * spot);
    const usedAdvFC = Math.min(po.advanceFC, invFC);
    const usedAdvINR = po.advanceFC > 0 ? r2((po.advanceINR * usedAdvFC) / po.advanceFC) : 0;
    const refundINR = r2(po.advanceINR - usedAdvINR);
    const balanceFC = r2(invFC - usedAdvFC);
    const balanceINR = r2(balanceFC * spot);
    variance = r2(usedAdvINR + balanceINR - grirDr); // incl. rate difference on the advance (Ind AS 21: advance at historical rate)
    je.dr('GRIR', grirDr).dr(varAcc, variance).cr('VENDOR_ADV', usedAdvINR).cr('AP', balanceINR);

    if (refundINR > 0) je.dr('CASH', refundINR, 'suppliers').cr('VENDOR_ADV', refundINR);
    po.grir = r2(po.grir - grirDr);

    if (balanceFC > 0)
      ap = {
        id: `AP-${++s.counters.item}`, kind: 'AP', day: s.day, partner: v.name, partnerId: v.id, ref: inv.doc, currency: v.currency,
        fcAmount: balanceFC, fcOpen: balanceFC, bookedINR: balanceINR, dueDay: s.day + v.netDays, payDay: s.day + v.netDays,
        msme: false, status: 'open', blocked: !!block, poId: po.id, docNo: miroDoc,
      };
  }

  if (varAcc === 'RM') revalueMap(s, m.id, variance);

  if (ap) s.apItems.push(ap);
  inv.je = post(s, je);
  inv.miroDoc = miroDoc;
  inv.postedDay = s.day;
  inv.varianceAcc = varAcc;
  inv.varianceINR = variance;
  inv.apId = ap?.id;
  inv.block = ap ? block : undefined;
  inv.reason = reasons.join('; ') || undefined;
  inv.status = block && ap ? 'blocked' : 'posted';
  s.stats.invoicesPosted++;

  if (block && ap) {
    s.stats.invoicesBlocked++;
    addNews(s, `MIRO: invoice ${inv.doc} from ${v.name} blocked for payment – ${reasons.join('; ')}`, 'ops', 'warning', 'Three-way match failed (PO ↔ goods receipt ↔ invoice). Resolve in Materials › Invoice verification: request a credit memo or accept and release (MRBR).');
  }
}

// ── Resolution of blocked invoices ──────────────────────────
export function acceptInvoice(s: SimState, po: PurchaseOrder) {
  const inv = po.invoice!;
  const ap = s.apItems.find((i) => i.id === inv.apId);

  if (ap) ap.blocked = false;
  inv.status = 'posted';
  const grQty = po.grQty ?? 0;
  const excessValue = Math.max(0, inv.qty - grQty) * po.unitPrice * (po.currency === 'INR' ? 1 : fxOf(s, po.currency));
  s.stats.varianceAccepted += Math.max(0, inv.varianceINR ?? 0) + excessValue;
}

export function requestCreditMemo(s: SimState, rng: Rng, po: PurchaseOrder) {
  const inv = po.invoice!;
  inv.status = 'creditRequested';
  inv.creditDue = nextWorkingDay(s.day + rng.int(CREDIT_MEMO_DAYS[0], CREDIT_MEMO_DAYS[1]));
  const ap = s.apItems.find((i) => i.id === inv.apId);

  if (ap) ap.disputed = true;
}

const negHeads = (h: Record<TaxHead, number>) => ({ IGST: -h.IGST, CGST: -h.CGST, SGST: -h.SGST });

/** Vendor's credit memo arrives (MIRO "subsequent credit"): reverses the over-billing and lifts the block. */
export function processCreditMemo(s: SimState, po: PurchaseOrder) {
  const inv = po.invoice!;
  const v = VENDORS[po.vendorId];
  const m = MATERIALS[po.materialId];
  const ap = s.apItems.find((i) => i.id === inv.apId);

  if (ap) ap.disputed = false;

  if (!v.vetted) {
    inv.creditRejected = true;
    inv.status = 'blocked';
    addNews(s, `${v.name} rejects the credit-memo request for ${inv.doc} – unvetted supplier, no recourse`, 'ops', 'warning', 'Accept and release the invoice to pay it, or leave it blocked and risk a credit hold.');

    return;
  }

  if (!ap || ap.status !== 'open') {
    inv.status = 'posted';

    return;
  }

  const grQty = po.grQty ?? 0;
  const excess = Math.max(0, inv.qty - grQty);
  const reg = regOf(po.hub);
  const je = new JE(`MIRO credit memo from ${v.name} against ${inv.doc} (PO ${po.id})`, `CM-${inv.doc}`);
  let creditINR: number;
  let grirPart: number;

  if (v.type === 'domestic') {
    const creditNet = r2(Math.max(0, inv.qty * inv.price - grQty * po.unitPrice));
    grirPart = r2(excess * po.unitPrice);
    let varPart = r2(creditNet - grirPart);
    const heads = taxHeads(creditNet, v.state ?? hubState(po.hub), hubState(po.hub));
    const gst = sumHeads(heads);

    if (v.gstValid) {
      addItc(s, reg, negHeads(heads));
      je.cr('GST_ITC', gst);
    } else varPart = r2(varPart + gst);
    creditINR = r2(creditNet + gst);
    je.dr('AP', creditINR).cr('GRIR', grirPart).cr(inv.varianceAcc ?? 'PRICE_DIFF', varPart);

    if (inv.varianceAcc === 'RM') revalueMap(s, m.id, -varPart);
    ap.fcAmount = r2(ap.fcAmount - creditINR);
    ap.fcOpen = r2(ap.fcOpen - creditINR);
    ap.bookedINR = r2(ap.bookedINR - creditINR);
  } else {
    const creditFC = r2(Math.max(0, Math.min(ap.fcOpen, inv.qty * inv.price - grQty * po.unitPrice)));
    const rate = ap.fcOpen > 0 ? ap.bookedINR / ap.fcOpen : fxOf(s, po.currency);
    creditINR = r2(creditFC * rate);
    grirPart = r2(Math.min(creditINR, excess * po.unitPrice * rate));
    const varPart = r2(creditINR - grirPart);
    je.dr('AP', creditINR).cr('GRIR', grirPart).cr(inv.varianceAcc ?? 'PRICE_DIFF', varPart);

    if (inv.varianceAcc === 'RM') revalueMap(s, m.id, -varPart);
    ap.fcAmount = r2(ap.fcAmount - creditFC);
    ap.fcOpen = r2(ap.fcOpen - creditFC);
    ap.bookedINR = r2(ap.bookedINR - creditINR);
  }

  post(s, je);
  po.grir = r2(po.grir + grirPart);
  ap.blocked = false;

  if (ap.fcOpen <= 0.005) {
    ap.status = 'cleared';
    ap.clearedDay = s.day;
    ap.fcOpen = 0;
    ap.bookedINR = 0;
  }

  inv.status = 'credited';
  inv.creditINR = creditINR;
  s.stats.creditMemos += creditINR;
  addNews(s, `Credit memo of ${inrShort(creditINR)} received from ${v.name} for ${inv.doc} – payment block lifted`, 'ops', 'positive');
}


// ─────────────────────────────────────────────────────────────
// Treasury helpers: foreign-currency receipts & payments (bank card
// rate margin vs EEFC account), and the bank's drawing power.
// ─────────────────────────────────────────────────────────────
import { DP_DEBTOR_MARGIN, DP_DEBTOR_MAX_AGE, DP_STOCK_MARGIN, FX_MARGIN } from '../data/masterData';
import { JE, r2 } from './ledger';
import type { CashCategory, FxCurrency, SimState } from './types';

/**
 * Book a foreign-currency receipt. The retained share goes to the EEFC
 * account at spot; the rest is sold to the bank at spot − margin.
 * Returns the ₹ value at spot (compare with the booked receivable for FX gain/loss).
 */
export function receiveFC(s: SimState, je: JE, cur: FxCurrency, fc: number, cat: CashCategory): number {
  const spot = s.fx[cur];
  const keep = r2(fc * s.settings.eefcRetention[cur]);
  const conv = r2(fc - keep);

  if (keep > 0) {
    const v = r2(keep * spot);
    je.dr('EEFC', v);
    s.eefc[cur].fc = r2(s.eefc[cur].fc + keep);
    s.eefc[cur].bookedINR = r2(s.eefc[cur].bookedINR + v);
    s.stats.eefcRetainedINR += v;
  }

  if (conv > 0) {
    const gross = r2(conv * spot);
    const margin = r2(gross * FX_MARGIN);
    je.dr('CASH', gross - margin, cat).dr('BANK_CHG', margin);
    s.stats.fxMargin += margin;
  }

  return r2(fc * spot);
}

/**
 * Pay a foreign-currency amount: first from the EEFC balance (no
 * conversion), the rest bought from the bank at spot + margin.
 * Returns the ₹ cost excluding the margin (EEFC carrying value + spot value).
 */
export function payFC(s: SimState, je: JE, cur: FxCurrency, fc: number, cat: CashCategory): number {
  const spot = s.fx[cur];
  const bal = s.eefc[cur];
  const fromE = Math.min(bal.fc, fc);
  let cost = 0;

  if (fromE > 0) {
    const carry = fromE >= bal.fc ? bal.bookedINR : r2((bal.bookedINR * fromE) / bal.fc);
    je.cr('EEFC', carry);
    bal.fc = r2(bal.fc - fromE);
    bal.bookedINR = r2(bal.bookedINR - carry);

    if (bal.fc <= 0) {
      bal.fc = 0;
      bal.bookedINR = 0;
    }

    cost += carry;
  }

  const rest = r2(fc - fromE);

  if (rest > 0) {
    const gross = r2(rest * spot);
    const margin = r2(gross * FX_MARGIN);
    je.cr('CASH', gross + margin, cat).dr('BANK_CHG', margin);
    s.stats.fxMargin += margin;
    cost += gross;
  }

  return r2(cost);
}

/**
 * Drawing power from the monthly stock & book-debt statement:
 * 75 % of paid stock (inventory − trade creditors − GR/IR) + 60 % of receivables up to 90 days old.
 */
export function computeDrawingPower(s: SimState): number {
  const b = s.balances;
  const inventory = b.RM + b.WIP + b.FG;
  // AP and GR/IR (goods received, not invoiced) are credit (negative) balances: unpaid stock is excluded
  const paidStock = Math.max(0, inventory + b.AP + b.GRIR);
  const debtors = s.arItems.filter((i) => i.status === 'open' && s.day - i.day <= DP_DEBTOR_MAX_AGE).reduce((a, i) => a + i.bookedINR, 0);

  return Math.round((1 - DP_STOCK_MARGIN) * paidStock + (1 - DP_DEBTOR_MARGIN) * debtors);
}

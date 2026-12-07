// Indian-style number formatting (lakh / crore) and small helpers.
import type { Currency } from '../engine/types';

const nf0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const num = (n: number, digits = 0) =>
  digits === 0 ? nf0.format(Math.round(n) || 0) : new Intl.NumberFormat('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);

const neg = (n: number, body: string) => (n < 0 ? `−${body}` : body);

/** ₹1,23,45,678 */
export const inr = (n: number) => neg(n, `₹${nf0.format(Math.abs(Math.round(n)))}`);

/** ₹1.23 Cr · ₹12.4 L · ₹8.2 K */
export function inrShort(n: number): string {
  const a = Math.abs(n);

  if (a >= 1e7) return neg(n, `₹${(a / 1e7).toFixed(2)} Cr`);

  if (a >= 1e5) return neg(n, `₹${(a / 1e5).toFixed(1)} L`);

  if (a >= 1e3) return neg(n, `₹${(a / 1e3).toFixed(1)} K`);

  return neg(n, `₹${Math.round(a)}`);
}

export const pct = (x: number | null | undefined, digits = 1) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : `${(x * 100).toFixed(digits)} %`);

export const SYMBOL: Record<Currency, string> = { INR: '₹', USD: '$', EUR: '€' };

export const money = (n: number, c: Currency) => (c === 'INR' ? inr(n) : neg(n, `${SYMBOL[c]}${nf2.format(Math.abs(n))}`));

export const signedShort = (n: number) => (n > 0 ? `+${inrShort(n)}` : inrShort(n));

export const plural = (n: number, word: string, pluralWord = `${word}s`) => `${num(n)} ${n === 1 ? word : pluralWord}`;

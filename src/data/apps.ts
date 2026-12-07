// The game's screens as launchpad apps: My Home tiles and the shell bar search both read this list.
// Transaction codes are the SAP ones each screen is modelled on, so students can search by them.
import type { ModuleId } from '../engine/types';

export interface AppDef {
  id: string;
  title: string;
  subtitle: string;
  /** SAP transaction code(s) the screen is modelled on; empty when there is no single one */
  tcode: string;
  module: ModuleId;
  tab?: string;
  target?: string;
  icon: string;
  /** extra search words */
  keywords?: string;
}

export const APPS: AppDef[] = [
  { id: 'fi-pl', title: 'Profit and Loss', subtitle: 'Quarter to date, by line', tcode: 'F.01', module: 'fico', tab: 'pl', target: 'fi-pl', icon: 'chart', keywords: 'income statement ebit margin' },
  { id: 'fi-bs', title: 'Balance Sheet', subtitle: 'Assets, liabilities, balance check', tcode: 'F.01', module: 'fico', tab: 'bs', icon: 'scale', keywords: 'working capital equity' },
  { id: 'fi-cash', title: 'Cash Flow and Bank Limit', subtitle: 'Cash credit, payment run', tcode: 'F110', module: 'fico', tab: 'cash', target: 'fi-credit', icon: 'coins', keywords: 'overdraft drawing power payment run discounts' },
  { id: 'fi-aging', title: 'Receivables and Payables', subtitle: 'Aging, overdue items, holds', tcode: 'FBL5N · FBL1N', module: 'fico', tab: 'aging', icon: 'receipt', keywords: 'ar ap customers suppliers msme' },
  { id: 'fi-gst', title: 'GST and Export Incentives', subtitle: 'GSTR-3B, refunds, RoDTEP', tcode: '', module: 'fico', tab: 'gst', target: 'fi-gst', icon: 'receipt', keywords: 'gstr-3b gstr3b tax itc drawback rodtep lut' },
  { id: 'fi-gl', title: 'Journal Entries', subtitle: 'Postings and trial balance', tcode: 'FB03 · F.08', module: 'fico', tab: 'gl', icon: 'book', keywords: 'general ledger debit credit' },
  { id: 'mm-stock', title: 'Stock and Reorder Points', subtitle: 'Days of cover, automatic reorders', tcode: 'MMBE', module: 'mm', tab: 'stock', target: 'mm-stock', icon: 'box', keywords: 'inventory rop safety stock' },
  { id: 'mm-vendors', title: 'Compare Suppliers', subtitle: 'Landed cost per part', tcode: 'ME49', module: 'mm', tab: 'vendors', target: 'mm-vendors', icon: 'scale', keywords: 'vendor comparison import duty freight' },
  { id: 'mm-po', title: 'Create Purchase Order', subtitle: 'Order parts from a supplier', tcode: 'ME21N', module: 'mm', tab: 'po', target: 'mm-create-po', icon: 'cart', keywords: 'po buy' },
  { id: 'mm-orders', title: 'Manage Purchase Orders', subtitle: 'Open orders, expediting', tcode: 'ME2M', module: 'mm', tab: 'orders', target: 'mm-orders', icon: 'truck', keywords: 'po expedite late' },
  { id: 'mm-miro', title: 'Supplier Invoices', subtitle: 'Three-way match, blocked invoices', tcode: 'MIRO · MRBR', module: 'mm', tab: 'miro', target: 'mm-miro', icon: 'receipt', keywords: 'invoice verification credit memo' },
  { id: 'pp-mrp', title: 'Material Requirements Planning', subtitle: 'Demand forecast and cover', tcode: 'MD04', module: 'pp', tab: 'mrp', target: 'pp-mrp', icon: 'chart', keywords: 'mrp forecast' },
  { id: 'pp-prod', title: 'Production Orders and Capacity', subtitle: 'Release orders, overtime', tcode: 'CO01 · COOIS', module: 'pp', tab: 'prod', target: 'pp-capacity', icon: 'factory', keywords: 'manufacturing plant overtime labour' },
  { id: 'pp-wh', title: 'Warehouses and Transfers', subtitle: 'Kochi ⇄ Pune stock transfers', tcode: 'ME21N · UB', module: 'pp', tab: 'wh', target: 'pp-wh', icon: 'box', keywords: 'sto stock transport' },
  { id: 'pp-track', title: 'Track Shipments', subtitle: 'Goods on the way', tcode: 'MB5T', module: 'pp', tab: 'track', icon: 'truck', keywords: 'inbound in transit' },
  { id: 'sd-pricing', title: 'Prices and Demand', subtitle: 'Price index per market', tcode: 'VK11', module: 'sd', tab: 'pricing', target: 'sd-pricing', icon: 'chart', keywords: 'elasticity price' },
  { id: 'sd-terms', title: 'Payment Terms and Delivery Rules', subtitle: 'Credit terms, priority, partial delivery', tcode: 'VD02', module: 'sd', tab: 'terms', target: 'sd-terms', icon: 'clock', keywords: 'net 30 letter of credit lc priority' },
  { id: 'sd-credit', title: 'Credit Management', subtitle: 'Limits and blocked orders', tcode: 'FD32 · VKM3', module: 'sd', tab: 'credit', target: 'sd-credit', icon: 'scale', keywords: 'credit block release limit' },
  { id: 'sd-orders', title: 'Manage Sales Orders', subtitle: 'Open, late and closed orders', tcode: 'VA05', module: 'sd', tab: 'orders', target: 'sd-orders', icon: 'globe', keywords: 'so customers delivery otif' },
  { id: 'sd-requests', title: 'Customer Requests', subtitle: 'Urgent orders at a premium', tcode: 'VA21', module: 'sd', tab: 'requests', target: 'sd-requests', icon: 'mail', keywords: 'quotation offer premium' },
  { id: 'fx-desk', title: 'FX Exposure and Forwards', subtitle: 'Hedge euro and dollar flows', tcode: 'FTR_CREATE', module: 'fx', target: 'fi-forward', icon: 'chart', keywords: 'treasury hedge forward eefc currency euro dollar' },
  { id: 'log', title: 'Decision Log and Report', subtitle: 'Every decision, report download', tcode: '', module: 'log', target: 'log-report', icon: 'book', keywords: 'report csv json submit' },
];

/** Apps whose title, transaction code or keywords match the search text, best matches first */
export function searchApps(text: string): AppDef[] {
  const q = text.trim().toLowerCase();

  if (!q) return [];
  const squash = (s: string) => s.toLowerCase().replace(/[\s._-]/g, '');

  const score = (a: AppDef) =>
    squash(a.tcode).split('·').some((c) => c.startsWith(squash(q))) ? 3 : a.title.toLowerCase().startsWith(q) ? 2 : `${a.title} ${a.subtitle} ${a.keywords ?? ''}`.toLowerCase().includes(q) ? 1 : 0;

  return APPS.flatMap((a) => {
    const s = score(a);

    return s > 0 ? [{ a, s }] : [];
  })
    .sort((x, y) => y.s - x.s)
    .map((x) => x.a);
}

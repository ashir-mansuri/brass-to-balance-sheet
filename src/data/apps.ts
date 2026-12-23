// The game's screens as launchpad apps: My Home tiles and the shell bar search both read this list.
// Transaction codes are the SAP ones each screen is modelled on, so students can search by them.
import type { ModuleId } from '../engine/types';

/** Player guides in public/, so the build copies them next to index.html */
export const QUICK_START_PDF = 'Brass-to-Balance-Sheet-Quick-Start.pdf';
export const SOP_PDF = 'Brass-to-Balance-Sheet-SOPs.pdf';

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
  /** extra search words, including codes shown elsewhere in the game and the ECC codes that S/4HANA replaced */
  keywords?: string;
}

export const APPS: AppDef[] = [
  { id: 'fi-pl', title: 'Profit and loss', subtitle: 'Quarter to date, by line', tcode: 'F.01', module: 'fico', tab: 'pl', target: 'fi-pl', icon: 'chart', keywords: 'income statement ebit margin' },
  { id: 'fi-bs', title: 'Balance sheet', subtitle: 'Assets, liabilities, balance check', tcode: 'F.01', module: 'fico', tab: 'bs', icon: 'scale', keywords: 'working capital equity' },
  { id: 'fi-cash', title: 'Cash flow and bank limit', subtitle: 'Cash credit, payment run', tcode: 'F110', module: 'fico', tab: 'cash', target: 'fi-credit', icon: 'coins', keywords: 'overdraft drawing power payment run discounts' },
  { id: 'fi-aging', title: 'Receivables and payables', subtitle: 'Aging, overdue items, holds', tcode: 'FBL5N · FBL1N', module: 'fico', tab: 'aging', icon: 'receipt', keywords: 'ar ap customers suppliers msme f-28' },
  { id: 'fi-gst', title: 'GST and export incentives', subtitle: 'GSTR-3B, refunds, RoDTEP', tcode: '', module: 'fico', tab: 'gst', target: 'fi-gst', icon: 'receipt', keywords: 'gstr-3b gstr3b tax itc drawback rodtep lut' },
  { id: 'fi-gl', title: 'Journal entries', subtitle: 'Postings and trial balance', tcode: 'FB03 · F.08', module: 'fico', tab: 'gl', icon: 'book', keywords: 'general ledger debit credit' },
  { id: 'fi-close', title: 'Quarter-end closing', subtitle: 'Opens on the last day of each quarter', tcode: 'MR11 · OB52', module: 'fico', tab: 'gl', target: 'close', icon: 'clock', keywords: 'close books period f.19 fagl_fcv f-02 gr/ir revaluation tax' },
  { id: 'mm-stock', title: 'Stock and reorder points', subtitle: 'Days of cover, automatic reorders', tcode: 'MMBE', module: 'mm', tab: 'stock', target: 'mm-stock', icon: 'box', keywords: 'inventory rop safety stock' },
  { id: 'mm-vendors', title: 'Compare suppliers', subtitle: 'Landed cost per part', tcode: 'ME49', module: 'mm', tab: 'vendors', target: 'mm-vendors', icon: 'scale', keywords: 'vendor comparison import duty freight' },
  { id: 'mm-po', title: 'Create purchase order', subtitle: 'Order parts from a supplier', tcode: 'ME21N', module: 'mm', tab: 'po', target: 'mm-create-po', icon: 'cart', keywords: 'po buy' },
  { id: 'mm-orders', title: 'Manage purchase orders', subtitle: 'Open orders, goods receipts, expediting', tcode: 'ME2M', module: 'mm', tab: 'orders', target: 'mm-orders', icon: 'truck', keywords: 'po expedite late migo 101 f-48' },
  { id: 'mm-miro', title: 'Supplier invoices', subtitle: 'Three-way match, blocked invoices', tcode: 'MIRO · MRBR', module: 'mm', tab: 'miro', target: 'mm-miro', icon: 'receipt', keywords: 'invoice verification credit memo mb5s' },
  { id: 'pp-mrp', title: 'Material requirements planning', subtitle: 'Demand forecast and cover', tcode: 'MD04', module: 'pp', tab: 'mrp', target: 'pp-mrp', icon: 'chart', keywords: 'mrp forecast' },
  { id: 'pp-prod', title: 'Production orders and capacity', subtitle: 'Release orders, overtime', tcode: 'CO01 · COOIS', module: 'pp', tab: 'prod', target: 'pp-capacity', icon: 'factory', keywords: 'manufacturing plant overtime labour' },
  { id: 'pp-wh', title: 'Warehouses and transfers', subtitle: 'Kochi ⇄ Pune stock transfers', tcode: 'ME21N · UB', module: 'pp', tab: 'wh', target: 'pp-wh', icon: 'box', keywords: 'sto stock transport in transit mb5t' },
  { id: 'pp-track', title: 'Track shipments', subtitle: 'Goods on the way', tcode: 'VL06I · VL06O', module: 'pp', tab: 'track', icon: 'truck', keywords: 'inbound outbound in transit' },
  { id: 'sd-pricing', title: 'Prices and demand', subtitle: 'Price index per market', tcode: 'VK11', module: 'sd', tab: 'pricing', target: 'sd-pricing', icon: 'chart', keywords: 'elasticity price' },
  { id: 'sd-terms', title: 'Payment terms and delivery rules', subtitle: 'Credit terms, priority, partial delivery', tcode: 'BP', module: 'sd', tab: 'terms', target: 'sd-terms', icon: 'clock', keywords: 'net 30 letter of credit lc priority vd02' },
  { id: 'sd-credit', title: 'Credit management', subtitle: 'Limits and blocked orders', tcode: 'UKM_BP · UKM_CASE', module: 'sd', tab: 'credit', target: 'sd-credit', icon: 'scale', keywords: 'credit block release limit fd32 vkm3' },
  { id: 'sd-orders', title: 'Manage sales orders', subtitle: 'Orders, deliveries and billing', tcode: 'VA05', module: 'sd', tab: 'orders', target: 'sd-orders', icon: 'globe', keywords: 'so customers late open closed otif va01 vl01n vl02n vf01' },
  { id: 'sd-requests', title: 'Customer requests', subtitle: 'Urgent orders at a premium', tcode: 'VA21', module: 'sd', tab: 'requests', target: 'sd-requests', icon: 'mail', keywords: 'quotation offer premium' },
  { id: 'fx-desk', title: 'FX exposure and forwards', subtitle: 'Hedge euro and dollar flows', tcode: 'FTR_CREATE', module: 'fx', target: 'fi-forward', icon: 'chart', keywords: 'treasury hedge forward eefc currency euro dollar' },
  { id: 'log', title: 'Decision log and report', subtitle: 'Every decision, report download', tcode: '', module: 'log', target: 'log-report', icon: 'book', keywords: 'report csv json submit' },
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

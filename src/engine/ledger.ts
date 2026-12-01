// ─────────────────────────────────────────────────────────────
// Double-entry general ledger. Every business event in the game is
// posted as a balanced journal entry (Σ debits = Σ credits). Balances
// are stored debit-positive: assets/expenses > 0, liabilities/
// equity/income < 0.
// ─────────────────────────────────────────────────────────────
import type { AccountId, CashCategory, JournalLine, SimState } from './types';

export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense';

export const ACCOUNTS: Record<AccountId, { name: string; type: AccountType; gl: string }> = {
  CASH: { name: 'Bank – current a/c / cash credit', type: 'asset', gl: '110000' },
  EEFC: { name: 'Bank – EEFC foreign-currency accounts', type: 'asset', gl: '111000' },
  EXP_INC_RCV: { name: 'Export incentives receivable & RoDTEP e-scrips', type: 'asset', gl: '158000' },
  AR: { name: 'Trade receivables', type: 'asset', gl: '140000' },
  RM: { name: 'Raw material inventory', type: 'asset', gl: '300000' },
  WIP: { name: 'Work in process', type: 'asset', gl: '310000' },
  FG: { name: 'Finished goods inventory', type: 'asset', gl: '320000' },
  GST_ITC: { name: 'GST input tax credit (electronic credit ledger)', type: 'asset', gl: '154000' },
  GST_REFUND: { name: 'GST refund receivable (exports)', type: 'asset', gl: '154500' },
  VENDOR_ADV: { name: 'Advances to vendors', type: 'asset', gl: '159000' },
  DERIV: { name: 'FX forward contracts at fair value', type: 'asset', gl: '169000' },
  FIXED_ASSETS: { name: 'Plant & machinery (net)', type: 'asset', gl: '010000' },
  AP: { name: 'Trade payables', type: 'liability', gl: '160000' },
  GRIR: { name: 'GR/IR clearing (goods received / invoice received)', type: 'liability', gl: '191100' },
  GST_OUT: { name: 'GST output tax payable', type: 'liability', gl: '175000' },
  TAX_PAY: { name: 'Income tax payable', type: 'liability', gl: '178000' },
  SHARE_CAP: { name: 'Equity share capital', type: 'equity', gl: '090000' },
  RET_EARN: { name: 'Retained earnings (opening)', type: 'equity', gl: '090100' },
  REV_DOM: { name: 'Revenue – domestic sales', type: 'income', gl: '800000' },
  REV_EXP: { name: 'Revenue – export sales', type: 'income', gl: '800100' },
  EXP_INCENTIVE: { name: 'Export incentives (RoDTEP & duty drawback)', type: 'income', gl: '810000' },
  SALES_LD: { name: 'Late-delivery penalties (LD)', type: 'expense', gl: '889000' },
  SALES_CLAIMS: { name: 'Customer claims & cash discounts allowed (credit notes)', type: 'expense', gl: '889100' },
  COGS: { name: 'Cost of goods sold', type: 'expense', gl: '893000' },
  PRICE_DIFF: { name: 'Purchase price differences & GR/IR write-offs', type: 'expense', gl: '231000' },
  IDLE: { name: 'Unabsorbed (idle) labour', type: 'expense', gl: '420100' },
  FREIGHT_OUT: { name: 'Outbound logistics & export charges', type: 'expense', gl: '470100' },
  HOLDING: { name: 'Warehousing & holding cost', type: 'expense', gl: '470200' },
  OVERFLOW: { name: '3PL overflow storage', type: 'expense', gl: '470300' },
  QUALITY: { name: 'Quality losses (rejected parts)', type: 'expense', gl: '480000' },
  EXPEDITE: { name: 'Expediting / air-freight', type: 'expense', gl: '470400' },
  STO: { name: 'Inter-hub transfer freight', type: 'expense', gl: '470500' },
  BAD_DEBT: { name: 'Bad debts written off', type: 'expense', gl: '476000' },
  OVERHEAD: { name: 'Fixed overheads (admin, rent, utilities)', type: 'expense', gl: '470000' },
  DEPR: { name: 'Depreciation', type: 'expense', gl: '481000' },
  FX_REAL: { name: 'FX gain / (loss) – realised', type: 'income', gl: '230000' },
  FX_UNREAL: { name: 'FX gain / (loss) – unrealised (revaluation)', type: 'income', gl: '230100' },
  FX_HEDGE: { name: 'FX forward gain / (loss)', type: 'income', gl: '230200' },
  BANK_CHG: { name: 'Bank, LC & FX conversion charges', type: 'expense', gl: '479000' },
  INT_EXP: { name: 'Interest – cash credit & delayed MSME dues', type: 'expense', gl: '751000' },
  INT_INC: { name: 'Interest income (sweep FD)', type: 'income', gl: '750000' },
  DISC_REC: { name: 'Cash discounts received', type: 'income', gl: '276000' },
  TAX_EXP: { name: 'Income tax expense (provision)', type: 'expense', gl: '890000' },
  ROUNDING: { name: 'Rounding differences', type: 'expense', gl: '899000' },
};

export const ACCOUNT_IDS = Object.keys(ACCOUNTS) as AccountId[];
export const PL_ACCOUNTS = ACCOUNT_IDS.filter((a) => ['income', 'expense'].includes(ACCOUNTS[a].type));

export const JOURNAL_CAP = 1400;
export const ledgerConfig = { strict: false };

export const r2 = (n: number) => Math.round(n * 100) / 100;

export function emptyBalances(): Record<AccountId, number> {
  return Object.fromEntries(ACCOUNT_IDS.map((a) => [a, 0])) as Record<AccountId, number>;
}

/** Fluent journal-entry builder */
export class JE {
  lines: JournalLine[] = [];
  constructor(
    public memo: string,
    public ref?: string,
  ) {}
  dr(acc: AccountId, amt: number, cat?: CashCategory): this {
    const a = r2(amt);
    if (Number.isFinite(a) && Math.abs(a) >= 0.01) this.lines.push({ acc, amt: a, cat });
    return this;
  }
  cr(acc: AccountId, amt: number, cat?: CashCategory): this {
    return this.dr(acc, -amt, cat);
  }
}

/** Posts the entry and returns its FI document number (0 if nothing posted). */
export function post(s: SimState, je: JE): number {
  if (!je.lines.length) return 0;
  const sum = r2(je.lines.reduce((a, l) => a + l.amt, 0));
  if (sum !== 0) {
    if (Math.abs(sum) > 5) {
      const msg = `Unbalanced journal entry "${je.memo}" (diff ${sum})`;
      if (ledgerConfig.strict) throw new Error(msg);
      console.warn(msg);
    }
    je.lines.push({ acc: 'ROUNDING', amt: -sum });
  }
  for (const l of je.lines) {
    s.balances[l.acc] = r2(s.balances[l.acc] + l.amt);
    if (l.acc === 'CASH') {
      const cat = l.cat ?? 'finance';
      s.cashFlow[cat] = r2(s.cashFlow[cat] + l.amt);
    }
  }
  const id = s.nextJe++;
  s.journal.push({ id, day: s.day, memo: je.memo, ref: je.ref, lines: je.lines });
  if (s.journal.length > JOURNAL_CAP) s.journal.splice(0, s.journal.length - JOURNAL_CAP);
  return id;
}

/** Σ of all balances must be 0 in a double-entry system */
export function trialBalanceDiff(b: Record<AccountId, number>): number {
  return r2(ACCOUNT_IDS.reduce((a, k) => a + b[k], 0));
}

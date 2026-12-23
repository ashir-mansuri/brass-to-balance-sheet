// Short notes shown at the top of each module while guided mode is on.
// The step-by-step guide itself is in guide.ts; situation hints in engine/coach.ts.
import type { ModuleId } from '../engine/types';

export const MODULE_HINTS: Record<ModuleId, string[]> = {
  overview: [
    'Each card shows one number. Click a card to open its details on the right; the top navigation and the app tiles take you to the full screens. The To-Dos list what needs attention today – start there every few days.',
    'Cash below zero means you are drawing cash credit: the usable limit is the lower of ₹1.5 Cr and drawing power (75 % of paid stock + 60 % of receivables under 90 days). Going beyond it freezes vendor payments.',
  ],
  fico: [
    'The balance sheet always balances because every transaction is a double entry – open Journal & Trial Balance to see the postings behind each number.',
    'Each state GSTIN files GSTR-3B on the 20th, and the bank lends only up to drawing power – not the full sanctioned limit. Currency hedging has its own page: Treasury & FX.',
    'The F110 payment run pays vendors every bank day, but never an invoice with a payment block. Choosing “take cash discounts” pays Deccan and Kovai early for 1.5–2 % off. Click any PO or sales-order number to see its document flow and the journal entry behind each step.',
  ],
  mm: [
    'Effective cost per good unit = landed cost adjusted for expected rejects. Shree Ganesh (Rajkot) looks cheap, but its suspended GSTIN blocks your 18 % input credit.',
    'Import lots carry a fixed ₹38,000 clearing charge, so tiny import POs are expensive – but big lots tie up cash and storage (Kochi 9,000 / Pune 8,000 units).',
    'Goods receipt (MIGO) puts stock in at the PO price against the GR/IR clearing account; the vendor invoice (MIRO) clears it. If the invoice price is more than 1 % off or bills more than you received, it is blocked for payment – request a credit memo or accept it in Invoice verification.',
  ],
  pp: [
    'Plants work Monday–Saturday; regular labour is paid whether or not the plant works (holidays too), and unused hours become “idle labour”. Overtime is paid at twice the normal rate and capped at 144 h per worker per quarter.',
    'Components must be at the same plant as the production order. Kochi ⇄ Pune transfers take 3 days and, because each plant has its own GSTIN, carry IGST (credited in the receiving state).',
  ],
  sd: [
    'Price elasticity: India 1.8, Gulf 1.4, EU 1.1. A 5 % price rise in India cuts volume ~9 %; in the EU only ~5 %.',
    'Orders ship automatically when stock is available (priority rule decides who gets scarce stock). Customer requests from events need a reply within 3 days.',
    'Each customer has a credit limit. An order that would push open receivables + open orders above it is credit-blocked and not delivered until the customer pays, you release it (UKM_CASE) or you raise the limit (UKM_BP).',
  ],
  fx: [
    'Exposure = what you will receive in EUR or USD (receivables, open export orders, EEFC balance) minus what you will pay (import invoices, open purchase orders) minus forwards already booked. Its rupee value changes every trading day.',
    'A forward contract fixes the rate for part of the exposure; under FEMA you may hedge only real business. EEFC accounts keep export receipts in currency to pay imports without converting twice.',
  ],
  log: ['Fill in your name and roll number, then download the CSV or JSON report to submit. The fingerprint helps your faculty check the file was not edited.'],
};

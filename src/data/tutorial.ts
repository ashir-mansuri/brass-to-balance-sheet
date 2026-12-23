// Short notes shown at the top of each module while guided mode is on.
// The step-by-step guide itself is in guide.ts; situation hints in engine/coach.ts.
import type { ModuleId } from '../engine/types';

export const MODULE_HINTS: Record<ModuleId, string[]> = {
  overview: [
    'Click a card to see its details on the right. The menu at the top and the app tiles open the full screens. Check the to-dos first, because they list what needs attention today.',
    'When cash is below zero you are using the cash credit. The usable limit is ₹1.5 Cr or the drawing power (75 % of paid stock + 60 % of receivables under 90 days), whichever is lower. Above it, supplier payments stop.',
  ],
  fico: [
    'Every transaction is a double entry, so the balance sheet always balances. You can see the postings in Journal & trial balance.',
    'GSTR-3B is filed on the 20th for each state. The bank lends only up to the drawing power, which can be less than the sanctioned limit. Currency hedging is under Treasury & FX.',
    'The payment run (F110) pays suppliers every bank day and skips blocked invoices. With “Take cash discounts” it pays Deccan and Kovai early for 1.5–2 % off. Click any order number to see its document flow and journal entries.',
  ],
  mm: [
    'The effective cost per good unit is the landed cost with expected rejects added. Shree Ganesh (Rajkot) has a low price, but its GSTIN is suspended and you lose the 18 % GST credit.',
    'Every import order has a fixed clearing charge of ₹38,000, so small imports are expensive. Large ones need cash and storage space (Kochi 9,000 units, Pune 8,000).',
    'The goods receipt (MIGO) books the stock at the PO price against GR/IR, and the supplier’s invoice (MIRO) clears it. An invoice is blocked if the price is more than 1 % off or it bills more than you received. You decide those in Invoice verification.',
  ],
  pp: [
    'The plants work Monday to Saturday. Workers are paid even on holidays and when there is no work, and those hours are booked as idle labour. Overtime costs double and is limited to 144 hours per worker per quarter.',
    'A production order needs its parts at the same plant. A transfer between Kochi and Pune takes 3 days. It carries IGST, because each plant has its own GSTIN, and the receiving state gets the credit.',
  ],
  sd: [
    'Price elasticity is 1.8 in India, 1.4 in the Gulf and 1.1 in the EU. If you raise a price by 5 %, orders fall by about 8 % in India and about 5 % in the EU.',
    'Orders ship by themselves when there is stock. If there isn’t enough, the priority rule decides who gets it. Urgent customer requests need a reply within 3 days.',
    'Each customer has a credit limit for unpaid invoices and open orders together. An order that goes over it is blocked until the customer pays, you release it (UKM_CASE) or you raise the limit (UKM_BP).',
  ],
  fx: [
    'Exposure is what you will receive in EUR or USD, minus what you will pay for imports, minus the forwards you have booked. Its rupee value changes every trading day.',
    'A forward contract fixes the rate for the amount you choose. Under FEMA you may hedge only real business. In an EEFC account you can keep euros or dollars and pay for imports without converting twice.',
  ],
  log: ['Fill in your name and roll number, then download the CSV or JSON report and hand it in. The fingerprint helps your lecturer check that the file was not edited.'],
};

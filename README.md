# Brass to Balance Sheet

*An ERP simulation – Malabar Precision & Exports*

A browser-based ERP simulation game with an interface in the style of SAP Fiori (a shell bar with app search, notifications, help and user menu; space navigation across the top; a My Home launchpad with to-dos, insight cards and app tiles; side panels with the full breakdown; a floating footer toolbar for the clock; light and dark appearance and a presenter mode for projectors) and SAP-style ERP processes. Students run one fiscal year – **FY 2027-28, 1 April 2027 to 31 March 2028, day by day on the real calendar** – of **Malabar Precision & Exports Ltd.**, a fictional precision-engineering and electronics-assembly company with plants in **Kochi** and **Pune**, selling in India, Germany and the UAE.

Every decision – a purchase order, a production batch, a price change, an FX forward – is posted to a **double-entry general ledger**, so the P&L, balance sheet and cash flow always reconcile. Purchases and sales run through the SAP **document flow** (PO → goods receipt → invoice verification → payment; sales order → delivery → goods issue → billing → payment), students **close the books** themselves at each quarter end, and a **quarter debrief** explains *why* profit, cash and OTIF moved.

![Cockpit screenshot](docs/cockpit.png)

<details><summary>Dark appearance</summary>

![Cockpit in dark appearance](docs/cockpit-dark.png)

</details>

Built with React + TypeScript + Tailwind CSS. No server and no database: it runs entirely in the browser and autosaves to the browser's local storage.

---

## 1. Put it on GitHub Pages (no coding needed)

1. On GitHub, create a new **public** repository named `brass-to-balance-sheet`.
2. Click **Add file → Upload files** and drag in everything from this folder **except** the `.github` folder (your computer may hide it). Commit.
3. Add the deploy workflow: **Add file → Create new file**, type the name `.github/workflows/deploy.yml` (the slashes create the folders), paste the contents of `.github/workflows/deploy.yml` from this folder, and commit.
4. Go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
5. Open the **Actions** tab and wait for the green tick (about 1–2 minutes). Your game is live at `https://<your-username>.github.io/brass-to-balance-sheet/`.

Every later change you commit to `main` rebuilds and republishes the site automatically.

### Run it on your own computer (optional)
Install [Node.js 22](https://nodejs.org), then in this folder run:

```bash
npm install
npm run dev      # local preview at http://localhost:5173
npm run build    # production build in /dist
```

---

## 2. How to play

**Player guides (PDF).** Two guides can be downloaded inside the game, from the start screen and from **Help (?)**:

* [Player's quick-start guide](public/Brass-to-Balance-Sheet-Quick-Start.pdf) – the goal and scoring, the first session, the daily routine, five common mistakes and a glossary (6 pages).
* [Standard Operating Procedures](public/Brass-to-Balance-Sheet-SOPs.pdf) – 11 step-by-step procedures for the whole year, a glossary, a checklist and the list of transaction codes (21 pages).

**End of the year.** On 31 March the last close opens the final results: the **year score and grade** (the average of the four quarters) lead, with revenue, operating profit, profit after tax and cash from start to end, then Q4 in detail and a full-year table with a total row. Afterwards every page shows a *year closed* banner with buttons for the final results and the report, and the dashboard cards that would restart at zero (board score, on-time delivery, operating margin, cash change) show the whole year instead.

**Home page.** The game always opens on a home page – on every visit and every reload – with everything students need before they start: their role, the company at a glance, how the board scores each quarter, the four quarters with their dates, what they will practise and how progress is saved. The start card takes the student's **name and roll number** (printed on the session report), the **market** (simulated, or the real FY 2025-26 market), a **scenario number** and **guided mode**. A class link such as `…/?seed=1234` or `…/?seed=1234&market=real` pre-fills these, so every student plays the same year. When a year is saved, the home page shows it with a **Continue** button that returns to the same screen; after the year is closed it shows the final score and grade with **View your results and report**. It can also be reopened any time from the user menu (the initials at the top right) → **Start screen**. Starting a new year over a saved one asks first (with a report download) before replacing it.

![Home page](docs/home.png)


| Screen | What students see |
|---|---|
| **My Home** | A launchpad in four sections. **To-Dos**: one card per situation that needs attention, with where to act. **Insights**: cash balance (with a chart from day 0 showing ₹0, the cash-credit band and the dotted bank limit, hover for any day), board score with a bar per part (profit · on time · cash), factory load, working capital, inventory, on-time delivery, net GST, operating margin, open orders, parts running low, EUR/INR and demand vs shipments. **Apps**: launch tiles for the screens used most (all 22 on request), with live numbers such as orders running late. **News and market**: disruptions, market prices and news. **Tap any insight card** and a panel slides in from the right with the full breakdown (drawing-power calculation, cash-flow lines, GST per state registration, P&L, stock by plant, exposure table) and a button to the right screen |

Every workspace opens with four **headline cards** – one number each, tap to jump to the tab that explains it – followed by its tabs:

| Workspace | Headline cards | What students decide |
|---|---|---|
| **Finance** | net revenue, operating profit, what customers owe, what we owe suppliers | P&L, balance sheet (with balance check), direct-method cash flow, **F110 payment run** (pay on due date or take cash discounts), AR/AP aging, GST (GSTR-3B, export refunds), journal & trial balance |
| **Materials** | raw-material stock, shortest cover, open purchase orders, invoices on hold | Stock & days of cover, **reorder-point automation**, vendor comparison on *landed* cost, purchase orders, expediting, **invoice verification (MIRO)** with three-way match and payment blocks |
| **Production** | factory load, production orders, finished-goods cover, overtime used | **MRP** (forecast vs stock vs WIP), production orders, plant capacity & overtime, Kochi ⇄ Pune stock transfers, shipment tracker |
| **Sales** | open orders, on-time delivery, credit-blocked orders, weakest customer reputation | Regional **price & elasticity** controls, payment terms, **credit management** (credit limits, blocked orders, release), delivery priority rules, open orders, urgent customer requests |
| **Treasury & FX** | EUR/INR, USD/INR, unhedged exposure, open forwards | Spot and forward rates, open currency exposure, **FX forward hedging desk**, EEFC account |

| Also | |
|---|---|
| **Messages** (top bar) | Customers and suppliers write when something changes – a price rise, a rival's cheaper offer, a short payment, a request for more time, an order cut, a late shipment. Each message has 2–3 replies with a trade-off; no reply by the deadline = the default outcome |
| **Closing cockpit** | At each quarter end: GR/IR clearing (MR11/F.19) → FX revaluation (FAGL_FCV) → tax provision → trial balance & period close (OB52) |
| **Decision log** | Every decision with day & cash position; **CSV / JSON session report** for submission |

**The story.** Students join Malabar as its new *Planning & Finance Lead* on 1 April 2027, after a year in which the company grew sales but ran short of cash, delivered late and left its export income unhedged. A briefing opens on a new game: a welcome letter from the managing director (Leela Menon), the company's history, the business on one page (products, customers, plants, suppliers, opening position), the team (finance, purchasing, two plant heads, sales – each linked to their module), how the cockpit works, how the board scores each quarter, a first-week checklist and a glossary of 37 terms. It can be reopened from **Briefing** in the top bar. After each quarter's debrief the managing director sends a memo reacting to the grade and flagging what lies ahead. All people and companies are fictional.

**Reading the dashboard.** Early in a quarter a margin on a few invoices means little, so the dashboard shows *operating profit in ₹* until sales pass ₹50 lakh, then switches to the margin. On-time delivery counts delivered orders and flags open orders that are already late next to it. Cards that have nothing to show yet say what will appear and what to do.

**Display.** The user menu (the initials at the top right) holds the student's details, **Appearance** (Light, Dark or Auto, following the computer), **Presenter mode** (everything 25 % larger for a classroom projector), the start screen, the session report download and – kept apart, in red – *Start a new game*. These settings are stored on the device and never change a saved game.

Controls sit in a floating footer toolbar at the bottom of the screen: the quarter and day with a progress line on the left; the speed menu (**1×–8×**, or **Skip 7 days**), **Step +1d** and **Play / Pause** on the right. Keyboard: **Space** plays or pauses, **→** moves one day, **Shift + →** seven days. The navigation bar under the shell bar shows each area (My Home, Finance, Materials, Production, Sales, Treasury & FX, Decision Log) with a badge counting what needs attention there; each area opens with a header (breadcrumb, title, what it holds) and its key figures. The **search field** in the shell bar finds any screen by name or by the SAP transaction code it is modelled on (for example *ME21N*, *MIRO* or *VA05*) and opens it on the right tab. Confirmations ("Purchase order created") appear briefly as a message at the bottom, and when a disruption hits or a decision is due (for example unhedged euro exposure), a notification banner shows at the top right with a direct link such as *Review FX exposure →*; it stays under the **bell** until dismissed. The clock pauses itself for major disruptions and at every quarter end, where the **Close Qn** button opens the closing cockpit. Click any purchase-order or sales-order number to see its **document flow** with the journal entry behind each step. **Guided mode** (switch in the **Help** menu, the **?** at the top right, on by default) adds two kinds of help:

* **Step-by-step guide** – 16 steps in five chapters (get your bearings → plan the first week → run the business → protect the money → close the quarter). Each step is asked by a member of the team and says why it matters, exactly what to click, and when it counts as done; steps tick themselves off as students work. **Show me** opens the right screen and tab and highlights the control. Steps can be skipped or browsed in any order.
* **Indirect hints** – when the situation needs attention (parts or finished goods running out, idle plants, late or credit-blocked orders, a blocked supplier invoice, cash near the bank limit, unhedged currency, an overdue MSME supplier, unused cash discounts, a full warehouse, an urgent customer request, a customer or supplier waiting for a reply, the GST return, quarter-end closing), a colleague asks a guiding *question*. Students can then open a **clue** (where to look and what to compare) and only then **show me where**. Hints never tell students what to decide. They are also available with guided mode off, from **Help → Hints** at the top right; the session report records how many clues a student opened.

---

## 3. Key simulation mechanics

**Time.** 1 tick = 1 calendar day on real dates (366 days – 2028 is a leap year). Plants work Monday–Saturday; banks close on Sundays, 2nd/4th Saturdays and national holidays; the FX market trades Monday–Friday. Holidays (Diwali, Republic Day, Holi in Pune, Maharashtra Day…) close the plants with wages still paid.

**Daily engine order** (`src/engine/tick.ts`): FX moves (trading days) → container freight → monthly metal-linked re-pricing (1st of the month) → RBI decisions (replay) → scheduled events → goods receipts (quality inspection, customs) → vendor invoices & credit memos → stock transfers → reorder-point POs → production → new customer orders (credit check) → credit re-check → deliveries → cancellations → customer collections & vendor payments (bank days) → export incentives → forward settlements → GSTR-3B per state → advance tax → drawing power (month end) → period costs → closing cockpit at quarter end.

**Accounting.** Each transaction is a balanced journal entry (`src/engine/ledger.ts`). Inventory is valued at moving-average cost. Regular labour is a fixed payroll – hours used are absorbed into product cost, unused hours become *idle labour* expense. Open EUR/USD receivables, payables and forward contracts are revalued at each quarter end, and income tax (25.17 %) is provided on year-to-date profit – both as steps the student runs in the closing cockpit (`src/engine/closing.ts`).

**Document flow** (`src/engine/p2p.ts`, `ops.ts`):

| Process | Steps and postings |
|---|---|
| Procure-to-pay | **ME21N** purchase order (down payment **F-48** for advance vendors) → **MIGO** goods receipt: Dr stock / Cr **GR/IR clearing** at PO price → **MIRO** vendor invoice: Dr GR/IR + GST credit / Cr vendor. Domestic invoices arrive 0–8 days after the goods; vendors bill their *current* list price and sometimes bill rejected parts or short-bill. Price more than ±1 % off the PO, or quantity above the goods receipt → **payment block**. Students request a credit memo (vetted vendors issue one in 3–7 days) or accept and release (**MRBR**). **F110** pays unblocked invoices on bank days – on the due date, or on the last discount day (Deccan 1.5 %/10 days, Kovai 2 %/10 days). |
| Order-to-cash | **VA01** sales order with an automatic **credit check** (open receivables + open orders vs the customer's limit: India ₹1.1 Cr, EU ₹1.4 Cr, Gulf ₹90 L) → blocked orders are not delivered until the customer pays, the student releases them (**VKM3**) or raises the limit (**FD32**) → **VL01N** delivery → **VL02N** goods issue (Dr COGS / Cr finished goods) → **VF01** billing (Dr receivable / Cr revenue + GST) → **F-28** customer payment. |
| Quarter close | **MR11** writes off GR/IR residues on purchase orders with a final invoice; **F.19** shows the rest as an accrued liability (goods received, not invoiced) or an asset (invoiced, not received) on the balance sheet. Then **FAGL_FCV** revaluation, tax provision and **OB52** period close. |

**Customers, suppliers and rivals behave like real partners** (`src/engine/partners.ts`)

* **Messages with replies.** Suppliers announce price rises (accept, negotiate, or refuse and risk slower service); rivals undercut our price in one market and the customer asks us to match (match, meet halfway, or hold and compete on reliability); customers short-pay an invoice with a claim (accept, insist with proof of delivery, or split), ask for more time to pay, ask for longer terms, cut orders after placing them, or offer early payment against a discount; vetted suppliers warn ahead of a late delivery and offer express or air freight; MSME suppliers chase overdue invoices before stopping dispatches. A colleague adds the numbers under each message. The clock pauses when one arrives. Outcomes of negotiations depend on the relationship and a little luck; the odds are never shown.
* **Supplier relationship (0–100).** Paying on time builds it; late payment, credit holds and hard refusals erode it. It moves on-time reliability by up to ±6 points and decides how often a negotiation works.
* **Customer payment habits.** Bharat pays in payment runs on the 10th and 25th, Südwerk in its Friday run, Al Noor when its cash allows. After late deliveries (lower reputation) customers pay later still. Letters of credit and advance payments cannot be short-paid.
* **Rivals** lower the market reference price for a few weeks. Loyal customers (high reputation) switch less. A price cut stays until the student raises the price again.

**Trade-offs built in**

| Decision | Upside | Consequence |
|---|---|---|
| Order too little | Low holding cost | Stock-outs → late-delivery penalties (LD), cancellations, lost reputation & demand |
| Order too much | Safety | Holding cost, 3PL overflow above hub capacity (Kochi 9,000 / Pune 8,000 units), cash tied up |
| Import (Rotterdam, Shenzhen, Ningbo) | Landed 5–12 % cheaper (unvetted Ningbo up to ~25 %) | 20–34 days from order to receipt, freight spikes, customs duty (and anti-dumping risk), advances, FX risk & conversion margin, defects |
| Cheapest domestic vendor (Rajkot) | Low list price | Suspended GSTIN → 18 % GST input credit blocked |
| Long credit terms (Net 60/90) | +6–10 % demand | Slower cash, overdraft interest, bad-debt exposure |
| Unhedged exports | Upside if rupee weakens | Real FX losses when it strengthens |
| Cash credit beyond drawing power | – | Penal interest, deferred vendor payments, credit holds, MSMED Act interest and a higher tax bill (s.43B(h)) |
| Overtime | Extra output now | Paid at 2×; once 144 h per worker per quarter is used, no more overtime that quarter |
| Accept a mismatched invoice | No dispute, supplier paid on time | Over-billing is paid; price differences flow into stock cost or the P&L |
| Leave an invoice blocked | Money not paid out | Past the due date the supplier is overdue – credit hold and, for MSME suppliers, statutory interest |
| Take cash discounts (F110) | 1.5–2 % off, ≈ 28–37 % a year | Cash leaves 20 days earlier and uses cash-credit headroom |
| Raise a customer's credit limit / release blocks | Orders ship on time | Larger receivable at risk if the customer pays late or defaults |
| Push back on a supplier price rise | Lower material cost | A failed negotiation costs goodwill; refusing outright makes the supplier serve others first for about two months |
| Match a rival's price cut | Volume kept | Every unit earns less until you raise the price again; holding keeps the margin but loses some orders |
| Insist on full payment of a customer deduction | Money recovered (usually) | If they refuse, the amount is lost anyway and goodwill suffers – weaker after a late delivery |
| Give customers more time or longer terms | Goodwill, a little more demand | Cash arrives later, DSO rises, drawing power falls once receivables pass 90 days |

**India-specific rules modelled**

| Area | How the game handles it |
|---|---|
| **GST** | Two registrations – Kerala (Kochi) and Maharashtra (Pune) – each with IGST/CGST/SGST ledgers. Same-state sales carry CGST + SGST, other states IGST (Mumbai, Chennai and Delhi distributors). Credit is used in the legal order (IGST first; CGST never pays SGST) and cannot move between states. Kochi ⇄ Pune stock transfers are taxable inter-state supplies. GSTR-3B is filed on the 20th per GSTIN. Exports are zero-rated under LUT, with per-GSTIN refund claims. |
| **Customs** | Assessable value = FOB + freight + 1.125 % deemed insurance; Basic Customs Duty + AIDC + 10 % SWS on (BCD + AIDC); IGST on the duty-paid value (claimable). Indicative rates by HS code (8481 90 90, 4016 93 30, 8538 90 00, 7616 99 90). An anti-dumping event shows how origin matters. |
| **Export incentives** | RoDTEP e-scrips (auto-pay import BCD or sell at ~98 %) and All-Industry-Rate duty drawback, at illustrative rates. |
| **Labour** | Overtime at twice the ordinary rate, capped at 144 hours per worker per quarter (labour codes, in force since 21 Nov 2025). |
| **Banking** | Repo-linked cash credit; the usable limit is the lower of the sanctioned ₹1.5 Cr and **drawing power** (75 % of paid stock – stock less trade creditors and goods received but not invoiced – + 60 % of receivables under 90 days), reset from the month-end stock statement. 0.25 % card-rate margin on every currency conversion; **EEFC accounts** let exporters keep USD/EUR to pay imports. FX forwards must be backed by an underlying exposure (FEMA). |
| **MSMED Act & tax** | MSME suppliers paid after the agreed date (≤ 45 days) earn compound interest at 3× the RBI Bank Rate (5.75 % → 17.25 %); s.43B(h) adds unpaid MSME dues back to taxable profit. Advance tax is paid on 15 Jun / Sep / Dec / Mar (15/45/75/100 %); corporate tax at 25.17 % (s.115BAA). |

*Rates were checked in November 2026. RoDTEP/drawback rates are illustrative and customs rates indicative – confirm current notifications (DGFT, CBIC/ICEGATE, RBI) before using the numbers outside the classroom. All rates live in `src/data/masterData.ts`; holidays and tax dates in `src/data/calendar.ts`.*

**Markets: simulated or real.** At reset, choose a *simulated market* (exchange rates, container freight and copper/zinc/aluminium move randomly from the seed, with volatilities calibrated to real data) or *replay the real market of FY 2025-26*. In the replay, the rupee (daily FRED rates), the Drewry container-freight index, monthly metal prices and the RBI's three repo cuts follow what actually happened from April 2025 to March 2026, applied to today's price levels. Brass cores and aluminium enclosures are re-priced by vendors on the 1st of each month with metal prices – so price blocks in invoice verification follow the copper cycle. Calibration details, sources and open points: [`docs/calibration.md`](docs/calibration.md).

**Disruptions** (`src/data/scenario.ts`) are fixed by day so every student faces the same events: rupee moves, Red Sea rerouting (+9 days, +22 % freight), a vendor quality scandal, brass price inflation, monsoon power cuts, a truckers' strike, urgent EU and Gulf orders, festive demand, supplier price revisions (Kovai, Deccan, Shenzhen), rivals' price cuts in Europe, India and the Gulf, a Gulf customer asking for longer terms, slower Gulf payments in Ramadan, a year-end early-payment offer, a distributor insolvency, a Union Budget duty change and an RBI rate hike. Other messages (deductions, payment requests, order cuts, delivery warnings, MSME reminders) depend on what each student does and on the seed.

---

## 4. Notes for faculty

* **Student handouts:** the [quick-start guide](public/Brass-to-Balance-Sheet-Quick-Start.pdf) and the [Standard Operating Procedures](public/Brass-to-Balance-Sheet-SOPs.pdf) can be shared with students before the first session.
* **Same scenario for the whole class.** Market noise (demand, FX, vendor delays) comes from a seed. Default seed is `2027`; share a link such as `…/brass-to-balance-sheet/?seed=4501` to give a class or section its own common market. Add `&market=real` (e.g. `?seed=4501&market=real`) to replay the real FY 2025-26 market instead – good for discussing what actually happened to the rupee, freight and copper. In the replay, scripted market shocks are switched off; operational disruptions still happen.
* **Scoring (0–100 per quarter):** profitability 35 (operating margin, full marks at 18 %), service 30 (OTIF, full marks at 98 %), liquidity 20 (days in overdraft, limit breaches, MSME interest), working capital 15 (cash conversion cycle; invoices paid early for a cash discount count as open until their due date, so taking discounts is not penalised). Grades A ≥ 80, B ≥ 65, C ≥ 50, D ≥ 35. The overall score is the average of completed quarters.
* **Submission:** students fill in name/roll number in **Decision log** and download the **CSV** (opens in Excel) or **JSON**. The report contains quarter KPIs (including blocked invoices, credit memos, cash discounts, credit blocks and GR/IR write-offs), messages answered and left unanswered, supplier relationship scores, P&L, balance sheet, every decision (each message reply is logged) and the debrief notes. The *fingerprint* is a checksum of the decision log, which helps spot hand-edited files.
* Progress is saved in the student's own browser. **Reset** starts a new year (same or new seed). Games saved with version 1.5 are upgraded automatically when the new version loads.

---

## 5. Project structure

```
├── .github/workflows/deploy.yml   # build + publish to GitHub Pages
├── index.html, vite.config.ts, tsconfig.json, package.json
├── public/favicon.svg
└── src/
    ├── data/                      # ← edit these to rebalance the game
    │   ├── apps.ts                # the app tiles and search: each screen with its title and transaction code
    │   ├── masterData.ts          # company, plants, materials, BOMs, vendors, regions, opening balances, rates
    │   ├── calendar.ts            # FY 2027-28 dates, holidays, bank & FX days, advance-tax dates
    │   ├── history.ts             # real FY 2025-26 FX, freight, metal prices and RBI decisions (replay mode)
    │   ├── scenario.ts            # dated disruption events
    │   ├── guide.ts               # guided mode: the 16-step first-quarter guide
    │   ├── story.ts               # the story: team, customer & supplier contacts, MD letters & quarter memos, glossary
    │   └── tutorial.ts            # short notes at the top of each module
    ├── engine/                    # pure TypeScript – no React
    │   ├── types.ts               # domain types
    │   ├── ledger.ts              # chart of accounts + double-entry posting
    │   ├── calc.ts                # calendar, landed cost, demand model, forward pricing
    │   ├── ops.ts                 # shared transactions (PO, release, delivery & billing, credit check…)
    │   ├── p2p.ts                 # goods receipt, invoice verification, credit memos (GR/IR)
    │   ├── closing.ts             # quarter-end closing cockpit steps
    │   ├── gst.ts                 # per-state GST ledgers & credit-utilisation order
    │   ├── treasury.ts            # FX receipts/payments, EEFC, drawing power
    │   ├── market.ts              # FX, container freight, metal prices – simulated or replayed
    │   ├── partners.ts            # messages, supplier relationships, rivals, customer payment behaviour
    │   ├── coach.ts               # situation-triggered indirect hints
    │   ├── tick.ts                # the daily simulation engine
    │   ├── actions.ts             # player actions (reducer) + decision log
    │   ├── selectors.ts           # P&L, balance sheet, KPIs, aging, FX exposure, MRP, alerts
    │   ├── debrief.ts             # quarter post-mortem & scoring
    │   ├── report.ts              # CSV / JSON session report
    │   ├── initialState.ts        # Day-0 position
    │   └── rng.ts                 # seeded random numbers (deterministic)
    ├── hooks/useSimulation.tsx    # clock, autosave, React context
    ├── components/
    │   ├── layout/                # shell bar, space navigation, footer toolbar, notifications, news, tutorial
    │   ├── modules/               # My Home, Finance, Materials, Production, Sales, Treasury & FX, Decision log
    │   ├── Briefing.tsx, Messages.tsx, DebriefModal.tsx, ClosingModal.tsx, DocFlow.tsx, charts.tsx, ui.tsx, icons.tsx
    └── lib/                       # ₹ formatting, downloads, typed id helpers (ids.ts)
tools/oxlint/anti-slop/            # vendored anti-slop lint rules (see its UPSTREAM.md); config in .oxlintrc.json
```

### Code quality
The source follows the [anti-slop](tools/oxlint/anti-slop/UPSTREAM.md) Oxlint rules: no unexplained type assertions (each remaining one carries a `// SAFETY:` comment saying why it holds), values from dropdowns and storage are parsed rather than cast, and statements are spaced for reading. To run the rules, install `oxlint` and `@oxlint/plugins` at the same exact version as development dependencies, then run `npx oxlint`.

### Customising
* Change prices, demand, vendors or the opening balance sheet in `src/data/masterData.ts`.
* Add, move or remove disruptions in `src/data/scenario.ts` (each event has a day, headline and a list of effects).
* If you change the shape of the saved state, bump `STATE_VERSION` in `src/engine/initialState.ts` so old browser saves are discarded.

---

*Educational simulation with a fictional company and data. ERP processes and transaction codes are modelled on SAP-style systems; this project is not affiliated with or endorsed by SAP SE.*

Created by Ashir Mansuri · MIT License

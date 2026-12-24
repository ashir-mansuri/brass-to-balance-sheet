# Brass to Balance Sheet

A browser game for business and supply chain students. You run Malabar Precision & Exports, a fictional company with plants in Kochi and Pune, for one financial year (1 April 2027 to 31 March 2028). You buy parts, plan production, set prices and look after the cash. The screens look like SAP Fiori, and the processes follow SAP.

**Play it:** https://ashir-mansuri.github.io/brass-to-balance-sheet/ (the front page; the game itself is `play.html`)

![My Home during the first quarter](docs/cockpit.png)

<details><summary>Dark appearance</summary>

![My Home in dark appearance](docs/cockpit-dark.png)

</details>

It is built with React, TypeScript and Tailwind CSS. There is no server. The game runs in the browser and saves there.

## 1. How to play

Two PDF guides are in the game, on the start page and under **Help (?)**:

* [Quick-start guide](public/Brass-to-Balance-Sheet-Quick-Start.pdf) (3 pages)
* [Standard Operating Procedures](public/Brass-to-Balance-Sheet-SOPs.pdf) (14 pages, 11 procedures)

### Starting a year

The start page asks for a name and roll number, which are printed on the report. It also asks for the market (simulated, or the real market of FY 2025-26), a scenario number and whether guided mode is on. If a year is already saved, the page shows a **Continue** button.

![Start page](docs/home.png)

A new player first goes through the training. It has seven short lessons and a ten-question knowledge check. The year starts when 7 of the 10 answers are right, and there is no limit on retries. In presenter mode a lecturer can skip it. After that comes a briefing from the managing director, Leela Menon. Both can be opened again under **Help**.

### The screens

| Screen | What you do there |
|---|---|
| **My Home** | See your to-dos, the key figures, all 23 apps and the news. Click a card for the details. |
| **Finance** | P&L, balance sheet, cash flow, payment run (F110), receivables and payables, GST, journal and trial balance |
| **Materials** | Stock, reorder points, vendor comparison, purchase orders, invoice verification (MIRO) |
| **Production** | MRP, production orders, overtime, transfers between Kochi and Pune, shipments |
| **Sales** | Prices, payment terms, credit limits, sales orders, urgent customer requests |
| **Treasury & FX** | Exchange rates, currency exposure, forward contracts, EEFC accounts |
| **Decision Log** | Every decision you made, and the report to download |
| **Messages** (top bar) | Customers and suppliers write to you. Each message has two or three replies. If you don't answer in time, the default reply is used. |

The search field at the top finds a screen by name or by SAP transaction code, for example *ME21N* or *MIRO*. Click a purchase-order or sales-order number to see its document flow and the journal entry behind each step.

The bar at the bottom runs the clock. You can play at 1× to 8×, move one day or skip seven days. On the keyboard, **Space** plays or pauses, **→** moves one day and **Shift + →** moves seven. The clock stops by itself for big events, for messages that need a reply and at the end of each quarter.

### Help during the game

Guided mode is on by default. You can switch it off under **Help (?)**.

* The **step-by-step guide** has 16 steps for the first quarter. Each step ticks itself off when you have done it.
* **Hints** appear when something needs attention, such as parts running out or cash close to the bank limit. A colleague asks a question. You can open a clue and then the right screen. The report shows how many clues you opened.

### Quarter end and year end

At the end of each quarter you close the books in four steps: GR/IR clearing (MR11, F.19), foreign-currency revaluation (FAGL_FCV), tax provision and period close (OB52). Then you see your score and what caused it, and Leela Menon writes to you about the next quarter. After the last close on 31 March you get the result for the whole year.

## 2. How the simulation works

One step is one calendar day, and the year has 366 days. The plants work Monday to Saturday. Banks are closed on Sundays, on the 2nd and 4th Saturday and on national holidays. Exchange rates move Monday to Friday.

Every transaction is a balanced journal entry (`src/engine/ledger.ts`). Stock is valued at moving-average cost. Wages are fixed, so hours that are not used are booked as idle labour.

### Document flow

The code is in `src/engine/p2p.ts` and `src/engine/ops.ts`.

| Process | Steps |
|---|---|
| Buying | **ME21N** purchase order, with a down payment (**F-48**) if the supplier wants an advance. **MIGO** goods receipt books the stock against GR/IR at the PO price. **MIRO** books the supplier's invoice and clears GR/IR. The invoice is blocked if the price is more than 1 % off or it bills more than was received. You then ask for a credit memo or release it (**MRBR**). **F110** pays invoices on bank days. |
| Selling | **VA01** sales order with a credit check. The limits are ₹1.1 Cr for India, ₹1.4 Cr for the EU and ₹90 L for the Gulf. Blocked orders wait until the customer pays, you release them (**UKM_CASE**) or you raise the limit (**UKM_BP**). Then **VL01N** delivery, **VL02N** goods issue, **VF01** billing and **F-28** payment. |
| Closing | **MR11** writes off small GR/IR differences. **F.19** shows the rest on the balance sheet. Then **FAGL_FCV**, the tax provision and **OB52**. |

### Customers, suppliers and competitors

The code is in `src/engine/partners.ts`.

* Suppliers announce price rises and late deliveries. MSME suppliers send reminders when an invoice is overdue.
* Customers hold back part of a payment, ask for more time or cut an order. Competitors undercut your price for a few weeks.
* Each supplier has a relationship score from 0 to 100. It goes up when you pay on time and down with late payments, credit holds and refused price rises. It changes on-time delivery by up to 6 points and affects how often a negotiation works.
* Bharat pays on the 10th and 25th, Südwerk on Fridays and Al Noor when it has the cash. If you deliver late, they pay later.

### What each decision costs

| Decision | Advantage | Disadvantage |
|---|---|---|
| Order too little | Low holding cost | Stock-outs, penalties, cancelled orders and lower reputation |
| Order too much | No stock-outs | Holding cost, and outside storage above 9,000 units in Kochi or 8,000 in Pune |
| Import from Rotterdam, Shenzhen or Ningbo | 5–12 % cheaper landed, unvetted Ningbo up to about 25 % | 20–34 days, freight changes, customs duty, advances, currency risk and rejects |
| Buy from Shree Ganesh (Rajkot) | Low list price | The GSTIN is suspended, so the 18 % GST credit is lost |
| Give customers 60 or 90 days | 6–10 % more demand | Cash comes later, and there is more to lose if a customer fails |
| Don't hedge | You gain if the rupee falls | You lose if it rises |
| Go over the drawing power | None | Penal interest, postponed supplier payments, credit holds, MSME interest and more tax |
| Work overtime | More output now | Double wages, and at most 144 hours per worker per quarter |
| Take cash discounts | 1.5–2 % off, worth about 28–37 % a year | The cash leaves 20 days earlier |
| Match a competitor's price | You keep the orders | You earn less per unit until you raise the price again |
| Refuse a supplier's price rise | The price stays the same | The supplier delivers late more often for about two months |

### Indian rules in the game

| Area | How it works |
|---|---|
| GST | Kerala and Maharashtra have separate registrations with IGST, CGST and SGST ledgers. Credit is used in the legal order and can't be moved between states. Transfers between Kochi and Pune carry IGST. GSTR-3B is filed on the 20th. Exports are zero-rated under LUT, and unused credit can be claimed as a refund. |
| Customs | Assessable value is FOB + freight + 1.125 % insurance. Duty is BCD + AIDC + 10 % SWS on both. IGST is charged on the total and can be claimed. One event adds an anti-dumping duty. |
| Export incentives | RoDTEP e-scrips, which pay customs duty or can be sold at about 98 %, and duty drawback |
| Labour | Overtime costs double and is limited to 144 hours per worker per quarter (labour codes, in force since 21 November 2025). |
| Banking | The cash credit is linked to the repo rate. The usable limit is ₹1.5 Cr or the drawing power, whichever is lower. Drawing power is 75 % of paid stock plus 60 % of receivables under 90 days, set at each month end. Each currency conversion costs 0.25 %. Forward contracts need a real exposure (FEMA). |
| MSME suppliers and tax | Late payment costs compound interest at 3× the Bank Rate, and the amount can't be deducted for tax until it is paid (s.43B(h)). Advance tax is due on 15 June, September, December and March. Corporate tax is 25.17 % (s.115BAA). |

The rates were checked in November 2026. The RoDTEP and drawback rates are made up for the game, and the customs rates are approximate. Check the current notifications before you use any of them outside the classroom. All rates are in `src/data/masterData.ts`, and the holidays and tax dates are in `src/data/calendar.ts`.

### The market

In the simulated market, exchange rates, container freight and metal prices move at random, about as much as they do in reality. In the real market, they follow what happened from April 2025 to March 2026. The sources and checks are in [`docs/calibration.md`](docs/calibration.md).

The big events are in `src/data/scenario.ts`. They come on fixed dates, so every student gets the same ones.

## 3. For lecturers

* **Same year for the whole class.** The scenario number decides the random part of the market. Share a link such as `…/brass-to-balance-sheet/?seed=4501`, and everyone gets the same year. The front page passes such a link straight on to the game. Add `&market=real` for the real market of FY 2025-26. The scripted currency and freight events are switched off there.
* **Scoring.** Each quarter is scored out of 100: profitability 35 (full marks at an operating margin of 18 %), service 30 (full marks at 98 % OTIF), liquidity 20 and working capital 15. Grades are A from 80, B from 65, C from 50 and D from 35. The result for the year is the average of the four quarters.
* **Submission.** Students download a CSV or JSON report from the **Decision Log**. It has the results of each quarter, the P&L, the balance sheet, every decision, the training result and the debrief notes. The fingerprint on it helps you see if a file was edited.
* **Saving.** The game is saved in the student's own browser. **Start a new game** in the user menu replaces it.
* **Projector.** Presenter mode in the user menu makes everything 25 % larger.

## 4. Changing the game

```
npm install
npm run dev        # run it on your computer
npm run build      # build it into dist/
npm run typecheck
npm run lint
```

A push to `main` builds the game and publishes it to GitHub Pages (`.github/workflows/deploy.yml`).

| Folder or file | What is in it |
|---|---|
| `index.html`, `src/front/` | The front page: text, styles and script |
| `play.html` | The page that loads the game |
| `legal.html`, `404.html` | Privacy and terms, and the page for wrong addresses |
| `src/data/` | Figures and texts: company data and rates, calendar, events, guide, story, training |
| `src/engine/` | The simulation, without any React code. `tick.ts` runs one day. |
| `src/components/` | The screens |
| `src/hooks/useSimulation.tsx` | The clock and saving |
| `public/` | The two PDF guides, the icon and the pictures on the front page |
| `tools/oxlint/anti-slop/` | Extra lint rules, with their source in `UPSTREAM.md` |

---

All people and companies in the game are fictional. The processes and transaction codes are modelled on SAP-style systems. The game is not affiliated with or endorsed by SAP SE.

Created by Ashir Mansuri. MIT License.

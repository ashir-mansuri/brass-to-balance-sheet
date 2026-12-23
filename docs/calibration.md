# How the game compares with real data

The simulation was checked against real market and company data in November 2026. This note shows the data, the results, what was changed and what the real-market mode does.

## 1. Market data for FY 2025-26

| Series | Source | Frequency | Used for |
|---|---|---|---|
| ₹ per US$ | FRED **DEXINUS** (Federal Reserve H.10 noon rates) | daily, 250 trading days | replay; volatility & drift |
| US$ per € | FRED **DEXUSEU** | daily | replay (€/₹ = DEXINUS × DEXUSEU) |
| Monthly averages of both | FRED **EXINUS**, **EXUSEU** | monthly | cross-check of the daily data; converting metal prices |
| Container freight | **Drewry World Container Index**, composite, US$/40ft | weekly (Thursday) | replay; freight volatility |
| Copper, aluminium, zinc | IMF primary commodity prices via FRED **PCOPPUSDM, PALUMUSDM, PZINCUSDM** | monthly average, US$/t | replay; metal-linked vendor prices |
| Policy repo rate | RBI Monetary Policy Committee decisions | 9 Apr 2025 (−25 bps), 6 Jun 2025 (−50 bps), 5 Dec 2025 (−25 bps) | replay |

**Exchange rates.** The 250 daily rates in `src/data/history.ts` were averaged by month and compared with FRED's monthly series. All 12 months agree (largest difference 0.004 %).

**Freight.** 35 of the weekly values are Drewry's published figures. The other 9 are worked out from a published weekly percentage change and are marked `'d'` in the data file. For two published values (22 January and 26 February 2026) the week was worked out from the number of weekly declines in a row that Drewry reported. The days in between are interpolated.

## 2. The simulated market

The table compares 30 simulated years with the real FY 2025-26, measured in the same way on game days.

| Measure | Simulated, median (10th–90th percentile) | Real FY 2025-26 |
|---|---|---|
| USD/INR annualised volatility | 5.0 % (4.8 – 5.3) | 4.8 % on game days (5.0 % on US trading days) |
| EUR/INR annualised volatility | 7.8 % (7.3 – 8.5) | 7.6 % (8.0 %) |
| USD/INR change over the year | +3.7 % (+2.0 – +5.8) | +9.8 % |
| EUR/INR change over the year | +4.7 % (+2.2 – +8.3) | +17.1 % |
| Container freight, weekly s.d. | 7.0 % (6.3 – 7.9) | 5.8 % from the interpolated index, 7.6 % between published weekly values |
| Freight low / high vs April | 0.79× / 1.30× | 0.76× / 1.61× (June 2025 surge after the US tariff pause) |
| Domestic brass-core price change over the year | +8.8 % (−1.4 – +25.6) | +16.5 % (copper +29 % Mar→Mar) |
| Domestic enclosure price change | +2.3 % (−3.5 – +11.4) | +6.4 % |

In the simulated market the rupee falls by its 10-year average: 3.3 % a year against the dollar and 3.7 % against the euro (March 2016 to March 2026, FRED monthly averages). FY 2025-26 was an unusually weak year for the rupee, so the real change is above the simulated range. To play that year, choose the real market.

## 3. The company results

These are year averages from automatic players in version 1.6, with three seeds each in the simulated market and one run in the real market. The automatic players negotiate price rises, meet competitors halfway, insist on full payment when the delivery was on time and offer 10 days instead of 20.

| Measure | Domestic-sourcing player | Import + hedging player | Real benchmark |
|---|---|---|---|
| EBITDA margin | 14.5 – 14.9 % (17.9 % in the replay) | 16.9 – 17.4 % (18.3 %) | 13.9 %, operating profit margin of listed private manufacturing companies, FY 2025-26 (RBI) |
| Purchased materials / sales | 47 % | 44 – 45 % | 57.6 % raw materials / sales, all listed manufacturing (RBI) |
| Cash conversion cycle | 43 days (46 in the replay) | 70 – 77 days | ≈ 48 days, listed companies FY24 (CMIE) |
| Receivable days | 62 – 63 | 63 – 66 | – |
| Inventory days | 19 – 20 | 26 – 30 | WIP cycle alone 14.2 days, FY25 (CMIE) |
| Invoices blocked at three-way match | 8 – 10 % | 2 – 4 % | – |
| Messages from customers and suppliers | 26 – 29 a year | 31 – 39 a year | – |

Before version 1.6 the domestic player earned 15.4–16.2 % with a cash cycle of 38–40 days, and the importer earned about 6 points more (21.4–22.1 %).

Lead times were compared with published transit times. China to Nhava Sheva takes 12–18 days direct (DP World). Europe to India takes about 20–24 days via Suez in typical carrier schedules, and Felixstowe to Nhava Sheva is listed at 32 days because ships go round the Cape. Import release at seaports takes about 79 hours (National Time Release Study 2025, Nhava Sheva 72 h 50 min).

## 4. Changes made

| Parameter | Before | After | Reason |
|---|---|---|---|
| USD/INR daily volatility | 0.26 % | 0.27 % | simulated annual volatility now ≈ 5.0 % (real 4.8–5.0 %), including scripted shocks |
| EUR/INR daily volatility | 0.38 % | 0.46 % | ≈ 7.8 % a year (real 7.6–8.0 %) |
| USD/INR drift | ≈ 2.5 % a year | 3.3 % a year | 10-year average |
| EUR/INR drift | ≈ 1.5 % a year | 3.7 % a year | 10-year average |
| Container freight | fixed, moved only by scripted events | daily mean-reverting index, weekly s.d. ≈ 7 %, half-life ≈ 8 weeks | matches the WCI's behaviour |
| Metal prices | fixed (one scripted brass event) | copper, zinc and aluminium move monthly (s.d. 4.5–5.4 %); brass cores and enclosures are re-priced on the 1st of each month | real vendors use metal-linked price lists |
| Rotterdam lead time | 20–26 days | 28–34 days | ≈ 5 days dispatch + ≈ 20–24 days transit via Suez + ≈ 3 days customs (the Red Sea event adds 9 days) |
| Shenzhen lead time | 18–24 days | 20–26 days | ≈ 4 days dispatch + 13–16 days transit + ≈ 3 days customs |
| Ningbo lead time | 20–28 days | 22–30 days | as above, from East China |
| Rotterdam prices (v1.6) | brass core €2.70, seal kit €0.95 | €3.15, €1.25 | landed cost is now 5–8 % below the Indian supplier instead of 18–27 %, because brass parts are already cheap in India |
| Shenzhen prices (v1.6) | MCU $10.40, enclosure $3.70 | $11.40, $4.00 | landed 11–12 % below Kovai instead of 17–19 % (before the anti-dumping and budget duty events) |
| Ningbo prices (v1.6) | $2.60 / 0.85 / 9.20 / 3.30 | $2.95 / 1.08 / 10.60 / 3.70 | still the lowest price, but the supplier is not vetted (100 % advance, 5 % defects, 80 % on time) |
| Customer payment (v1.6) | random delay after the due date | delay + the customer's payment run (Bharat 10th & 25th, Südwerk Fridays) + up to 10 days more after late deliveries | closer to how Indian distributors and German OEMs pay. Receivable days rose from 57 to 62 |
| Partner behaviour (v1.6) | none | supplier price rises, rivals' price cuts, deductions, payment requests, order cuts, delay warnings and MSME reminders, each with replies | see section 5 |

## 5. Assumptions without data behind them

* **Metal share of part prices:** 45 % for a CNC brass core (brass = 62 % copper, 38 % zinc), 30 % for a die-cast aluminium enclosure. The rest is machining, casting, finishing and margin.
* **Europe → India freight** moves at 40 % of the China → India index. No public weekly index exists for this lane; Drewry's Rotterdam → Shanghai backhaul rate stayed between $457 and $481 per 40ft through 2025.
* **Replay applies relative moves:** the game opens at today's levels (₹93.9/$, repo 5.50 %), and real day-by-day percentage changes are applied to them. The repo rate therefore falls from 5.50 % to 4.50 % in the replay year, the same 100 bps as in reality.
* **Calendar mapping:** game day 1 (1 Apr 2027) = 1 Apr 2025. Weekends and holidays carry the last rate forward.
* **Scripted market events are switched off in the replay:** RBI FX intervention, Red Sea, brass price jump, ECB, freight easing, rupee rally, RBI hike and year-end dollar demand. Operational events (quality, strikes, demand, insolvency, budget duty change) still happen.

* **Partner behaviour (v1.6).** These frequencies and odds were chosen for teaching:
  * A customer deducts 2–5 % from about 1 in 170 Indian, 1 in 100 European and 1 in 80 Gulf open-account invoices (plus 5 % after a late delivery), at most one every three weeks per customer. Insisting succeeds about 60 % of the time at reputation 80, up to 80 % for a fully loyal customer, 30 points less after a late delivery.
  * Customers ask for 20 more days on about 2.5 % (India), 1 % (EU) and 4 % (Gulf) of invoices of ₹1.5 L or more. Orders are cut by 30–50 % on about 0.2 % (India), 1.5 % (EU) and 1 % (Gulf) of new orders.
  * A supplier accepts half of a price rise with probability 25 % + 1.2 % per relationship point above 50 (10–85 %). Refusing costs 12 relationship points and 15 points of on-time reliability for 60 days.
  * A rival's cut lowers the market reference price; customers react to 80 % of the gap at reputation 80 and 65 % at 95.
  * Scripted messages (price rises, rivals, Al Noor's terms request, Ramadan, Bharat's year-end offer) have fixed dates and are the same for every student. The others depend on the student's decisions and the seed.

## 6. Open points

* **Imports still earn about 2–3 points of EBITDA more** than buying in India. They also nearly double the cash conversion cycle (70–77 days instead of 43), which costs points in the quarterly score. For Chinese electronics this is realistic. Brass from Rotterdam is now only slightly cheaper than from Pune, so it is mainly useful for spending euros from exports.
* **Materials are 45 % of sales**, compared with 57.6 % for all listed manufacturing. That average includes industries with high material costs, such as petroleum and metals. This was left as it is.
* **Inventory days are low** (about 20) because Deccan and Kovai deliver in 4–6 days and good players hold little stock.

## Sources

* FRED, Federal Reserve Bank of St. Louis: DEXINUS, DEXUSEU, EXINUS, EXUSEU, PCOPPUSDM, PALUMUSDM, PZINCUSDM: https://fred.stlouisfed.org/series/DEXINUS (other series at the same address with their IDs)
* Drewry World Container Index: https://www.drewry.co.uk/supply-chain-advisors/supply-chain-expertise/world-container-index-assessed-by-drewry (weekly values as reported by Drewry and republished by Hellenic Shipping News, Daily Cargo News, gCaptain, India Shipping News and Inside Logistics)
* RBI Annual Report 2025-26, Monetary Policy Operations: https://rbi.org.in/scripts/AnnualReportPublications.aspx?Id=1463
* RBI MPC resolution, February 2026: https://www.rbi.org.in/scripts/FS_PressRelease.aspx?prid=62169
* RBI, Performance of Private Corporate Business Sector during 2025-26: https://rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=63008
* Business Standard / CMIE, working-capital cycle: https://www.business-standard.com/amp/industry/news/working-capital-cycle-shortest-in-25-years-at-47-8-days-shows-data-124090400004_1.html
* CBIC National Time Release Study 2025: https://ddindia.co.in/2025/06/union-finance-minister-releases-fifth-edition-of-national-time-release-study-ntrs-2025/ ; port-level figures: https://www.cogoport.com/da-DK/blogs/managing-lead-times-asia-to-india-imports
* DP World, China → India transit times: https://www.dpworld.com/en/freight-routes/china-to-india

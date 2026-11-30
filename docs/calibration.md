# Calibration and validation against real data

This note records how the simulation was checked against the real Indian and world markets, what was changed as a result, and what the "Replay the real market" mode does. Numbers were checked in November 2026.

## 1. Real market data used (FY 2025-26, 1 April 2025 – 31 March 2026)

| Series | Source | Frequency | Used for |
|---|---|---|---|
| ₹ per US$ | FRED **DEXINUS** (Federal Reserve H.10 noon rates) | daily, 250 trading days | replay; volatility & drift |
| US$ per € | FRED **DEXUSEU** | daily | replay (€/₹ = DEXINUS × DEXUSEU) |
| Monthly averages of both | FRED **EXINUS**, **EXUSEU** | monthly | cross-check of the daily data; converting metal prices |
| Container freight | **Drewry World Container Index**, composite, US$/40ft | weekly (Thursday) | replay; freight volatility |
| Copper, aluminium, zinc | IMF primary commodity prices via FRED **PCOPPUSDM, PALUMUSDM, PZINCUSDM** | monthly average, US$/t | replay; metal-linked vendor prices |
| Policy repo rate | RBI Monetary Policy Committee decisions | 9 Apr 2025 (−25 bps), 6 Jun 2025 (−50 bps), 5 Dec 2025 (−25 bps) | replay |

**Data check.** The 250 daily exchange-rate rows typed into `src/data/history.ts` were averaged by month and compared with FRED's own monthly series. All 12 months agree to four decimals (largest difference 0.004 %).

**Freight points.** 35 weekly WCI values are Drewry's published figures; 9 are derived from a published weekly percentage change (marked `'d'` in the data file). For two published values (22 Jan and 26 Feb 2026) the week was inferred from the run of consecutive weekly declines Drewry reported. Days in between are interpolated.

## 2. Simulated market vs reality

30 simulated years (different seeds) compared with the real FY 2025-26 path, measured the same way on game days:

| Measure | Simulated – median (10th–90th percentile) | Real FY 2025-26 |
|---|---|---|
| USD/INR annualised volatility | 5.0 % (4.8 – 5.3) | 4.8 % on game days (5.0 % on US trading days) |
| EUR/INR annualised volatility | 7.8 % (7.3 – 8.5) | 7.6 % (8.0 %) |
| USD/INR change over the year | +3.7 % (+2.0 – +5.8) | +9.8 % |
| EUR/INR change over the year | +4.7 % (+2.2 – +8.3) | +17.1 % |
| Container freight, weekly s.d. | 7.0 % (6.3 – 7.9) | 5.8 % sampled weekly from the interpolated index; 7.6 % between published weekly values |
| Freight low / high vs April | 0.79× / 1.30× | 0.76× / 1.61× (June 2025 surge after the US tariff pause) |
| Domestic brass-core price change over the year | +8.8 % (−1.4 – +25.6) | +16.5 % (copper +29 % Mar→Mar) |
| Domestic enclosure price change | +2.3 % (−3.5 – +11.4) | +6.4 % |

The simulated drift is set to the **10-year average** depreciation of the rupee (Mar 2016 → Mar 2026: 3.3 % a year against the dollar, 3.7 % against the euro; FRED monthly averages). FY 2025-26 was an unusually weak year for the rupee, which is why the real change is above the simulated range. Teachers who want that experience can use the replay mode.

## 3. Business results vs Indian benchmarks

Year averages from bot players (three seeds each in the simulated market, plus the replay):

| Measure | Domestic-sourcing player | Import + hedging player | Real benchmark |
|---|---|---|---|
| EBITDA margin | 15.4 – 16.2 % (19.7 % in the replay) | 21.4 – 22.1 % (23.7 %) | 13.9 % – operating profit margin of listed private manufacturing companies, FY 2025-26 (RBI) |
| Purchased materials / sales | 45 – 46 % | 38 – 39 % | 57.6 % raw materials / sales, all listed manufacturing (RBI) |
| Cash conversion cycle | 38 – 40 days | 70 – 75 days | ≈ 48 days, listed companies FY24 (CMIE) |
| Receivable days | 57 – 58 | 58 – 60 | – |
| Inventory days | 19 – 20 | 27 – 30 | WIP cycle alone 14.2 days, FY25 (CMIE) |
| Invoices blocked at three-way match | 6 – 12 % | 0 – 2 % | – |

Lead times (order to goods receipt) were compared with published transit times: China → Nhava Sheva 12–18 days direct (DP World), Europe → India roughly 20–24 days via Suez in typical carrier schedules (Felixstowe → Nhava Sheva is listed at 32 days, reflecting routing round the Cape), and seaport import release ≈ 79 hours (National Time Release Study 2025; Nhava Sheva 72 h 50 min).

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

## 5. Assumptions (judgement, not data)

* **Metal share of part prices:** 45 % for a CNC brass core (brass = 62 % copper, 38 % zinc), 30 % for a die-cast aluminium enclosure. The rest is machining, casting, finishing and margin.
* **Europe → India freight** moves at 40 % of the China → India index. No public weekly index exists for this lane; Drewry's Rotterdam → Shanghai backhaul rate stayed between $457 and $481 per 40ft through 2025.
* **Replay applies relative moves:** the game opens at today's levels (₹93.9/$, repo 5.50 %), and real day-by-day percentage changes are applied to them. The repo rate therefore falls from 5.50 % to 4.50 % in the replay year, the same 100 bps as in reality.
* **Calendar mapping:** game day 1 (1 Apr 2027) = 1 Apr 2025. Weekends and holidays carry the last rate forward.
* **Scripted market events are switched off in the replay:** RBI FX intervention, Red Sea, brass price jump, ECB, freight easing, rupee rally, RBI hike and year-end dollar demand. Operational events (quality, strikes, demand, insolvency, budget duty change) still happen.

## 6. Open points

* **Imports are clearly more profitable than domestic sourcing** (EBITDA about 6 points higher) despite longer lead times, advances and FX risk. This matches common experience for Chinese electronics. It is less realistic for brass parts: Rotterdam brass cores land about 15–20 % below the Pune price, whereas India is itself a low-cost brass-parts hub (Jamnagar). Raising Rotterdam's brass price would make domestic sourcing of valve parts the natural choice. This is a game-design decision for the course, so it has not been changed.
* **Materials are 45 % of sales** against 57.6 % for all listed manufacturing. That average includes high-material industries (petroleum, metals). Engineering firms vary widely, so this has been left as it is.
* **Inventory days are low** (about 20) because domestic suppliers deliver in 4–6 days and good players hold little stock. This is a player choice rather than a calibration error.

## Sources

* FRED, Federal Reserve Bank of St. Louis – DEXINUS, DEXUSEU, EXINUS, EXUSEU, PCOPPUSDM, PALUMUSDM, PZINCUSDM: https://fred.stlouisfed.org/series/DEXINUS (other series at the same address with their IDs)
* Drewry World Container Index: https://www.drewry.co.uk/supply-chain-advisors/supply-chain-expertise/world-container-index-assessed-by-drewry – weekly values as reported by Drewry and republished by Hellenic Shipping News, Daily Cargo News, gCaptain, India Shipping News and Inside Logistics.
* RBI Annual Report 2025-26, Monetary Policy Operations: https://rbi.org.in/scripts/AnnualReportPublications.aspx?Id=1463
* RBI MPC resolution, February 2026: https://www.rbi.org.in/scripts/FS_PressRelease.aspx?prid=62169
* RBI, Performance of Private Corporate Business Sector during 2025-26: https://rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=63008
* Business Standard / CMIE, working-capital cycle: https://www.business-standard.com/amp/industry/news/working-capital-cycle-shortest-in-25-years-at-47-8-days-shows-data-124090400004_1.html
* CBIC National Time Release Study 2025: https://ddindia.co.in/2025/06/union-finance-minister-releases-fifth-edition-of-national-time-release-study-ntrs-2025/ ; port-level figures: https://www.cogoport.com/da-DK/blogs/managing-lead-times-asia-to-india-imports
* DP World, China → India transit times: https://www.dpworld.com/en/freight-routes/china-to-india

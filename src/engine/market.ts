// ─────────────────────────────────────────────────────────────
// External markets: exchange rates, container freight, metal prices
// and RBI rate decisions. Two modes:
//   SIM      – random paths from the seed, calibrated to real data
//   HISTORY  – the real FY 2025-26 market replayed day by day
// ─────────────────────────────────────────────────────────────
import { dayOfMonth } from '../data/calendar';
import { FX_DAILY, FX_MONTHLY, fxOnDay, historyDate, historyDay, HISTORY_YEAR, METALS_MONTHLY, prevMonthKey, REPO_DECISIONS, wciOnDay } from '../data/history';
import { FREIGHT_DAILY_VOL, FREIGHT_REVERSION, FX_DRIFT, FX_OPEN, FX_VOL, MATERIAL_IDS, MATERIALS, METAL_LINK, METALS_MONTHLY_VOL, METALS_OPEN } from '../data/masterData';
import { addNews } from './ops';
import type { Rng } from './rng';
import type { Currency, FxCurrency, LaneId, MarketMode, MaterialId, MetalId, SimState } from './types';

const r4 = (x: number) => Math.round(x * 10000) / 10000;
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthLabel = (key: string) => `${MONTHS_SHORT[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;

/** Elasticity of the Europe→India lane to the China→India index (no public weekly index exists for it) */
export const EU_LANE_ELASTICITY = 0.4;

const metalsBase = (mode: MarketMode) => (mode === 'HISTORY' ? { ...METALS_MONTHLY['2025-03'] } : { ...METALS_OPEN });

export function initialMarketFields(mode: MarketMode) {
  const metalFactor = Object.fromEntries(MATERIAL_IDS.map((m) => [m, { INR: 1, USD: 1, EUR: 1 }])) as Record<MaterialId, Record<Currency, number>>;
  return {
    freightIndex: { EU_IN: 1, CN_IN: 1, DOM: 1 } as Record<LaneId, number>,
    freightRef: 1,
    metals: metalsBase(mode),
    metalsMonth: mode === 'HISTORY' ? '2025-03' : 'start',
    metalFactor,
  };
}

// ── FX ──────────────────────────────────────────────────────
export function stepFx(s: SimState, rng: Rng) {
  if (s.marketMode === 'HISTORY') {
    const o = fxOnDay(s.day);
    s.fx.USD = r4(FX_OPEN.USD * (o.usdinr / FX_DAILY[0].usdinr));
    s.fx.EUR = r4(FX_OPEN.EUR * (o.eurinr / FX_DAILY[0].eurinr));
    s.fxAnchor = { ...s.fx };
    return;
  }
  for (const c of ['USD', 'EUR'] as FxCurrency[]) {
    s.fxAnchor[c] *= Math.exp(FX_DRIFT[c]);
    const rev = -0.015 * Math.log(s.fx[c] / s.fxAnchor[c]);
    s.fx[c] = r4(s.fx[c] * Math.exp(rev + FX_VOL[c] * rng.normal()));
  }
}

// ── Container freight ───────────────────────────────────────
export function stepFreight(s: SimState, rng: Rng) {
  const f = s.market.freightIndex;
  if (s.marketMode === 'HISTORY') {
    const cn = wciOnDay(s.day);
    f.CN_IN = r4(cn);
    f.EU_IN = r4(Math.pow(cn, EU_LANE_ELASTICITY));
  } else {
    // mean-reverting log index; the Europe lane shares 40 % of the China lane's shock
    const z = rng.normal();
    const zEu = EU_LANE_ELASTICITY * z + Math.sqrt(1 - EU_LANE_ELASTICITY ** 2) * rng.normal();
    f.CN_IN = r4(Math.exp(Math.log(f.CN_IN) * (1 - FREIGHT_REVERSION) + FREIGHT_DAILY_VOL.CN_IN * z));
    f.EU_IN = r4(Math.exp(Math.log(f.EU_IN) * (1 - FREIGHT_REVERSION) + FREIGHT_DAILY_VOL.EU_IN * zEu));
  }
  if (s.day % 7 === 0) {
    const chg = f.CN_IN / s.market.freightRef - 1;
    if (Math.abs(chg) >= 0.08)
      addNews(
        s,
        `Container freight China → India ${chg > 0 ? 'up' : 'down'} ${Math.abs(chg * 100).toFixed(0)} % this week – index ${f.CN_IN.toFixed(2)}× the April level`,
        'logistics',
        chg > 0 ? 'warning' : 'positive',
        s.marketMode === 'HISTORY' ? `Real Drewry World Container Index path, week of ${historyDate(s.day)}. Sea freight is part of the landed cost and of the customs value.` : 'Sea freight on new import orders moves with the index; it is also part of the customs value.',
      );
    s.market.freightRef = f.CN_IN;
  }
}

// ── Metal prices & monthly vendor price revision ─────────────
function metalIndex(metals: Record<MetalId, number>, base: Record<MetalId, number>, mix: Partial<Record<MetalId, number>>) {
  let num = 0;
  let den = 0;
  for (const [m, w] of Object.entries(mix) as [MetalId, number][]) {
    num += w * metals[m];
    den += w * base[m];
  }
  return num / den;
}

/** On the 1st of each month vendors re-price metal-linked parts on last month's average metal price and exchange rate. */
export function reviseMetalPrices(s: SimState, rng: Rng) {
  if (dayOfMonth(s.day) !== 1 || s.day <= 1) return;
  let usdinr: number;
  let eurusd: number;
  let usdinr0: number;
  let eurusd0: number;
  let label: string;
  if (s.marketMode === 'HISTORY') {
    const key = prevMonthKey(s.day);
    const m = METALS_MONTHLY[key];
    const fx = FX_MONTHLY[key];
    if (!m || !fx) return;
    s.market.metals = { ...m };
    s.market.metalsMonth = key;
    usdinr = fx.usdinr;
    eurusd = fx.eurusd;
    usdinr0 = FX_MONTHLY['2025-03'].usdinr;
    eurusd0 = FX_MONTHLY['2025-03'].eurusd;
    label = `${monthLabel(key)} average`;
  } else {
    for (const k of ['cu', 'al', 'zn'] as MetalId[]) s.market.metals[k] = Math.round(s.market.metals[k] * Math.exp(METALS_MONTHLY_VOL[k] * rng.normal()));
    s.market.metalsMonth = 'prev';
    usdinr = s.fx.USD;
    eurusd = s.fx.EUR / s.fx.USD;
    usdinr0 = FX_OPEN.USD;
    eurusd0 = FX_OPEN.EUR / FX_OPEN.USD;
    label = 'last month';
  }
  const base = metalsBase(s.marketMode);
  const moves: string[] = [];
  for (const mat of Object.keys(METAL_LINK) as MaterialId[]) {
    const link = METAL_LINK[mat]!;
    const idxUSD = metalIndex(s.market.metals, base, link.mix);
    const inCur: Record<Currency, number> = { USD: idxUSD, INR: idxUSD * (usdinr / usdinr0), EUR: idxUSD * (eurusd0 / eurusd) };
    const before = s.market.metalFactor[mat].INR;
    for (const c of ['INR', 'USD', 'EUR'] as Currency[]) s.market.metalFactor[mat][c] = r4(1 + link.share * (inCur[c] - 1));
    const chg = s.market.metalFactor[mat].INR / before - 1;
    if (Math.abs(chg) >= 0.005) moves.push(`${MATERIALS[mat].name} ${chg > 0 ? '+' : ''}${(chg * 100).toFixed(1)} %`);
  }
  const mt = s.market.metals;
  if (moves.length)
    addNews(
      s,
      `Monthly metal-linked price revision: ${moves.join(', ')} (domestic list prices)`,
      'cost',
      moves.some((x) => x.includes('+')) ? 'warning' : 'positive',
      `Copper $${mt.cu.toLocaleString('en-IN')}/t, zinc $${mt.zn.toLocaleString('en-IN')}/t, aluminium $${mt.al.toLocaleString('en-IN')}/t (${label}${s.marketMode === 'HISTORY' ? ', IMF/LME' : ''}). New purchase orders use the new prices; open orders keep the PO price, but domestic vendors bill their current list price – watch MIRO for price blocks.`,
    );
}

// ── RBI decisions (history mode) ────────────────────────────
export function historyRateDecisions(s: SimState) {
  if (s.marketMode !== 'HISTORY') return;
  for (const d of REPO_DECISIONS) {
    if (historyDay(d.date) !== s.day) continue;
    s.market.repoRate = r4(s.market.repoRate + d.delta);
    s.market.bankRate = r4(s.market.bankRate + d.delta);
    s.market.odRate = r4(s.market.odRate + d.delta);
    addNews(s, `${d.label}: repo ${(s.market.repoRate * 100).toFixed(2)} %, your cash-credit rate ${(s.market.odRate * 100).toFixed(2)} %`, 'credit', 'positive', `The cash credit is linked to the repo rate (EBLR), so interest changes at once. The MSMED Act rate (3× Bank Rate) also moves – now ${(s.market.bankRate * 3 * 100).toFixed(2)} %.`);
  }
}

export const marketLabel = (mode: MarketMode) => (mode === 'HISTORY' ? `Real market replay · ${HISTORY_YEAR}` : 'Simulated market');

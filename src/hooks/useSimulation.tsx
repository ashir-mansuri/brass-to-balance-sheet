// React glue: reducer + game clock + localStorage autosave + context.
import { createContext, useContext, useEffect, useReducer, useRef, useState, type Dispatch, type ReactNode } from 'react';
import { reducer, type Action } from '../engine/actions';
import { createInitialState, migrateState } from '../engine/initialState';
import type { MarketMode, SimState } from '../engine/types';

const STORAGE_KEY = 'malabar-erp-sim-v1';

export const SPEEDS = [
  { id: 1, label: '1×', ms: 1400 },
  { id: 2, label: '2×', ms: 700 },
  { id: 4, label: '4×', ms: 320 },
  { id: 8, label: '8×', ms: 140 },
];

function seedFromUrl(): number | null {
  try {
    const v = new URLSearchParams(window.location.search).get('seed');
    const n = v ? parseInt(v, 10) : NaN;

    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/** ?market=real (or history) replays the real FY 2025-26 market */
function marketFromUrl(): MarketMode | null {
  try {
    const v = new URLSearchParams(window.location.search).get('market');

    if (!v) return null;

    return ['real', 'history', 'replay'].includes(v.toLowerCase()) ? 'HISTORY' : 'SIM';
  } catch {
    return null;
  }
}

function loadSaved(): SimState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) return null;
    // SAFETY: only this app writes the save (persist below); migrateState upgrades older versions and rejects unknown ones.
    const s = migrateState(JSON.parse(raw) as SimState);

    if (!s) return null;

    if (s.stats && s.stats.minCash === null) s.stats.minCash = Number.POSITIVE_INFINITY; // JSON turns Infinity into null

    return s;
  } catch {
    return null;
  }
}

/** last state written, so closing a tab with nothing new cannot overwrite a newer save from another tab */
let written: SimState | null = null;

function save(s: SimState) {
  if (s === written) return;

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    written = s;
  } catch {
    /* storage full or unavailable – the game still works */
  }
}

function init(): SimState {
  const urlSeed = seedFromUrl();
  const urlMarket = marketFromUrl();
  const saved = loadSaved();

  if (saved && (urlSeed === null || urlSeed === saved.seed) && (urlMarket === null || urlMarket === saved.marketMode)) return saved;

  return createInitialState(urlSeed ?? 2027, urlMarket ?? 'SIM');
}

export interface SimController {
  state: SimState;
  dispatch: Dispatch<Action>;
  running: boolean;
  setRunning: (v: boolean) => void;
  speed: number;
  setSpeed: (v: number) => void;
}

export function useSimulationController(): SimController {
  const [state, dispatch] = useReducer(reducer, undefined, init);
  const [running, setRunningRaw] = useState(false);
  const [speed, setSpeed] = useState(1);
  const tokenRef = useRef(state.pauseToken);

  const setRunning = (v: boolean) => {
    if (v && (state.finished || state.pendingDebrief !== null || state.closing)) return;
    setRunningRaw(v);
  };

  // game clock
  useEffect(() => {
    if (!running) return;
    const ms = SPEEDS.find((x) => x.id === speed)?.ms ?? 1400;
    const id = window.setInterval(() => dispatch({ type: 'TICK' }), ms);

    return () => window.clearInterval(id);
  }, [running, speed]);

  // auto-pause on major events, quarter close and year end
  useEffect(() => {
    if (state.pauseToken !== tokenRef.current) {
      tokenRef.current = state.pauseToken;
      setRunningRaw(false);
    }
  }, [state.pauseToken]);
  useEffect(() => {
    if (state.finished || state.pendingDebrief !== null || state.closing) setRunningRaw(false);
  }, [state.finished, state.pendingDebrief, state.closing]);

  // autosave shortly after a change. A fast clock keeps restarting that timer and closing the tab cancels it,
  // so also save every 2.5 s and when the tab is hidden or closed (save skips a state it has already written)
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    const id = window.setTimeout(() => save(state), 250);

    return () => window.clearTimeout(id);
  }, [state]);
  useEffect(() => {
    const flush = () => save(latest.current);
    const id = window.setInterval(flush, 2500);
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('pagehide', flush);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('pagehide', flush);
    };
  }, []);

  // toasts disappear on their own
  useEffect(() => {
    if (!state.toast) return;
    const id = window.setTimeout(() => dispatch({ type: 'CLEAR_TOAST' }), state.toast.tone === 'error' ? 6000 : 4000);

    return () => window.clearTimeout(id);
  }, [state.toast]);

  return { state, dispatch, running, setRunning, speed, setSpeed };
}

const SimContext = createContext<SimController | null>(null);

export function SimProvider({ value, children }: { value: SimController; children: ReactNode }) {
  return <SimContext.Provider value={value}>{children}</SimContext.Provider>;
}

export function useSim(): SimController {
  const ctx = useContext(SimContext);

  if (!ctx) throw new Error('useSim must be used inside <SimProvider>');

  return ctx;
}

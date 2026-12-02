// Display preferences (appearance and presenter mode). Kept apart from the game state,
// so they never change a saved game or the session report.
import { useSyncExternalStore } from 'react';

export type Appearance = 'light' | 'dark' | 'auto';
export interface Prefs {
  appearance: Appearance;
  presenter: boolean;
}

const KEY = 'malabar-erp-ui-prefs';
const DEFAULTS: Prefs = { appearance: 'light', presenter: false };

function load(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const p = JSON.parse(raw) as Partial<Prefs>;
    return {
      appearance: p.appearance === 'dark' || p.appearance === 'auto' ? p.appearance : 'light',
      presenter: !!p.presenter,
    };
  } catch {
    return DEFAULTS;
  }
}

let current: Prefs = load();
const listeners = new Set<() => void>();
const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export function isDark(p: Prefs = current): boolean {
  return p.appearance === 'dark' || (p.appearance === 'auto' && !!media?.matches);
}

/** Put the classes on <html>; called once before the first render and after each change */
export function applyPrefs(p: Prefs = current) {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  el.classList.toggle('dark', isDark(p));
  el.classList.toggle('presenter', p.presenter);
}

export function setPrefs(patch: Partial<Prefs>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* private mode – keep the setting for this visit only */
  }
  applyPrefs();
  listeners.forEach((l) => l());
}

media?.addEventListener?.('change', () => {
  if (current.appearance !== 'auto') return;
  applyPrefs();
  listeners.forEach((l) => l());
});

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function usePrefs(): Prefs & { dark: boolean } {
  const p = useSyncExternalStore(subscribe, () => current, () => DEFAULTS);
  return { ...p, dark: isDark(p) };
}

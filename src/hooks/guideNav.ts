// Lets the guide open a module on a given tab and highlight a control.
// Workspaces read pending tab requests on mount and listen for new ones.
import { useEffect, useRef } from 'react';
import type { ModuleId } from '../engine/types';

export interface NavRequest {
  module: ModuleId;
  tab?: string;
  target?: string;
}

let pending: NavRequest | null = null;
const listeners = new Set<(r: NavRequest) => void>();

export function requestNav(r: NavRequest) {
  pending = r;
  listeners.forEach((l) => l(r));
  if (r.target) pulse(r.target);
}

/** Initial tab for a workspace that is mounting now (consumes the pending request) */
export function takeTab<T extends string>(module: ModuleId, fallback: T): T {
  if (pending && pending.module === module && pending.tab) {
    const t = pending.tab as T;
    pending = { ...pending, tab: undefined };
    return t;
  }
  return fallback;
}

/** Switch tab when a request arrives while the workspace is already open */
export function useTabRequest(module: ModuleId, setTab: (t: string) => void) {
  const ref = useRef<(t: string) => void>(setTab);
  ref.current = setTab;
  useEffect(() => {
    const l = (r: NavRequest) => {
      if (r.module === module && r.tab) ref.current?.(r.tab);
    };
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, [module]);
}

/** Scroll to an element marked data-guide="…" and pulse a ring around it */
export function pulse(target: string, tries = 8) {
  if (typeof document === 'undefined') return;
  window.setTimeout(() => {
    const el = document.querySelector<HTMLElement>(`[data-guide="${target}"]`);
    if (!el) {
      if (tries > 0) pulse(target, tries - 1);
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('guide-pulse');
    void el.offsetWidth; // restart the animation
    el.classList.add('guide-pulse');
    window.setTimeout(() => el.classList.remove('guide-pulse'), 3600);
  }, 180);
}

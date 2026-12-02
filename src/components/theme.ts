// Malabar Coast palette shared by charts, module tiles and tabs.
import type { ModuleId } from '../engine/types';

/** Chart series: teal, coral, plum – validated for colour-blind separation and 3:1 contrast on white */
export const SERIES = ['#00939e', '#e8613f', '#8b57c9'];

/** One colour per module – used for its icon, tab underline and dashboard tile */
export const MODULE_COLOR: Record<ModuleId, string> = {
  overview: '#0b4f5c',
  fico: '#0e7c86',
  mm: '#b7862a',
  pp: '#e5674f',
  sd: '#7a4eab',
  fx: '#2f6fb0',
  log: '#5b6b7a',
};
export const MODULE_SOFT: Record<ModuleId, string> = {
  overview: '#e2f1f1',
  fico: '#e2f1f1',
  mm: '#f8edd6',
  pp: '#fde9e4',
  sd: '#efe7f8',
  fx: '#e4eef8',
  log: '#eceff2',
};

/** Board-score rings (profit · service · cash) */
export const RING = { profit: '#c9932b', service: '#00939e', cash: '#8b57c9' };

/** Chart inks follow the light/dark appearance through CSS variables (use them in style, not attributes) */
export const CHART_INK = { grid: 'var(--chart-grid)', zero: 'var(--chart-zero)', axis: 'var(--color-muted)', label: 'var(--color-ink)' };

/** Apple blue – reserved for the Play button */
export const APPLE_BLUE = '#0071e3';

// Fiori Horizon-style palette shared by charts, app icons and tiles.
import type { ModuleId } from '../engine/types';
import { recordOf } from '../lib/ids';

/** Chart series: blue, gold, purple – validated for colour-blind separation and 3:1 contrast on light and dark cards */
export const SERIES = ['#168eff', '#c87b00', '#b04fff'];

/** App icon colour per area, drawn on a tile of the matching MODULE_SOFT shade (Fiori avatar style).
 *  CSS variables, so light and dark appearance each get their own steps (see index.css). */
const IDS: ModuleId[] = ['overview', 'fico', 'mm', 'pp', 'sd', 'fx', 'log'];
export const MODULE_COLOR = recordOf(IDS, (m) => `var(--mod-${m})`);
export const MODULE_SOFT = recordOf(IDS, (m) => `var(--mod-${m}-soft)`);

/** Chart inks follow the light/dark appearance through CSS variables (use them in style, not attributes) */
export const CHART_INK = { grid: 'var(--chart-grid)', zero: 'var(--chart-zero)', axis: 'var(--color-muted)', label: 'var(--color-ink)' };

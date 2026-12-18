// Fiori Horizon-style palette shared by the charts.

/** Chart series: blue, gold, purple – validated for colour-blind separation and 3:1 contrast on light and dark cards */
export const SERIES = ['#168eff', '#c87b00', '#b04fff'];

/** Accent blue for the floating control pill (Play button and quarter progress bar) */
export const APPLE_BLUE = '#0071e3';

/** Chart inks follow the light/dark appearance through CSS variables (use them in style, not attributes) */
export const CHART_INK = { grid: 'var(--chart-grid)', zero: 'var(--chart-zero)', axis: 'var(--color-muted)', label: 'var(--color-ink)' };

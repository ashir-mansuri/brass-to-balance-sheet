// Fiori Horizon-style palette shared by the charts.

/** Chart series: blue, gold, purple – validated for colour-blind separation and 3:1 contrast on light and dark cards */
export const SERIES = ['#168eff', '#c87b00', '#b04fff'];

/** Chart inks follow the light/dark appearance through CSS variables (use them in style, not attributes) */
export const CHART_INK = { grid: 'var(--chart-grid)', zero: 'var(--chart-zero)', axis: 'var(--color-muted)', label: 'var(--color-ink)' };

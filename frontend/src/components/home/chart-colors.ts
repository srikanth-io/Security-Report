// Colours stay CSS variables, so a chart follows the theme by itself.
//
// Charts use one ordered grey ramp (--chart-*, globals.css), strongest for
// Critical in both themes. Low sits close to the card, so every chart keeps
// its legend with names and counts, and slices are separated by a gap.
export const SEVERITY_TOKENS = {
  Critical: '--chart-crit',
  High: '--chart-high',
  Medium: '--chart-med',
  Low: '--chart-low',
} as const;

export type ChartSeverity = keyof typeof SEVERITY_TOKENS;

const token = (name: string) => `rgb(var(${name}))`;

export const SEVERITY_COLORS: Record<ChartSeverity, string> = {
  Critical: token(SEVERITY_TOKENS.Critical),
  High: token(SEVERITY_TOKENS.High),
  Medium: token(SEVERITY_TOKENS.Medium),
  Low: token(SEVERITY_TOKENS.Low),
};

/** Theme-aware config for ChartContainer (CSS variables for HTML elements). */
export const SEVERITY_CHART_CONFIG = {
  Critical: { label: 'Critical', color: 'rgb(var(--chart-crit))' },
  High: { label: 'High', color: 'rgb(var(--chart-high))' },
  Medium: { label: 'Medium', color: 'rgb(var(--chart-med))' },
  Low: { label: 'Low', color: 'rgb(var(--chart-low))' },
};

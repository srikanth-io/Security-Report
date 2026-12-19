// SVG fill/stroke attributes cannot resolve CSS variables, so the severity
// colours are read from the document at render time and passed as rgb().
export const SEVERITY_TOKENS = {
  Critical: '--c-crit',
  High: '--c-high',
  Medium: '--c-med',
  Low: '--c-low',
} as const;

export type ChartSeverity = keyof typeof SEVERITY_TOKENS;

export function readToken(name: string, fallback: string): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return raw ? `rgb(${raw})` : fallback;
}

export function severityColors(): Record<ChartSeverity, string> {
  return {
    Critical: readToken(SEVERITY_TOKENS.Critical, '#B3123A'),
    High: readToken(SEVERITY_TOKENS.High, '#A14400'),
    Medium: readToken(SEVERITY_TOKENS.Medium, '#7A5E00'),
    Low: readToken(SEVERITY_TOKENS.Low, '#4A5361'),
  };
}

/** Theme-aware config for ChartContainer (CSS variables for HTML elements). */
export const SEVERITY_CHART_CONFIG = {
  Critical: { label: 'Critical', color: 'rgb(var(--c-crit))' },
  High: { label: 'High', color: 'rgb(var(--c-high))' },
  Medium: { label: 'Medium', color: 'rgb(var(--c-med))' },
  Low: { label: 'Low', color: 'rgb(var(--c-low))' },
};

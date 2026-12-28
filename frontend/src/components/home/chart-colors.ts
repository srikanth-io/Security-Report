import { useSyncExternalStore } from 'react';

// SVG fill/stroke attributes cannot resolve CSS variables, so the severity
// colours are read from the document at render time and passed as rgb().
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

export function readToken(name: string, fallback: string): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return raw ? `rgb(${raw})` : fallback;
}

export function severityColors(): Record<ChartSeverity, string> {
  return {
    Critical: readToken(SEVERITY_TOKENS.Critical, '#121212'),
    High: readToken(SEVERITY_TOKENS.High, '#5C5C5C'),
    Medium: readToken(SEVERITY_TOKENS.Medium, '#949494'),
    Low: readToken(SEVERITY_TOKENS.Low, '#C4C4C4'),
  };
}

// Re-render charts when the theme class on <html> changes, so colours read
// with readToken() follow light/dark instead of keeping the old theme's.
function subscribeTheme(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => obs.disconnect();
}
const isDark = () => document.documentElement.classList.contains('dark');

/** Current theme as seen by the DOM; use it in any chart that calls readToken(). */
export function useChartTheme(): 'light' | 'dark' {
  return useSyncExternalStore(subscribeTheme, isDark, () => false) ? 'dark' : 'light';
}

/** Theme-aware config for ChartContainer (CSS variables for HTML elements). */
export const SEVERITY_CHART_CONFIG = {
  Critical: { label: 'Critical', color: 'rgb(var(--chart-crit))' },
  High: { label: 'High', color: 'rgb(var(--chart-high))' },
  Medium: { label: 'Medium', color: 'rgb(var(--chart-med))' },
  Low: { label: 'Low', color: 'rgb(var(--chart-low))' },
};

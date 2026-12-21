import { useSyncExternalStore } from 'react';

// SVG fill/stroke attributes cannot resolve CSS variables, so the severity
// colours are read from the document at render time and passed as rgb().
//
// Charts use their own --chart-* fills (globals.css), not the badge text
// tones: the badge tones are deliberately muted text colours and read as
// near-identical dark shades when used as large fills. The chart fills were
// checked with the dataviz palette validator (lightness band, chroma, colour-
// blind and normal-vision separation of adjacent slices) on the light card
// (#FFFFFF) and the dark card (#161616). Light Medium sits below 3:1 against
// the card, so every chart keeps its legend with names and counts.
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
    Critical: readToken(SEVERITY_TOKENS.Critical, '#C2185B'),
    High: readToken(SEVERITY_TOKENS.High, '#E0601A'),
    Medium: readToken(SEVERITY_TOKENS.Medium, '#D4A200'),
    Low: readToken(SEVERITY_TOKENS.Low, '#4F7CC4'),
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

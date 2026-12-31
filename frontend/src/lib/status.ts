import { ui } from '@security-report/content';
import type { Tone } from '../components/ui/badge';

// One map for severity and status: label + colour tone + order. Every badge,
// filter and sort in the app reads from here.
export const SEVERITY_ORDER = ['Critical', 'High', 'Medium', 'Low', 'Informational'] as const;
export type SeverityName = (typeof SEVERITY_ORDER)[number];

export const severityTone: Record<string, Tone> = {
  Critical: 'crit',
  High: 'high',
  Medium: 'med',
  Low: 'low',
  Informational: 'neutral',
};

export function severityLabel(severity: string): string {
  return (ui.common.severity as Record<string, string>)[severity] ?? severity;
}

export const statusTone: Record<string, Tone> = {
  Potential: 'med',
  Confirmed: 'high',
  'Not Confirmed': 'neutral',
  'Retest Required': 'low',
  'Retest Failed': 'crit',
  Closed: 'ok',
  'False Positive': 'neutral',
  Informational: 'neutral',
  'Risk Accepted': 'neutral',
  Reopened: 'pur',
};

export function statusLabel(status: string): string {
  return (ui.common.status as Record<string, unknown>)[status] as string ?? status;
}

/** Statuses that count towards severity totals. */
export const LIVE_STATUSES = ['Potential', 'Confirmed', 'Retest Required', 'Retest Failed'];
export const isLive = (status: string) => LIVE_STATUSES.includes(status);

export const testResultTone: Record<string, Tone> = {
  pass: 'ok',
  fail: 'crit',
  'not tested': 'neutral',
  'not-tested': 'neutral',
  'n/a': 'neutral',
};

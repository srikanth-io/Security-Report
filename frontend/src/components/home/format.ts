import { ui } from '@security-report/content';

const t = ui.home.time;
const DAY = 86_400_000;

/** Short relative time for lists: "Just now", "3 hours ago", "Last week". */
export function relativeTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return null;
  const diff = Date.now() - then;
  if (diff < 60_000) return t.justNow;
  if (diff < 3_600_000) return t.minutes(Math.floor(diff / 60_000));
  if (diff < DAY) return t.hours(Math.floor(diff / 3_600_000));
  const days = Math.floor(diff / DAY);
  if (days === 1) return t.yesterday;
  if (days < 7) return t.days(days);
  if (days < 14) return t.lastWeek;
  if (days < 30) return t.weeks(Math.floor(days / 7));
  if (days < 365) return t.months(Math.floor(days / 30));
  return new Date(iso).toLocaleDateString();
}

// Made once: building a formatter for every date is slow on long lists.
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** "24 Nov 2026" from a YYYY-MM-DD or ISO date. */
export function formatDate(value: string): string {
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(d.getTime())) return value;
  return dateFormat.format(d);
}

/** Display label for a stored option value; falls back to the raw value. */
export function optionLabel(group: keyof typeof ui.home.options, value: string): string {
  return (ui.home.options[group] as Record<string, string>)[value] ?? value;
}

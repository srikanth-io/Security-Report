/**
 * Count tokens in narrative text. The tester writes `{{live}}` and the report
 * prints the number, so a typed count can never disagree with the tables.
 */
export const COUNT_TOKENS = [
  'live',
  'critical',
  'high',
  'medium',
  'low',
  'informational',
  'closed',
  'retestFailed',
  'newFindings',
  'testCases',
] as const;
export type CountToken = (typeof COUNT_TOKENS)[number];
export type NarrativeCounts = Record<CountToken, number>;

const TOKEN = /\{\{\s*([A-Za-z]+)\s*\}\}/g;
const isToken = (s: string): s is CountToken => (COUNT_TOKENS as readonly string[]).includes(s);

/** Replaces every known token; an unknown one stays as typed (and gives a warning before issue). */
export function fillCountTokens(text: string, counts: NarrativeCounts): string {
  return text.replace(TOKEN, (raw, name: string) => (isToken(name) ? String(counts[name]) : raw));
}

/** Names inside {{…}} that are not count tokens. */
export function unknownCountTokens(text: string): string[] {
  return [...new Set([...text.matchAll(TOKEN)].map((m) => m[1]!).filter((n) => !isToken(n)))];
}

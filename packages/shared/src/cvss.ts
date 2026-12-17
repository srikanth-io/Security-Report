import type { Severity } from './enums';

// CVSS v3.1 — minimal, enough for the report spike.
// The real implementation lives here later; the renderer only needs score → severity.

export function severityFromScore(score: number): Severity {
  if (score >= 9.0) return 'Critical';
  if (score >= 7.0) return 'High';
  if (score >= 4.0) return 'Medium';
  if (score > 0.0) return 'Low';
  return 'Informational';
}

export function isValidVector(vector: string): boolean {
  return /^CVSS:3\.1\/AV:[NALP]\/AC:[LH]\/PR:[NLH]\/UI:[NR]\/S:[UC]\/C:[NLH]\/I:[NLH]\/A:[NLH]$/.test(
    vector,
  );
}

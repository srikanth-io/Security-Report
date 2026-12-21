import type { Severity } from './enums';
import { isValidVector4, scoreVector4 } from './cvss4';

// CVSS v3.1 — full calculator for base metrics. CVSS v4.0 lives in ./cvss4.ts;
// the vector prefix picks the version per finding, and the helpers below that
// take a vector string accept either.
// Reference: https://www.first.org/cvss/v3.1/specification-document
//
// A finding never stores its score — the vector is the input, and the score
// is derived at render time and whenever a snapshot is written. The tester
// changes the score by editing the vector.

export function severityFromScore(score: number): Severity {
  if (score >= 9.0) return 'Critical';
  if (score >= 7.0) return 'High';
  if (score >= 4.0) return 'Medium';
  if (score > 0.0) return 'Low';
  return 'Informational';
}

export type CvssVersion = '3.1' | '4.0';

/** Which CVSS version a vector is, or null when it is not a valid vector. */
export function cvssVersion(vector: string): CvssVersion | null {
  if (isValidVector31(vector)) return '3.1';
  if (isValidVector4(vector)) return '4.0';
  return null;
}

/** A valid CVSS 3.1 or 4.0 vector. */
export function isValidVector(vector: string): boolean {
  return cvssVersion(vector) !== null;
}

export function isValidVector31(vector: string): boolean {
  return typeof vector === 'string' && CVSS_VECTOR_RE.test(vector);
}

const CVSS_VECTOR_RE =
  /^CVSS:3\.1\/AV:[NALP]\/AC:[LH]\/PR:[NLH]\/UI:[NR]\/S:[UC]\/C:[NLH]\/I:[NLH]\/A:[NLH]$/;

export type AttackVector = 'N' | 'A' | 'L' | 'P';
export type AttackComplexity = 'L' | 'H';
export type PrivilegesRequired = 'N' | 'L' | 'H';
export type UserInteraction = 'N' | 'R';
export type Scope = 'U' | 'C';
export type ImpactLevel = 'N' | 'L' | 'H';

export interface CvssMetrics {
  AV: AttackVector;
  AC: AttackComplexity;
  PR: PrivilegesRequired;
  UI: UserInteraction;
  S: Scope;
  C: ImpactLevel;
  I: ImpactLevel;
  A: ImpactLevel;
}

// --------------------------------------------------------------- weight tables

const AV_W: Record<AttackVector, number> = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 };
const AC_W: Record<AttackComplexity, number> = { L: 0.77, H: 0.44 };
const UI_W: Record<UserInteraction, number> = { N: 0.85, R: 0.62 };
const CIA_W: Record<ImpactLevel, number> = { N: 0.0, L: 0.22, H: 0.56 };

// PR has two columns: one when Scope is Unchanged, one when Scope is Changed.
const PR_W: Record<Scope, Record<PrivilegesRequired, number>> = {
  U: { N: 0.85, L: 0.62, H: 0.27 },
  C: { N: 0.85, L: 0.68, H: 0.5 },
};

// --------------------------------------------------------------- parse / print

/**
 * Parse a CVSS 3.1 vector. Returns null when it does not match the shape.
 * The strict regex blocks typos ("AV:O") that would otherwise score as zero
 * and surprise the tester.
 */
export function parseVector(vector: string): CvssMetrics | null {
  if (!isValidVector31(vector)) return null;
  const parts = vector.slice('CVSS:3.1/'.length).split('/');
  const m: Partial<Record<string, string>> = {};
  for (const p of parts) {
    const [k, v] = p.split(':');
    m[k] = v;
  }
  return {
    AV: m.AV as AttackVector,
    AC: m.AC as AttackComplexity,
    PR: m.PR as PrivilegesRequired,
    UI: m.UI as UserInteraction,
    S: m.S as Scope,
    C: m.C as ImpactLevel,
    I: m.I as ImpactLevel,
    A: m.A as ImpactLevel,
  };
}

export function formatVector(m: CvssMetrics): string {
  return `CVSS:3.1/AV:${m.AV}/AC:${m.AC}/PR:${m.PR}/UI:${m.UI}/S:${m.S}/C:${m.C}/I:${m.I}/A:${m.A}`;
}

// --------------------------------------------------------------- scoring

/**
 * Score for a CVSS vector, 0.0 – 10.0. A 3.1 vector is rounded up to one
 * decimal place as its spec requires; a 4.0 vector is scored by the FIRST
 * reference calculator.
 */
export function scoreVector(vectorOrMetrics: string | CvssMetrics): number {
  if (typeof vectorOrMetrics === 'string' && vectorOrMetrics.startsWith('CVSS:4.0/')) {
    return scoreVector4(vectorOrMetrics) ?? 0;
  }
  const m =
    typeof vectorOrMetrics === 'string'
      ? parseVector(vectorOrMetrics)
      : vectorOrMetrics;
  if (!m) return 0;

  const iscBase =
    1 - (1 - CIA_W[m.C]) * (1 - CIA_W[m.I]) * (1 - CIA_W[m.A]);

  const impact =
    m.S === 'U'
      ? 6.42 * iscBase
      : 7.52 * (iscBase - 0.029) - 3.25 * Math.pow(iscBase - 0.02, 15);

  if (impact <= 0) return 0.0;

  const exploitability = 8.22 * AV_W[m.AV] * AC_W[m.AC] * PR_W[m.S][m.PR] * UI_W[m.UI];

  const raw =
    m.S === 'U'
      ? Math.min(impact + exploitability, 10)
      : Math.min(1.08 * (impact + exploitability), 10);

  return roundUp(raw);
}

/**
 * The CVSS 3.1 "roundup" function: round up to one decimal, where any value
 * with more precision than one decimal rounds to the next tenth.
 * roundup(4.00) = 4.0, roundup(4.02) = 4.1, roundup(4.10) = 4.1.
 */
function roundUp(input: number): number {
  const scaled = Math.round(input * 100000);
  if (scaled % 10000 === 0) return scaled / 100000;
  return (Math.floor(scaled / 10000) + 1) / 10;
}

/** Score and severity in one call. */
export function scoreAndSeverity(
  vectorOrMetrics: string | CvssMetrics,
): { score: number; severity: Severity } {
  const score = scoreVector(vectorOrMetrics);
  return { score, severity: severityFromScore(score) };
}

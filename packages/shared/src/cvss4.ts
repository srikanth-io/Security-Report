// CVSS v4.0 — typed wrapper around the vendored FIRST reference calculator
// (./cvss4.vendor.ts). Each finding picks its own version through its vector
// string: "CVSS:3.1/..." scores with ./cvss.ts, "CVSS:4.0/..." with this.
// As with 3.1, the score is never stored on its own: it is derived from the
// vector whenever it is needed.
import { CVSS40, Vector } from './cvss4.vendor';

export const CVSS4_PREFIX = 'CVSS:4.0';

/** Base metrics, in spec order, with their allowed values. */
export const CVSS4_BASE_METRICS = {
  AV: ['N', 'A', 'L', 'P'],
  AC: ['L', 'H'],
  AT: ['N', 'P'],
  PR: ['N', 'L', 'H'],
  UI: ['N', 'P', 'A'],
  VC: ['N', 'L', 'H'],
  VI: ['N', 'L', 'H'],
  VA: ['N', 'L', 'H'],
  SC: ['N', 'L', 'H'],
  SI: ['N', 'L', 'H'],
  SA: ['N', 'L', 'H'],
} as const;

export type Cvss4Key = keyof typeof CVSS4_BASE_METRICS;
export type Cvss4Metrics = { [K in Cvss4Key]: (typeof CVSS4_BASE_METRICS)[K][number] };

const BASE_KEYS = Object.keys(CVSS4_BASE_METRICS) as Cvss4Key[];

/**
 * A full CVSS 4.0 vector: all eleven base metrics in order, optionally
 * followed by threat, environmental and supplemental metrics, exactly as the
 * FIRST reference validates it.
 */
export function isValidVector4(vector: string): boolean {
  if (typeof vector !== 'string' || vector.length > 400) return false;
  if (!vector.startsWith(`${CVSS4_PREFIX}/`)) return false;
  try {
    return new Vector().validateStringVector(vector) === true;
  } catch {
    return false;
  }
}

/** Score 0.0 – 10.0 for a CVSS 4.0 vector; null when the vector is invalid. */
export function scoreVector4(vector: string): number | null {
  if (!isValidVector4(vector)) return null;
  try {
    const score = (new CVSS40(vector) as unknown as { score: number }).score;
    return Number.isFinite(score) ? score : null;
  } catch {
    return null;
  }
}

/** The base metrics of a CVSS 4.0 vector, or null when it is invalid. */
export function parseVector4(vector: string): Cvss4Metrics | null {
  if (!isValidVector4(vector)) return null;
  const m: Record<string, string> = {};
  for (const part of vector.split('/').slice(1)) {
    const [k, v] = part.split(':');
    m[k] = v;
  }
  const out: Record<string, string> = {};
  for (const k of BASE_KEYS) out[k] = m[k];
  return out as Cvss4Metrics;
}

/**
 * The threat / environmental / supplemental part of a 4.0 vector (everything
 * after the base metrics), so editing a base metric keeps it.
 */
export function vectorExtras4(vector: string): string {
  if (!isValidVector4(vector)) return '';
  return vector
    .split('/')
    .slice(1)
    .filter((p) => !BASE_KEYS.includes(p.split(':')[0] as Cvss4Key))
    .map((p) => `/${p}`)
    .join('');
}

export function formatVector4(m: Cvss4Metrics, extras = ''): string {
  return CVSS4_PREFIX + BASE_KEYS.map((k) => `/${k}:${m[k]}`).join('') + extras;
}

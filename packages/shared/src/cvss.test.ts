// CVSS 3.1 test vectors — sourced from the FIRST CVSS 3.1 examples and a few
// edge cases that have burned real reports in the past.
// Run with `pnpm --filter @security-report/shared test`.

import { describe, it, expect } from 'vitest';
import {
  formatVector,
  isValidVector,
  parseVector,
  scoreAndSeverity,
  scoreVector,
  severityFromScore,
} from './cvss';

const EXAMPLES: Array<[string, number, string]> = [
  // [vector, expected score, expected severity]
  // CVE-2019-0708 "BlueKeep" — canonical 9.8 Critical, worst-case network RCE.
  ['CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', 9.8, 'Critical'],
  // Low-end leak via local privilege.
  ['CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:L/I:N/A:N', 3.3, 'Low'],
  // Scope change bumps to 10.0 ceiling.
  ['CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H', 10.0, 'Critical'],
  // All-impacts None → score 0.
  ['CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:N', 0.0, 'Informational'],
  // Physical, high complexity, requires UI — an "informational" neighbourhood.
  // Impact = 6.42 × 0.22 = 1.41; Exploitability ≈ 0.12; roundup → 1.6.
  ['CVSS:3.1/AV:P/AC:H/PR:H/UI:R/S:U/C:L/I:N/A:N', 1.6, 'Low'],
  // Medium web-app bug: network, user interaction, low impact across the board.
  ['CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:L/I:L/A:L', 6.3, 'Medium'],
  // High network DoS with low complexity but changed scope and high availability.
  ['CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:N/I:N/A:H', 7.7, 'High'],
];

describe('CVSS 3.1 scoreVector', () => {
  for (const [vector, score, sev] of EXAMPLES) {
    it(`${vector} → ${score} (${sev})`, () => {
      const { score: s, severity } = scoreAndSeverity(vector);
      expect(s).toBe(score);
      expect(severity).toBe(sev);
    });
  }

  it('returns 0 for a malformed vector', () => {
    expect(scoreVector('not a vector')).toBe(0);
    expect(scoreVector('CVSS:3.1/AV:X/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H')).toBe(0);
  });

  it('parseVector round-trips through formatVector', () => {
    const v = 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H';
    const m = parseVector(v);
    expect(m).not.toBeNull();
    expect(formatVector(m!)).toBe(v);
  });

  it('isValidVector rejects extra fields', () => {
    expect(
      isValidVector('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H/E:P'),
    ).toBe(false);
  });
});

describe('severityFromScore bands', () => {
  it('exact band boundaries', () => {
    expect(severityFromScore(9.0)).toBe('Critical');
    expect(severityFromScore(8.9)).toBe('High');
    expect(severityFromScore(7.0)).toBe('High');
    expect(severityFromScore(6.9)).toBe('Medium');
    expect(severityFromScore(4.0)).toBe('Medium');
    expect(severityFromScore(3.9)).toBe('Low');
    expect(severityFromScore(0.1)).toBe('Low');
    expect(severityFromScore(0.0)).toBe('Informational');
  });
});

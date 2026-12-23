import { describe, expect, it } from 'vitest';
import { fillCountTokens, unknownCountTokens, type NarrativeCounts } from './narrative-tokens';

const counts: NarrativeCounts = {
  live: 6, critical: 1, high: 2, medium: 0, low: 3, informational: 0, closed: 4, retestFailed: 1, newFindings: 2, testCases: 162,
};

describe('narrative count tokens', () => {
  it('fills known tokens, with or without spaces, every time they appear', () => {
    expect(fillCountTokens('{{live}} live, {{ critical }} critical; {{live}} again', counts)).toBe('6 live, 1 critical; 6 again');
    expect(fillCountTokens('{{medium}} medium', counts)).toBe('0 medium');
  });
  it('leaves unknown tokens and other braces alone', () => {
    expect(fillCountTokens('{{lives}} {live} {{7*7}}', counts)).toBe('{{lives}} {live} {{7*7}}');
    expect(unknownCountTokens('{{lives}} {{live}} {{lives}}')).toEqual(['lives']);
  });
});

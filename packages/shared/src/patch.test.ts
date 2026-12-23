import { describe, expect, it } from 'vitest';
import * as schemas from './schemas';

describe('update schemas', () => {
  const updates = Object.entries(schemas).filter(([name, s]) => name.startsWith('Update') && typeof (s as { parse?: unknown }).parse === 'function');

  it('finds the update schemas', () => expect(updates.length).toBeGreaterThan(8));

  it.each(updates)('%s adds nothing that was not sent', (_name, schema) => {
    expect((schema as { parse: (v: unknown) => unknown }).parse({})).toEqual({});
  });
});

import { describe, expect, it } from 'vitest';
import { fixtures } from '../../fixtures';

describe('fixtures', () => {
  it('id 不重复', () => {
    const ids = fixtures.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('覆盖 M1 验收的五种情况', () => {
    const ids = fixtures.map((f) => f.id);
    expect(ids).toEqual(
      expect.arrayContaining(['no-description', 'long-mixed', 'emoji', 'not-found', 'rate-limited']),
    );
  });
});

import { describe, expect, it } from 'vitest';
import { withoutRetired } from './retired';

describe('withoutRetired', () => {
  it('drops retired rows and keeps live, null and column-less rows', () => {
    const out = withoutRetired([{ n: 'a', retired: true }, { n: 'b', retired: false }, { n: 'c', retired: null }, { n: 'd' }]);
    expect(out.map((r) => r.n)).toEqual(['b', 'c', 'd']);
  });
  it('handles no rows', () => {
    expect(withoutRetired(null)).toEqual([]);
  });
});

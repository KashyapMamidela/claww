import { describe, expect, it } from 'vitest';
import { BANNER_HEIGHT, bannerOffset } from './bannerOffset';

describe('bannerOffset (v2 plan 3 fixes)', () => {
  it('pushes content down by the banner\'s height while it shows', () => {
    expect(bannerOffset({ offline: true, pending: 0 })).toBe(BANNER_HEIGHT);
    expect(bannerOffset({ offline: false, pending: 3 })).toBe(BANNER_HEIGHT);
  });
  it('adds nothing when no banner shows', () => {
    expect(bannerOffset({ offline: false, pending: 0 })).toBe(0);
  });
});

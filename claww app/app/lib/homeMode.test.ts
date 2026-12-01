import { describe, expect, it } from 'vitest';
import { homeMode } from './homeMode';

describe('homeMode (v2 plan 3 fixes: a failed fetch never means "no plan")', () => {
  it('shows the first-plan screen only when the server said there is no plan', () => {
    expect(homeMode({ loading: false, hasPlan: false, planUnknown: false })).toBe('empty');
  });
  it('a plan we could not load, with nothing saved, is "unknown", not "empty"', () => {
    expect(homeMode({ loading: false, hasPlan: false, planUnknown: true })).toBe('unknown');
  });
  it('a saved plan counts as a plan', () => {
    expect(homeMode({ loading: false, hasPlan: true, planUnknown: false })).toBe('plan');
  });
  it('loading wins', () => {
    expect(homeMode({ loading: true, hasPlan: false, planUnknown: true })).toBe('loading');
  });
});

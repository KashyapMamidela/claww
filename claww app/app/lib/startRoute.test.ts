import { describe, expect, it } from 'vitest';
import { startRoute } from './startRoute';

describe('startRoute (R79)', () => {
  it('goes to the app when the server says onboarding is done', () => {
    expect(startRoute({ fetched: true, cachedComplete: null })).toBe('app');
  });
  it('trusts the server over the saved flag when it answers', () => {
    expect(startRoute({ fetched: false, cachedComplete: true })).toBe('onboarding');
  });
  it('offline with a saved "done" flag goes to the app, never onboarding', () => {
    expect(startRoute({ fetched: null, cachedComplete: true })).toBe('app');
  });
  it('offline with nothing saved says there is no connection', () => {
    expect(startRoute({ fetched: null, cachedComplete: null })).toBe('offline');
    expect(startRoute({ fetched: null, cachedComplete: false })).toBe('offline');
  });
});

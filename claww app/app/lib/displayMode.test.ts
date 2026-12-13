import { describe, expect, it } from 'vitest';
import { defaultDisplayMode, resolveDisplayMode, withDisplayMode } from './displayMode';

describe('defaultDisplayMode', () => {
  it('is simple under 12 months, and when unknown', () => {
    expect(defaultDisplayMode(0)).toBe('simple');
    expect(defaultDisplayMode(11)).toBe('simple');
    expect(defaultDisplayMode(null)).toBe('simple');
    expect(defaultDisplayMode(undefined)).toBe('simple');
  });
  it('is detailed from 12 months', () => {
    expect(defaultDisplayMode(12)).toBe('detailed');
    expect(defaultDisplayMode(60)).toBe('detailed');
  });
});

describe('resolveDisplayMode', () => {
  it('a stored choice beats the default, both ways', () => {
    expect(resolveDisplayMode('detailed', 0)).toBe('detailed');
    expect(resolveDisplayMode('simple', 36)).toBe('simple');
  });
  it('ignores a bad stored value', () => {
    expect(resolveDisplayMode('fancy', 36)).toBe('detailed');
    expect(resolveDisplayMode(undefined, 3)).toBe('simple');
  });
});

describe('withDisplayMode', () => {
  it('keeps the other fields and sets the mode (what setMode persists)', () => {
    expect(withDisplayMode({ stepsGoal: 8000 }, 'detailed')).toEqual({ stepsGoal: 8000, displayMode: 'detailed' });
    expect(withDisplayMode(null, 'simple')).toEqual({ displayMode: 'simple' });
  });
  it('a saved choice then survives a later months change', () => {
    const saved = withDisplayMode({}, 'simple');
    expect(resolveDisplayMode(saved.displayMode, 24)).toBe('simple');
  });
});

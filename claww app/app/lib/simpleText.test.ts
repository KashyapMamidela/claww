import { describe, expect, it } from 'vitest';
import { plainReason, simpleDose } from './simpleText';

describe('plainReason', () => {
  it('drops the percentage and keeps the sentence', () => {
    expect(plainReason('Hit the target (100%), so the rep target goes to 9.')).toBe('Hit the target, so the rep target goes to 9.');
    expect(plainReason('Hit the target at the top of the range (92.5%).')).toBe('Hit the target at the top of the range.');
  });
  it('leaves a reason without one alone', () => {
    expect(plainReason('Same as last time')).toBe('Same as last time');
  });
});

describe('simpleDose', () => {
  it('shows sets × reps when today has one target, else the sets', () => {
    expect(simpleDose(4, 9)).toBe('4 × 9');
    expect(simpleDose(4, null)).toBe('4 sets');
    expect(simpleDose(1, undefined)).toBe('1 set');
  });
});

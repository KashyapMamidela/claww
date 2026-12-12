import { describe, expect, it } from 'vitest';
import { fatigueIntensity } from './fatigueIntensity';

describe('fatigueIntensity', () => {
  it('leaves recovered muscles unlit and lights tired ones', () => {
    expect(fatigueIntensity(100)).toBe(0);
    expect(fatigueIntensity(90)).toBeCloseTo(0.4, 1);
    expect(fatigueIntensity(70)).toBe(1);
    expect(fatigueIntensity(60)).toBe(1);
    expect(fatigueIntensity(20)).toBe(1);
  });
  it('the lowest score is the brightest', () => {
    expect(fatigueIntensity(90)).toBeGreaterThan(fatigueIntensity(93));
  });
});

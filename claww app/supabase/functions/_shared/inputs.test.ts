import { describe, expect, it } from 'vitest';
import { gate, pickFact, sleepConfidence, twoSignals, weightTrend, type Fact } from './inputs';

const fact = (source: Fact['source'], observedAt: string, value = 1): Fact => ({ key: 'k', value, source, observedAt, daysOfHistory: 1, confidence: 1 });

describe('inputs', () => {
  it('sleepConfidence: 5 of 7 nights is full, fewer scales', () => {
    expect(sleepConfidence(5)).toBe(1);
    expect(sleepConfidence(7)).toBe(1);
    expect(sleepConfidence(1)).toBeCloseTo(0.2);
    expect(sleepConfidence(0)).toBe(0);
  });
  it('gate: null or below the minimum is closed', () => {
    expect(gate(null, 0.6)).toBe(false);
    expect(gate({ ...fact('logged', '2026-12-01'), confidence: 0.59 }, 0.6)).toBe(false);
    expect(gate({ ...fact('logged', '2026-12-01'), confidence: 0.6 }, 0.6)).toBe(true);
  });
  it('pickFact prefers the higher source over a newer estimate, then the newest', () => {
    const logged = fact('logged', '2026-11-01', 7);
    const est = fact('estimate', '2026-12-01', 9);
    expect(pickFact([est, logged])?.value).toBe(7);
    expect(pickFact([fact('user', '2026-11-01', 1), fact('user', '2026-11-05', 2)])?.value).toBe(2);
    expect(pickFact([])).toBeNull();
  });
  it('weightTrend: null under 3 points, ignores a 5 kg typo, means the rest', () => {
    expect(weightTrend([{ at: '2026-12-01', kg: 70 }, { at: '2026-12-02', kg: 70 }])).toBeNull();
    const t = weightTrend([
      { at: '2026-12-01', kg: 70 },
      { at: '2026-12-02', kg: 75 },
      { at: '2026-12-03', kg: 71 },
      { at: '2026-12-04', kg: 70 },
    ]);
    expect(t?.value).toBeCloseTo(70.333, 2);
  });
  it('twoSignals: one name twice is not two; two names are; low confidence does not count', () => {
    const s = (name: 'short_sleep' | 'soreness', low = true, confidence = 1) => ({ name, low, confidence });
    expect(twoSignals([s('short_sleep'), s('short_sleep')])).toBe(false);
    expect(twoSignals([s('short_sleep'), s('soreness')])).toBe(true);
    expect(twoSignals([s('short_sleep'), s('soreness', true, 0.3)])).toBe(false);
    expect(twoSignals([s('short_sleep'), s('soreness', false)])).toBe(false);
  });
});

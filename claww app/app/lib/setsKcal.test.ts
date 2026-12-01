import { describe, expect, it } from 'vitest';
import { setsKcal } from './setsKcal';

const at = (min: number) => new Date(2026, 11, 1, 18, min).toISOString();
const set = (min: number, met: number | null = null) => ({ exercise_name: 'Bench Press', duration_minutes: null, completed_at: at(min), met });

describe('setsKcal (v2 plan 2: R62, one burned number)', () => {
  it('counts the first set as 60 s and each later set by the real gap, at 5 METs by default', () => {
    // 70 kg × 5 MET × (60 s + 120 s + 180 s) / 3600 s = 35 kcal
    expect(setsKcal([set(0), set(2), set(5)], 70)).toBe(35);
  });
  it('uses the catalog MET when there is one', () => {
    expect(setsKcal([set(0, 3)], 60)).toBe(3); // 60 × 3 × 60/3600
  });
  it('caps a long gap at 10 minutes (a paused session)', () => {
    expect(setsKcal([set(0), set(40)], 70)).toBe(64); // (60 + 600) s
  });
  it('gives the same number however it is called: a session is the same rows on Home and on the Done card', () => {
    const rows = [set(0), set(3), set(4)];
    expect(setsKcal(rows, 80)).toBe(setsKcal([...rows], 80));
  });
  it('falls back to 70 kg', () => expect(setsKcal([set(0)], null)).toBe(6));
});

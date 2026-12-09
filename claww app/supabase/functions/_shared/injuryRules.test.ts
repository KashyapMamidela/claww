import { describe, expect, it } from 'vitest';
import { activeInjuries, isExerciseAllowed, loadCeilingPatterns, painArea, parseInjuries } from './injuryRules';

describe('something hurts (plan 4)', () => {
  const today = '2026-12-10';
  it('painArea is a mild injury that lasts 14 days', () => {
    expect(painArea('knee', today)).toEqual({ part: 'knee', severity: 'mild', until: '2026-12-24' });
  });
  it('activeInjuries drops an entry after its until date and keeps ones without a date', () => {
    const list = [{ part: 'knee' as const, severity: 'mild' as const, until: '2026-12-24' }, { part: 'hip' as const, severity: 'moderate' as const }];
    expect(activeInjuries(list, '2026-12-24')).toHaveLength(2);
    expect(activeInjuries(list, '2026-12-25')).toEqual([{ part: 'hip', severity: 'moderate' }]);
  });
  it('a hurting knee removes knee-dominant exercises from swap candidates', () => {
    const inj = [painArea('knee', today)];
    expect(isExerciseAllowed({ name: 'Walking Lunge', movement_pattern: 'lunge' }, inj)).toBe(false);
    expect(isExerciseAllowed({ name: 'Leg Extension', movement_pattern: 'knee_extension' }, inj)).toBe(false);
    expect(isExerciseAllowed({ name: 'Bench Press', movement_pattern: 'horizontal_push' }, inj)).toBe(true);
  });
  it('a plain mild injury without a date still removes nothing for the knee', () => {
    expect(isExerciseAllowed({ name: 'Walking Lunge', movement_pattern: 'lunge' }, [{ part: 'knee', severity: 'mild' }])).toBe(true);
  });
  it('loadCeilingPatterns names every pattern that loads the area, squats included', () => {
    const p = loadCeilingPatterns([painArea('knee', today)]);
    expect(p.has('squat') && p.has('lunge') && p.has('knee_extension')).toBe(true);
  });
  it('parseInjuries keeps the until date', () => {
    expect(parseInjuries([{ part: 'knee', severity: 'mild', until: '2026-12-24' }])[0].until).toBe('2026-12-24');
  });
});

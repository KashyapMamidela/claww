import { describe, expect, it } from 'vitest';
import { stepStates } from './journey';

const ids = ['goal', 'place', 'days', 'minutes'];
describe('stepStates', () => {
  it('with nothing answered the first step is current and the rest wait', () => {
    expect(stepStates(ids, new Set(), null)).toEqual({ goal: 'current', place: 'upcoming', days: 'upcoming', minutes: 'upcoming' });
  });
  it('the first unanswered step is current, earlier ones are done', () => {
    expect(stepStates(ids, new Set(['goal', 'place']), null)).toEqual({ goal: 'done', place: 'done', days: 'current', minutes: 'upcoming' });
  });
  it('with everything answered no step is current', () => {
    const s = stepStates(ids, new Set(ids), null);
    expect(Object.values(s).every((v) => v === 'done')).toBe(true);
  });
  it('editing an earlier step opens only it and keeps the later answers', () => {
    expect(stepStates(ids, new Set(['goal', 'place', 'days']), 'place')).toEqual({ goal: 'done', place: 'current', days: 'done', minutes: 'upcoming' });
  });
  it('editing an id that is not in the list is ignored', () => {
    expect(stepStates(ids, new Set(['goal']), 'nope').place).toBe('current');
  });
});

import { knownWorkoutSteps, workoutStepIds } from './journey';
const prof = (o: Record<string, unknown> = {}) => ({ id: 'u', name: 'A', email: '', age: 20, gender: 'male', height: 175, weight: 68, goal: 'muscle_gain', experience_level: 'intermediate', equipment: 'gym', personalization_profile: { workoutDefaults: { daysPerWeek: 4, splitPreference: 'auto', intensity: 'hard' } }, notifications_enabled: true, notification_prompt_shown_at: null, rating_prompt_shown_at: null, training_months: 12, session_minutes: 60, injuries: [], ...o }) as never;
describe('workout setup journey', () => {
  it('a fresh profile asks everything, starting with the basics', () => {
    const ids = workoutStepIds(false);
    const s = stepStates(ids, knownWorkoutSteps(null), null);
    expect(s.basics).toBe('current');
    expect(ids.filter((i) => s[i] === 'current')).toEqual(['basics']);
  });
  it('a profile from onboarding leaves only the not-yet-known questions open', () => {
    const p = prof({ personalization_profile: { workoutDefaults: { daysPerWeek: 4 } }, session_minutes: null });
    const ids = workoutStepIds(false);
    const known = knownWorkoutSteps(p);
    expect(known.has('goal') && known.has('place') && known.has('days') && known.has('basics')).toBe(true);
    const s = stepStates(ids, known, null);
    const open = ids.filter((i) => s[i] !== 'done');
    expect(open).toEqual(['style', 'minutes', 'hard']);
    expect(s.style).toBe('current');
  });
  it('a fully answered profile has no current step', () => {
    const ids = workoutStepIds(false);
    const s = stepStates(ids, knownWorkoutSteps(prof()), null);
    expect(ids.every((i) => s[i] === 'done')).toBe(true);
  });
  it('a chosen training mode drops the style question', () => {
    expect(workoutStepIds(false, 'gym', true)).not.toContain('style');
    expect(workoutStepIds(false, 'gym', false)).toContain('style');
    expect(workoutStepIds(false, 'home', true)).toEqual(['basics', 'goal', 'place', 'equipment', 'days', 'experience', 'minutes', 'hard', 'hurts']);
  });
  it('onboarding skips the questions it just asked', () => {
    expect(workoutStepIds(true)).toEqual(['basics', 'experience', 'minutes', 'hard', 'hurts']);
  });
});

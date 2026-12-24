import { describe, expect, it } from 'vitest';
import { buildPlanHistory, joinList, setsLabel, checkinVisible, editText, feelAnswer, injuryNote, leftDaysMuscles, musclesThisWeek, weekFactsFrom, withInjury } from './fivePlaces';
import type { Catalog } from './muscleRecovery';
import type { WorkoutPlan } from './data';
import { reviewLine } from './weekReview';

const entry = (name: string, primary: string, pattern: string, secondary: string[] = []) => ({
  id: name, name, modality: 'strength', equipment: null, primaryMuscle: primary, secondaryMuscles: secondary, movementPattern: pattern,
  role: 'main' as const, loadable: true, stimulusType: null, loadIncrementKg: 2.5, harderVariationName: null, easierVariationName: null,
});
const catalog: Catalog = {
  'bench press': entry('Bench Press', 'chest', 'horizontal_push', ['triceps']),
  'walking lunge': entry('Walking Lunge', 'quads', 'lunge', ['glutes']),
  'leg press': entry('Leg Press', 'quads', 'squat'),
};
const ex = (name: string) => ({ name, sets: 3, reps: 8 });
const plan: WorkoutPlan = {
  days: [
    { day: 'Monday', focus: 'Push', exercises: [ex('Bench Press')] },
    { day: 'Thursday', focus: 'Legs', exercises: [ex('Walking Lunge'), ex('Leg Press')] },
  ],
};
// Wednesday 10 Dec 2025
const wed = new Date(2025, 11, 10, 12);

describe('check-in', () => {
  it('shows only on a training day before the session starts', () => {
    expect(checkinVisible({ restDay: false, sessionStarted: false, muscleCount: 2 })).toBe(true);
    expect(checkinVisible({ restDay: true, sessionStarted: false, muscleCount: 2 })).toBe(false);
    expect(checkinVisible({ restDay: false, sessionStarted: true, muscleCount: 2 })).toBe(false);
    expect(checkinVisible({ restDay: false, sessionStarted: false, muscleCount: 0 })).toBe(false);
  });
  it('folds to the most sore answer', () => {
    expect(feelAnswer({}, ['chest'])).toBeNull();
    expect(feelAnswer({ chest: { soreness: 2 }, triceps: { soreness: 0 } }, ['chest', 'triceps'])).toBe('A bit sore');
    expect(feelAnswer({ chest: { soreness: 4 } }, ['chest'])).toBe('Very sore');
    expect(feelAnswer({ chest: { soreness: 0 } }, ['chest'])).toBe('Fresh');
  });
});

describe('Something hurts', () => {
  it('replaces a part instead of doubling it', () => {
    expect(withInjury([{ part: 'knee', severity: 'mild' }, { part: 'hip', severity: 'mild' }], 'knee', 'moderate')).toEqual([
      { part: 'hip', severity: 'mild' },
      { part: 'knee', severity: 'moderate' },
    ]);
  });
  it('names the first newly excluded exercise in the next 7 days', () => {
    const after = withInjury([], 'knee', 'moderate');
    // Wednesday: Thursday comes before next Monday.
    expect(injuryNote(plan, catalog, [], after, wed)).toBe('Walking Lunge swapped on Thursday.');
  });
  it('says the plan already avoids it when nothing is excluded', () => {
    expect(injuryNote(plan, catalog, [], withInjury([], 'wrist', 'mild'), wed)).toBe('Your plan already avoids it.');
    expect(injuryNote(null, catalog, [], withInjury([], 'knee', 'moderate'), wed)).toBe('Your plan already avoids it.');
  });
  it('does not count an exercise an older injury already removed', () => {
    const before = withInjury([], 'knee', 'moderate');
    expect(injuryNote(plan, catalog, before, before, wed)).toBe('Your plan already avoids it.');
  });
});

describe('week card', () => {
  const meals = [
    { logged_at: new Date(2025, 11, 8, 13).toISOString(), protein_g: 120, plan_status: null },
    { logged_at: new Date(2025, 11, 9, 13).toISOString(), protein_g: 40, plan_status: null },
    { logged_at: new Date(2025, 11, 9, 20).toISOString(), protein_g: 0, plan_status: 'skipped' },
  ];
  it('counts sessions and protein days so far', () => {
    const f = weekFactsFrom({ plannedDays: 4, sessionsDone: 2, meals, proteinTargetG: 120, weekOver: false });
    expect(f).toMatchObject({ sessionsDone: 2, sessionsPlanned: 4, proteinDays: 1, mealDays: 2 });
    expect(reviewLine({ ...f, climbs: 0 })).toBe('2 of 4 sessions so far this week, protein hit on 1 day.');
  });
  it('is never empty mid-week, even with nothing logged', () => {
    const f = weekFactsFrom({ plannedDays: 0, sessionsDone: 0, meals: [], proteinTargetG: 0, weekOver: false });
    expect(reviewLine({ ...f, climbs: 0 }).length).toBeGreaterThan(0);
  });
});

describe('muscles this week', () => {
  const left = [{ label: 'Thursday', muscles: ['quads', 'glutes'] }];
  it('lists top muscles, scales intensity and flags zeros with a day left', () => {
    const r = musclesThisWeek({ chest: 8, triceps: 4, shoulders: 6, quads: 0, glutes: 0, back: 0 }, left);
    expect(r.top.map((t) => `${t.muscle} ${t.sets}`)).toEqual(['chest 8', 'shoulders 6', 'triceps 4']);
    expect(r.intensity.find((i) => i.muscle === 'chest')?.intensity).toBe(0.8);
    expect(r.zeros).toEqual([{ muscle: 'quads', day: 'Thursday' }, { muscle: 'glutes', day: 'Thursday' }]);
  });
  it('caps intensity at 1 and skips zeros with no planned day left', () => {
    const r = musclesThisWeek({ chest: 25 }, []);
    expect(r.intensity[0].intensity).toBe(1);
    expect(r.zeros).toEqual([]);
  });
  it('finds the days still ahead and what they work', () => {
    const l = leftDaysMuscles(plan.days, [], catalog, 0, wed);
    expect(l.map((d) => d.label)).toEqual(['Thursday', 'Monday'].filter((d) => d === 'Thursday')); // Monday is past and missed
    expect(l[0].muscles.sort()).toEqual(['glutes', 'quads']);
  });
});

describe('plan history', () => {
  const mk = (id: string, at: string, block: number, days: WorkoutPlan['days']) => ({ id, createdAt: at, blockNumber: block, blueprintId: null, plan: { days } });
  const p1 = [{ day: 'Monday', focus: 'Push', exercises: [ex('Bench Press')] }, { day: 'Friday', focus: 'Legs', exercises: [ex('Leg Press')] }];
  const p1Moved = [{ day: 'Monday', focus: 'Push', exercises: [ex('Bench Press')] }, { day: 'Saturday', focus: 'Legs', exercises: [ex('Leg Press')] }];
  const p2 = [{ day: 'Monday', focus: 'Push', exercises: [ex('Bench Press')] }, { day: 'Friday', focus: 'Legs', exercises: [ex('Walking Lunge')] }];
  const versions = [
    mk('a', '2025-10-20T08:00:00Z', 1, p1),
    mk('b', '2025-11-14T08:00:00Z', 1, p1Moved),
    mk('c', '2025-12-01T08:00:00Z', 2, p2),
  ];
  const events = [
    { workoutId: 'a', status: 'completed', createdAt: '2025-10-22T08:00:00Z' },
    { workoutId: 'b', status: 'completed', createdAt: '2025-11-20T08:00:00Z' },
    { workoutId: 'b', status: 'skipped', createdAt: '2025-11-21T08:00:00Z' },
    { workoutId: 'c', status: 'completed', createdAt: '2025-12-03T08:00:00Z' },
  ];
  const logs = [
    { exerciseName: 'Bench Press', completedAt: '2025-10-22T09:00:00Z', reps: 8, weight: 55 },
    { exerciseName: 'Bench Press', completedAt: '2025-11-25T09:00:00Z', reps: 8, weight: 60 },
  ];
  const items = buildPlanHistory(versions, events, logs, catalog, { goal: 'Build muscle', place: 'gym', months: 6 }, new Date('2025-12-10T08:00:00Z'));

  it('is newest first and ends with the start', () => {
    expect(items.map((i) => i.kind)).toEqual(['block', 'block', 'edit', 'start']);
    const now = items[0] as Extract<(typeof items)[number], { kind: 'block' }>;
    const old = items[1] as Extract<(typeof items)[number], { kind: 'block' }>;
    expect(now.current).toBe(true);
    expect(now.kicker).toBe('NOW · BLOCK 2 · WEEK 2 OF 6');
    expect(old.result).toBe('2 of 12 sessions'); // 2 days x 6 weeks, edits share the block, skipped doesn't count
    expect(old.lifts).toBe('Bench 55 → 60 kg');
    expect(items[3]).toMatchObject({ kind: 'start', text: 'Build muscle · gym · 6 months training' });
  });
  it('reads a moved day and a changed exercise', () => {
    expect((items[2] as { text: string }).text).toBe('You moved Friday to Saturday.');
    expect(editText({ days: p1 }, { days: p2 })).toBe('You changed 1 exercise.');
    expect(editText({ days: p1 }, { days: p1 })).toBe('You edited your plan.');
  });
  it('titles show the days once and fall back to a short name', () => {
    expect((items[0] as { title: string }).title).toBe('2-day plan');
    expect((items[0] as { detail: string }).detail).not.toMatch(/days/);
  });
  it('puts an edit under its own block, newest first', () => {
    const v = [mk('x', '2025-12-01T08:00:00Z', 2, p1), mk('y', '2025-12-05T08:00:00Z', 2, p1Moved), mk('z', '2025-12-08T08:00:00Z', 2, p1)];
    const r = buildPlanHistory(v, [], [], catalog, null, new Date('2025-12-10T08:00:00Z'));
    expect(r.map((i) => i.kind)).toEqual(['block', 'edit', 'edit', 'start']);
    expect(r[1].at).toBe('2025-12-08T08:00:00Z');
  });
  it('joins a list with commas and a last "and"', () => {
    expect(joinList(['chest', 'shoulders', 'triceps', 'core'])).toBe('chest, shoulders, triceps and core');
    expect(joinList(['chest', 'back'])).toBe('chest and back');
    expect(joinList(['chest'])).toBe('chest');
    expect(joinList([])).toBe('');
  });
  it('rounds sets in Simple and keeps halves in Detailed', () => {
    expect(setsLabel('glutes', 1.5, 'simple')).toBe('Glutes 2 sets');
    expect(setsLabel('glutes', 1.5, 'detailed')).toBe('Glutes 1.5 sets');
    expect(setsLabel('quads', 1, 'simple')).toBe('Quads 1 set');
  });
  it('is empty with no plans', () => {
    expect(buildPlanHistory([], [], [], catalog, null, wed)).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { lostMuscles, scoreProfileFrom, toFilled } from './planEditModel';
import { planVerdict } from '../../supabase/functions/_shared/planEdit';
import type { CatalogRow } from '../../supabase/functions/_shared/planTree';
import type { WorkoutPlan } from './data';

const cat: CatalogRow[] = [
  { name: 'Back Squat', modality: 'strength', equipment: 'gym', movement_pattern: 'squat', role: 'main', primary_muscle: 'quads' },
  { name: 'Bench Press', modality: 'strength', equipment: 'gym', movement_pattern: 'horizontal_push', role: 'main', primary_muscle: 'chest' },
];
const ex = (name: string, sets = 4) => ({ name, sets, reps: 8, repMin: 6, repMax: 10, role: 'main', restSec: 120, rir: 2 });
const plan: WorkoutPlan = { days: [{ day: 'Monday', focus: 'Legs', exercises: [ex('Back Squat')] }, { day: 'Tuesday', focus: 'Push', exercises: [ex('Bench Press'), { name: 'Treadmill', sets: 1, reps: 20 }] }] };
const prof = { equipment: 'gym', sessionMinutes: 60, injuries: [], intensity: null };

describe('toFilled and lostMuscles', () => {
  it('reads sets, reps and role from the saved JSON and the pattern from the catalog; unknown exercises count for no muscle', () => {
    const f = toFilled(plan, null, cat);
    expect(f.days[0].slots[0]).toMatchObject({ pattern: 'squat', role: 'main', sets: 4, repRange: [6, 10], restSec: 120 });
    expect(f.days[1].slots[1]).toMatchObject({ pattern: 'unknown', role: 'accessory', repRange: [20, 20] });
  });
  it('names a big muscle the edits took out of the week', () => {
    const goal = 'muscle' as const;
    const start = planVerdict(toFilled(plan, null, cat), prof, goal, cat);
    const without: WorkoutPlan = { days: [{ ...plan.days[0], exercises: [] }, plan.days[1]] };
    const now = planVerdict(toFilled(without, null, cat), prof, goal, cat);
    expect(lostMuscles(start, now)).toEqual(expect.arrayContaining(['quads']));
    expect(lostMuscles(start, start)).toEqual([]);
  });
  it('reads the profile like generate-plan', () => {
    const r = scoreProfileFrom({ goal: 'muscle_gain', equipment: 'home', session_minutes: 45, injuries: null, personalization_profile: { workoutDefaults: { injuries: 'bad knee', intensity: 'easy' } } } as never);
    expect(r.goal).toBe('muscle');
    expect(r.profile).toMatchObject({ equipment: 'home', sessionMinutes: 45, intensity: 'easy' });
    expect(r.profile.injuries.length).toBeGreaterThan(0);
  });
});

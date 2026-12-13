// Task 8: bridges the saved plan JSON and the shared plan rules (planScore, planVerdict, fixesForMuscle). Pure.

import type { PlanExercise, Profile, WorkoutPlan } from './data';
import { BLUEPRINTS, goalToBlueprintGoal, injuriesFromText, parseInjuries, slotToJson, type PlanProfile } from './engine';
import { planVerdict, type BodyMuscle, type Verdict } from '../../supabase/functions/_shared/planEdit';
import type { MuscleFix } from '../../supabase/functions/_shared/planFixes';
import { trainsOnceAWeek } from '../../supabase/functions/_shared/blueprints/splits';
import type { CatalogRow, FilledPlan, FilledSlot } from '../../supabase/functions/_shared/planTree';

export type ScoreProfile = Pick<PlanProfile, 'sessionMinutes' | 'injuries' | 'intensity' | 'equipment'>;

/** What planScore and the fixes need from the profile, read the same way generate-plan reads it. */
export function scoreProfileFrom(p: Profile | null): { profile: ScoreProfile; goal: ReturnType<typeof goalToBlueprintGoal> } {
  const defaults = p?.personalization_profile?.workoutDefaults as { injuries?: string; intensity?: string } | null | undefined;
  const structured = parseInjuries(p?.injuries);
  const intensity = defaults?.intensity === 'easy' || defaults?.intensity === 'hard' || defaults?.intensity === 'standard' ? defaults.intensity : null;
  return {
    profile: { equipment: p?.equipment ?? null, sessionMinutes: p?.session_minutes ?? null, injuries: structured.length > 0 ? structured : injuriesFromText(defaults?.injuries), intensity },
    goal: goalToBlueprintGoal(p?.goal),
  };
}

/** The saved plan as the shared rules read it. An exercise the catalog does not know counts for no muscle. */
export function toFilled(plan: WorkoutPlan, blueprintId: string | null | undefined, catalog: CatalogRow[]): FilledPlan {
  const byName = new Map(catalog.map((e) => [e.name, e]));
  const bp = BLUEPRINTS.find((b) => b.id === blueprintId);
  return {
    blueprintId: bp?.id ?? 'edited',
    blueprintVersion: 1,
    dropped: [],
    adjustments: [],
    ...(bp ? { weeklyFrequency: trainsOnceAWeek(bp.split, bp.daysPerWeek) ? (1 as const) : (2 as const) } : {}),
    days: plan.days.map((d) => ({
      name: d.focus,
      slots: d.exercises.map((e): FilledSlot => {
        const x = e as PlanExercise & { repMin?: number; repMax?: number; role?: string; rir?: number; restSec?: number };
        const row = byName.get(x.name) ?? { name: x.name, modality: 'other', equipment: 'none' };
        const role = (x.role ?? row.role) as FilledSlot['role'] | undefined;
        return { pattern: row.movement_pattern ?? 'unknown', role: role === 'main' || role === 'isolation' ? role : 'accessory', sets: x.sets, repRange: [x.repMin ?? x.reps, x.repMax ?? x.reps], rir: x.rir ?? 2, restSec: x.restSec ?? 90, exercise: row };
      }),
    })),
  };
}

/** The plan JSON with a fix's exercise inserted, in the shape generate-plan returns. */
export const fixExercise = (fix: MuscleFix): PlanExercise => slotToJson(fix.slot) as PlanExercise;

/** Big muscles the edits took from trained to not trained at all in the week: what the Coach's Pen notes on the day. */
export function lostMuscles(start: Verdict, now: Verdict): BodyMuscle[] {
  return now.muscles.filter((m) => m.target !== null && m.days === 0 && (start.muscles.find((s) => s.muscle === m.muscle)?.days ?? 0) > 0).map((m) => m.muscle);
}

export { planVerdict };

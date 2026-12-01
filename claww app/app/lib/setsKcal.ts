// v2 plan 2 (R62): the one formula for calories burned by logged sets, used by Home's Burned and the Done card,
// so a session adds the same number everywhere. MET × kg × hours, each set timed by the real gap to the one before.
import { activityKcal, activityMet, OTHER_ACTIVITY_MET } from './activities';

/** Weight lifting, general: used when a set's exercise has no MET in the catalog. */
export const DEFAULT_STRENGTH_MET = 5.0;
/** No earlier set to measure a gap from: one flat estimate for the first set only. */
export const FIRST_SET_ASSUMED_SECONDS = 60;
/** A longer gap is a pause or an abandoned session, not 40 minutes of lifting. */
const MAX_GAP_SECONDS = 600;

export interface KcalRow {
  exercise_name: string;
  duration_minutes: number | null;
  completed_at: string;
  /** The exercise's MET from the catalog, when it has one. */
  met: number | null;
}

export function setsKcal(rows: KcalRow[], weightKg: number | null): number {
  const weight = weightKg ?? 70;
  let kcal = 0;
  let prev: number | null = null;
  for (const row of [...rows].sort((a, b) => a.completed_at.localeCompare(b.completed_at))) {
    // A timed row (a logged activity, a cardio block) burns by its duration, not by the gap between sets.
    if (row.duration_minutes) {
      kcal += activityKcal(row.met ?? activityMet(row.exercise_name) ?? OTHER_ACTIVITY_MET, row.duration_minutes, weight);
      continue;
    }
    const t = new Date(row.completed_at).getTime();
    const seconds = prev === null ? FIRST_SET_ASSUMED_SECONDS : Math.min(MAX_GAP_SECONDS, (t - prev) / 1000);
    kcal += (row.met ?? DEFAULT_STRENGTH_MET) * weight * (seconds / 3600);
    prev = t;
  }
  return Math.round(kcal);
}

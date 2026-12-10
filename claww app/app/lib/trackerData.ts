// Supabase access for the Tracker (V2 PHASE 9). Fetches a year of raw rows once
// and lets lib/trackerMath.ts do all the arithmetic, so switching a chart's
// range never refetches.

import { fetchAllPages } from './paging';
import { supabase } from './supabase';
import { TTL, cachedQuery } from './requestCache';
import { localDay, tableKey } from './cacheKeys';
import { getProfile } from './data';
import { getCatalog, getRecentLoggedSets } from './adaptiveData';
import { MAJOR_MUSCLES, muscleScores, type Catalog, type MuscleScore } from './muscleRecovery';
import { DEFAULT_STEPS_GOAL } from './activityMath';
import { toTrainLogs, type MealRow, type SleepRow, type TrainLog } from './trackerMath';

export interface TrackerData {
  logs: TrainLog[];
  catalog: Catalog;
  meals: MealRow[];
  sleep: SleepRow[];
  proteinTargetG: number | null;
  weightKg: number | null;
  stepsGoal: number;
  /** Per-muscle recovery right now. */
  recovery: Record<string, MuscleScore>;
}

const YEAR_MS = 365 * 24 * 3_600_000;

export async function loadTrackerData(userId: string): Promise<TrackerData> {
  const since = new Date(Date.now() - YEAR_MS).toISOString();
  const [setsRes, mealsRes, sleepRes, profile, recentSets] = await Promise.all([
    // Pages of 1,000: one request never returns more, whatever .limit() says.
    cachedQuery(tableKey('workout_logs', userId, 'tracker-year', localDay()), TTL.day, () =>
      fetchAllPages((from, to) =>
        supabase
          .from('workout_logs')
          .select('exercise_name, reps_achieved, reps_prescribed, weight_achieved, weight_prescribed, completed_at')
          .eq('user_id', userId)
          .gte('completed_at', since)
          .order('completed_at', { ascending: false })
          .order('id')
          .range(from, to)
      )
    ),
    cachedQuery(tableKey('meal_logs', userId, 'tracker-year', localDay()), TTL.day, () => fetchAllPages((from, to) => supabase.from('meal_logs').select('calories, protein_g, logged_at').eq('user_id', userId).gte('logged_at', since).order('logged_at').order('id').range(from, to))),
    cachedQuery(tableKey('sleep_logs', userId, 'tracker-year', localDay()), TTL.day, () => fetchAllPages((from, to) => supabase.from('sleep_logs').select('hours, logged_at').eq('user_id', userId).gte('logged_at', since).order('logged_at').order('id').range(from, to))),
    getProfile(userId),
    getRecentLoggedSets(userId),
  ]);

  const logs = toTrainLogs(setsRes.data ?? []);
  const names = Array.from(new Set([...logs.map((l) => l.exerciseName), ...recentSets.map((s) => s.exerciseName)]));
  const catalog = await getCatalog(names);

  return {
    logs,
    catalog,
    meals: (mealsRes.data ?? []) as MealRow[],
    sleep: (sleepRes.data ?? []) as SleepRow[],
    proteinTargetG: profile?.personalization_profile?.nutritionDefaults?.protein_g ?? null,
    weightKg: profile?.weight ?? null,
    stepsGoal: profile?.personalization_profile?.stepsGoal ?? DEFAULT_STEPS_GOAL,
    recovery: muscleScores(MAJOR_MUSCLES, recentSets, catalog, new Date()),
  };
}

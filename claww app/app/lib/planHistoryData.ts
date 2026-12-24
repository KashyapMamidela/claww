import { supabase } from './supabase';
import { getProfile, getWorkoutDayEventsInRange } from './data';
import { getCatalog } from './adaptiveData';
import { loadTrackerData } from './trackerData';
import { buildPlanHistory, type HistoryItem, type PlanVersion } from './fivePlaces';

// Task 11: Plan history reads only what is already stored. Every plan edit is saved as a new `workouts` row, so the
// saved plans are the history; sessions come from the day events and weights from the logged sets. No new table.

const GOALS: Record<string, string> = { muscle_gain: 'Build muscle', fat_loss: 'Lose fat', strength: 'Get stronger', endurance: 'Endurance', maintenance: 'Maintain', flexibility: 'Flexibility' };
const PLACES: Record<string, string> = { gym: 'gym', home: 'home', none: 'no equipment' };

export async function loadPlanHistory(userId: string): Promise<HistoryItem[]> {
  let res = await supabase.from('workouts').select('id, plan, created_at, blueprint_id, block_number').eq('user_id', userId).order('created_at', { ascending: true });
  // The block columns exist only after the NG 5 SQL is applied; before that, ask for the old set.
  if (res.error) res = (await supabase.from('workouts').select('id, plan, created_at').eq('user_id', userId).order('created_at', { ascending: true })) as typeof res;
  if (res.error) throw new Error(res.error.message);
  const versions: PlanVersion[] = (res.data ?? []).map((r: Record<string, unknown>) => ({
    id: r.id as string,
    plan: r.plan as PlanVersion['plan'],
    createdAt: r.created_at as string,
    blueprintId: (r.blueprint_id as string | null | undefined) ?? null,
    blockNumber: (r.block_number as number | null | undefined) ?? null,
  }));
  if (versions.length === 0) return [];
  const [events, tracker, profile] = await Promise.all([
    getWorkoutDayEventsInRange(userId, versions[0].createdAt.slice(0, 10), new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)),
    loadTrackerData(userId),
    getProfile(userId),
  ]);
  // Main lifts named in the logs may not be in the tracker's catalog slice; the tracker already loads it for logged names.
  const catalog = Object.keys(tracker.catalog).length ? tracker.catalog : await getCatalog([...new Set(tracker.logs.map((l) => l.exerciseName))]);
  const place = profile?.equipment ? PLACES[profile.equipment] ?? profile.equipment : null;
  return buildPlanHistory(versions, events, tracker.logs, catalog, { goal: profile?.goal ? GOALS[profile.goal] ?? null : null, place, months: profile?.training_months ?? null }, new Date());
}

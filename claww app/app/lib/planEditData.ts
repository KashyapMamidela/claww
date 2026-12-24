// Task 8: storage for editing the plan in place. The draft lives in AsyncStorage and is written after every change, so
// nothing is lost if the app closes. Done writes the edited plan as a NEW workouts row through the write queue (the
// same path as meals and water, so it also survives being offline); the old row stays as history.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { cachedQuery, invalidate, TTL } from './requestCache';
import { supabase } from './supabase';
import { withoutRetired } from './retired';
import { writeOrQueue, type WriteOutcome } from './writeQueueRuntime';
import type { WorkoutPlan, WorkoutRow } from './data';
import { draftKey, parseDraft, serializeDraft, type EditState } from './planEditState';
import type { CatalogRow } from '../../supabase/functions/_shared/planTree';

const COLUMNS = 'id, name, modality, equipment, primary_muscle, movement_pattern, role, loadable, stimulus_type';

/** The whole exercise catalog in the shape the plan rules read; empty (so no fixes, no verdict) when it cannot be loaded. */
export async function loadEditCatalog(): Promise<CatalogRow[]> {
  const ask = (cols: string) => cachedQuery(`exercises:editcatalog:${cols.length}`, TTL.profile, () => supabase.from('exercises').select(cols));
  let res = await ask(`${COLUMNS}, retired`);
  if (res.error) res = await ask(COLUMNS); // the retired column exists only after the plan 5b SQL
  if (res.error) {
    console.warn('[Claww] Failed to load the exercise catalog for editing:', res.error.message);
    return [];
  }
  return withoutRetired((res.data ?? []) as unknown as (CatalogRow & { retired?: boolean | null })[]);
}

export async function loadDraft(userId: string, workoutId: string): Promise<EditState | null> {
  try {
    return parseDraft(await AsyncStorage.getItem(draftKey(userId, workoutId)));
  } catch {
    return null;
  }
}

export function saveDraft(userId: string, workoutId: string, state: EditState): void {
  AsyncStorage.setItem(draftKey(userId, workoutId), serializeDraft(state)).catch(() => {});
}

export function clearDraft(userId: string, workoutId: string): void {
  AsyncStorage.removeItem(draftKey(userId, workoutId)).catch(() => {});
}

/**
 * Done: saves the edited plan as a new workouts row and returns it (the latest row is the current plan, as everywhere
 * else). The old row is not touched. 'failed' means the server refused the data itself; 'queued' means it is safe on the
 * phone and will be sent when a connection returns.
 */
export async function saveEditedPlan(userId: string, plan: WorkoutPlan, from: WorkoutRow): Promise<{ outcome: WriteOutcome; workout: WorkoutRow }> {
  const id = Crypto.randomUUID();
  const created_at = new Date().toISOString();
  const optional: Record<string, unknown> = {};
  if (from.blueprint_id) optional.blueprint_id = from.blueprint_id;
  if (from.block_number != null) optional.block_number = from.block_number;
  if (from.block_week != null) optional.block_week = from.block_week;
  const outcome = await writeOrQueue(id, { op: 'insert', table: 'workouts', userId, row: { id, user_id: userId, plan, created_at }, optional });
  invalidate('plan:');
  return { outcome, workout: { id, plan, created_at, ...optional } };
}

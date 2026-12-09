// Plan 4 task 6: reads and saves the "one thing at a time" asks (personalization_profile.asks plus the matching field).

import { supabase } from './supabase';
import { getProfile, logWeight, type PersonalizationProfile } from './data';
import { invalidateProfile } from './profileStore';
import { getUserResources, saveUserResources, type UserResources } from './userResources';
import { answerAsk, EMPTY_ASKS, feelToReason, notNowAsk, type Ask, type AskState } from './askQueue';

export function asksOf(p: PersonalizationProfile | null | undefined): AskState {
  return { ...EMPTY_ASKS, ...((p as { asks?: Partial<AskState> } | null | undefined)?.asks ?? {}) };
}

async function saveAsks(userId: string, mutate: (s: AskState) => AskState): Promise<AskState> {
  const profile = await getProfile(userId);
  const next = mutate(asksOf(profile?.personalization_profile));
  const { error } = await supabase.from('profiles').update({ personalization_profile: { ...(profile?.personalization_profile ?? {}), asks: next } }).eq('id', userId);
  invalidateProfile();
  if (error) throw new Error(error.message);
  return next;
}

export const putOff = (userId: string, ask: Ask, today: string) => saveAsks(userId, (s) => notNowAsk(s, ask, today));

/** Saves the answer into the matching field, then marks the ask answered. `extra` is the week 1 weight (kg), if typed. */
export async function answer(userId: string, ask: Ask, value: string, today: string, extra?: number): Promise<AskState> {
  if (ask === 'budget') {
    const r = await getUserResources(userId);
    if (r) await saveUserResources(userId, { ...r, budgetInrDay: Number(value) });
  }
  if (ask === 'week1_checkin' && extra && extra > 20 && extra < 300) await logWeight(userId, extra);
  const reason = ask === 'week1_checkin' ? feelToReason(value as 'easy' | 'right' | 'hard') : undefined;
  return saveAsks(userId, (s) => ({ ...answerAsk(s, ask, today), ...(reason ? { pendingReason: reason } : {}), [`answer_${ask}`]: value }) as AskState);
}

export async function askFacts(userId: string): Promise<{ startedOn: string | null; firstLunchLogged: boolean; sessionsDone: number; resources: UserResources | null }> {
  const [{ data: u }, lunch, sessions, resources] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from('meal_logs').select('id', { head: true, count: 'exact' }).eq('user_id', userId).eq('meal_type', 'lunch'),
    supabase.from('workout_day_events').select('id', { head: true, count: 'exact' }).eq('user_id', userId).eq('status', 'completed'),
    getUserResources(userId).catch(() => null),
  ]);
  return { startedOn: u.user?.created_at?.slice(0, 10) ?? null, firstLunchLogged: (lunch.count ?? 0) > 0, sessionsDone: sessions.count ?? 0, resources };
}

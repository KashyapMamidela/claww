// v2 plan 2 (B2, R35, R36): the Done card's numbers, kept on the phone so Home and Train show the same ones.
// shortcut: stored on this phone only (no schema change in plan 2); move to the server if multi-device matters.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { combineFinished, finishedKey, mergeFinished, type FinishedSession } from './finishedSessionMath';
import { invalidate } from './requestCache';

const KEY = 'claww.finishedSessions.v1';
const KEEP = 90;

// A day's sessions are a list; the first version stored one object per key, which a second session overwrote.
async function readAll(): Promise<Record<string, FinishedSession[]>> {
  try {
    const raw = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') as Record<string, FinishedSession | FinishedSession[]>;
    return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v : [v]]));
  } catch {
    return {};
  }
}

export async function saveFinishedSession(userId: string, f: FinishedSession): Promise<void> {
  const all = await readAll();
  const key = finishedKey(userId, f.date, f.focus);
  all[key] = mergeFinished(all[key] ?? [], f);
  const keys = Object.keys(all);
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP))) delete all[k];
  await AsyncStorage.setItem(KEY, JSON.stringify(all)).catch(() => {});
  invalidate('workout_day_events:'); // screens showing this day reload and pick it up
}

export async function getFinishedSession(userId: string, date: string, focus: string | undefined): Promise<FinishedSession | null> {
  if (!focus) return null;
  return combineFinished((await readAll())[finishedKey(userId, date, focus)] ?? []);
}

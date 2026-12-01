// v2 plan 2 (B2, R35, R36): the Done card's numbers, kept on the phone so Home and Train show the same ones.
// shortcut: stored on this phone only (no schema change in plan 2); move to the server if multi-device matters.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { finishedKey, type FinishedSession } from './finishedSessionMath';
import { invalidate } from './requestCache';

const KEY = 'claww.finishedSessions.v1';
const KEEP = 90;

async function readAll(): Promise<Record<string, FinishedSession>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') as Record<string, FinishedSession>;
  } catch {
    return {};
  }
}

export async function saveFinishedSession(userId: string, f: FinishedSession): Promise<void> {
  const all = await readAll();
  all[finishedKey(userId, f.date, f.focus)] = f;
  const keys = Object.keys(all);
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP))) delete all[k];
  await AsyncStorage.setItem(KEY, JSON.stringify(all)).catch(() => {});
  invalidate('workout_day_events:'); // screens showing this day reload and pick it up
}

export async function getFinishedSession(userId: string, date: string, focus: string | undefined): Promise<FinishedSession | null> {
  if (!focus) return null;
  return (await readAll())[finishedKey(userId, date, focus)] ?? null;
}

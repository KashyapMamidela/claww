// Plan 4 task 7: what the coach knows about the user, where each fact came from and how old it is. Pure.

import { activeInjuries, parseInjuries } from './engine';
import type { Source } from '../../supabase/functions/_shared/inputs';
import type { Profile } from './data';
import type { UserResources } from './userResources';

export interface KnownFact {
  group: 'Body' | 'Training' | 'Food' | 'Sleep';
  label: string;
  value: string;
  source: Source;
  age: string;
  editable: boolean;
  route?: string;
  /** Shown when the fact is missing: where to add it. */
  hint?: string;
}

export interface KnownLogs {
  weightLog: { kg: number; at: string } | null;
  /** YYYY-MM-DD of nights with a sleep log, last 14 days. */
  sleepNights: string[];
  lastSleep: { hours: number; at: string } | null;
  resources: UserResources | null;
}

export function sourceWord(s: Source): string {
  return { logged: 'You logged this', user: 'You told us', device: 'From your phone', estimate: 'Our estimate' }[s];
}

const DAY = 86_400_000;
export function agoText(iso: string, now: Date): string {
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / DAY);
  if (days <= 0) return 'today';
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

/** Distinct local calendar days in the last 14 (today included) that have any log timestamp. */
export function distinctLocalDays(isos: string[], now: Date): number {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13).getTime();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const days = new Set<string>();
  for (const iso of isos) {
    const d = new Date(iso);
    const t = d.getTime();
    if (Number.isNaN(t) || t < start || t >= end) continue;
    days.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
  }
  return days.size;
}

export function learningMeter(daysWithLogs: number): { days: number; of: 14; line: string } {
  const days = Math.max(0, Math.min(14, Math.round(daysWithLogs)));
  return { days, of: 14, line: `Learning you: ${days} of 14 days` };
}

const SET_UP = 'when you set it up';

export function knownFacts(profile: Profile | null, logs: KnownLogs, now: Date = new Date()): KnownFact[] {
  const p = profile;
  const pp = p?.personalization_profile ?? null;
  const out: KnownFact[] = [];
  const add = (f: Omit<KnownFact, 'age' | 'value'> & { age?: string; value: string | null | undefined }) => {
    const missing = f.value === null || f.value === undefined || f.value === '';
    out.push({ ...f, value: missing ? 'Not yet' : (f.value as string), age: missing ? 'not yet' : f.age ?? SET_UP });
  };

  add({ group: 'Body', label: 'Height', value: p?.height ? `${p.height} cm` : null, source: 'user', editable: true, route: '/workout-setup', hint: 'Add it in workout setup' });
  const w = logs.weightLog;
  add({
    group: 'Body', label: 'Weight', value: w ? `${w.kg} kg` : p?.weight ? `${p.weight} kg` : null,
    source: w ? 'logged' : 'user', age: w ? agoText(w.at, now) : undefined, editable: true, route: '/(tabs)/tracker', hint: 'Log it on the Tracker',
  });
  add({ group: 'Body', label: 'Age', value: p?.age ? `${p.age}` : null, source: 'user', editable: true, route: '/nutrition-setup', hint: 'Add it in food setup' });
  add({ group: 'Body', label: 'Sex', value: p?.gender ?? null, source: 'user', editable: true, route: '/nutrition-setup', hint: 'Add it in food setup' });

  add({ group: 'Training', label: 'Days a week', value: pp?.workoutDefaults?.daysPerWeek ? `${pp.workoutDefaults.daysPerWeek}` : null, source: 'user', editable: true, route: '/workout-setup', hint: 'Set it in workout setup' });
  add({ group: 'Training', label: 'Training experience', value: p?.training_months !== null && p?.training_months !== undefined ? `${p.training_months >= 36 ? '3+ years' : p.training_months >= 12 ? '1 to 3 years' : 'Under a year'}` : null, source: 'user', editable: true, route: '/workout-setup', hint: 'Set it in workout setup' });
  add({ group: 'Training', label: 'Session length', value: p?.session_minutes ? `${p.session_minutes} min` : null, source: 'user', editable: true, route: '/workout-setup', hint: 'Set it in workout setup' });
  const today = now.toISOString().slice(0, 10);
  const injuries = activeInjuries(parseInjuries(p?.injuries ?? []), today);
  add({ group: 'Training', label: 'Pain areas', value: injuries.length ? injuries.map((i) => `${i.part} (${i.severity})`).join(', ') : 'None', source: 'user', editable: true, route: '/workout-setup' });

  const r = logs.resources;
  add({ group: 'Food', label: 'Diet', value: r?.diet ?? null, source: 'user', editable: true, route: '/nutrition-setup', hint: 'Set it in food setup' });
  add({ group: 'Food', label: 'Where food comes from', value: r?.sources?.length ? r.sources.join(', ') : null, source: 'user', editable: true, route: '/nutrition-setup', hint: 'Set it in food setup' });
  add({ group: 'Food', label: 'Daily budget', value: r?.budgetInrDay ? `₹${r.budgetInrDay}` : null, source: 'user', editable: true, route: '/nutrition-setup', hint: 'Set it in food setup' });
  add({ group: 'Food', label: 'Protein target', value: pp?.nutritionDefaults?.protein_g ? `${pp.nutritionDefaults.protein_g} g a day` : null, source: 'estimate', editable: false, hint: 'Made when you set up food' });

  add({ group: 'Sleep', label: "Last night's sleep", value: logs.lastSleep ? `${logs.lastSleep.hours} h` : null, source: 'logged', age: logs.lastSleep ? agoText(logs.lastSleep.at, now) : undefined, editable: true, hint: 'Log it from Home' });
  add({ group: 'Sleep', label: 'Nights logged (14 days)', value: `${new Set(logs.sleepNights).size}`, source: 'logged', age: 'last 14 days', editable: false });
  return out;
}

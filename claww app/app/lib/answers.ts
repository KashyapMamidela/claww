// v2 plan 4b task 1: every question the app asks has one id, one place its answer lives, and one wording.
// Every screen that asks checks `isKnown` first, so nothing is asked twice. Pure.

import type { Profile } from './data';
import { DIET_OPTIONS, dietFromRestrictions } from './resourceDefaults';
import type { UserResources } from './userResources';

export type AnswerId =
  | 'name' | 'age' | 'sex' | 'height' | 'weight' | 'goal' | 'train_style' | 'place' | 'equipment' | 'days' | 'experience' | 'minutes'
  | 'hard' | 'hurts' | 'food_source' | 'cook_with' | 'diet' | 'food_availability' | 'budget' | 'sleep_or_connect'
  | 'favourite_foods' | 'fasting_days';

export type AskedIn = 'onboarding' | 'workout_setup' | 'meal_setup' | 'ask_card';
export interface AnswerDef { id: AnswerId; label: string; askedIn: AskedIn[] }

export const ANSWERS: Record<AnswerId, AnswerDef> = {
  name: { id: 'name', label: 'Name', askedIn: ['onboarding'] },
  age: { id: 'age', label: 'Age', askedIn: ['onboarding', 'meal_setup'] },
  sex: { id: 'sex', label: 'Sex', askedIn: ['onboarding', 'meal_setup'] },
  height: { id: 'height', label: 'Height', askedIn: ['onboarding', 'workout_setup', 'meal_setup'] },
  weight: { id: 'weight', label: 'Weight', askedIn: ['onboarding', 'workout_setup', 'meal_setup'] },
  goal: { id: 'goal', label: 'Goal', askedIn: ['onboarding', 'workout_setup'] },
  train_style: { id: 'train_style', label: 'How you train', askedIn: ['onboarding', 'workout_setup'] },
  place: { id: 'place', label: 'Where you train', askedIn: ['onboarding', 'workout_setup'] },
  equipment: { id: 'equipment', label: 'Equipment you have', askedIn: ['onboarding', 'workout_setup'] },
  days: { id: 'days', label: 'Days a week', askedIn: ['onboarding', 'workout_setup'] },
  experience: { id: 'experience', label: 'Training experience', askedIn: ['onboarding', 'workout_setup'] },
  minutes: { id: 'minutes', label: 'Session length', askedIn: ['onboarding', 'workout_setup'] },
  hard: { id: 'hard', label: 'How hard', askedIn: ['workout_setup'] },
  hurts: { id: 'hurts', label: 'Pain areas', askedIn: ['onboarding', 'workout_setup'] },
  food_source: { id: 'food_source', label: 'Where food comes from', askedIn: ['meal_setup', 'ask_card'] },
  cook_with: { id: 'cook_with', label: 'How you cook', askedIn: ['meal_setup'] },
  diet: { id: 'diet', label: 'Diet', askedIn: ['meal_setup'] },
  food_availability: { id: 'food_availability', label: 'Foods you can get', askedIn: ['meal_setup'] },
  budget: { id: 'budget', label: 'Daily budget', askedIn: ['meal_setup', 'ask_card'] },
  sleep_or_connect: { id: 'sleep_or_connect', label: 'Sleep log', askedIn: ['ask_card'] },
  favourite_foods: { id: 'favourite_foods', label: 'Favourite protein', askedIn: ['ask_card'] },
  fasting_days: { id: 'fasting_days', label: 'Fasting days', askedIn: ['ask_card'] },
};

export interface AnswerState { profile: Profile | null; resources: UserResources | null }

/** One wording for training experience, from months trained (the workout setup's own cut-offs). */
export function experienceLabel(months: number): string {
  return months < 6 ? 'New' : months < 24 ? '6 mo – 2 yrs' : '2 yrs +';
}

const months = (p: Profile): number | null => p.training_months ?? (p.experience_level === 'beginner' ? 0 : p.experience_level === 'advanced' ? 36 : p.experience_level ? 12 : null);
const defaults = (p: Profile | null) => p?.personalization_profile?.workoutDefaults;
const has = (v: unknown) => v !== null && v !== undefined && v !== '';

/** The answer's value as one short label, or null when the app does not have it yet. */
export function valueLabel(id: AnswerId, s: AnswerState): string | null {
  const p = s.profile;
  const r = s.resources;
  switch (id) {
    case 'name': return p?.name ? p.name : null;
    case 'age': return p?.age ? `${p.age}` : null;
    case 'sex': return p?.gender ? p.gender : null;
    case 'height': return p?.height ? `${p.height} cm` : null;
    case 'weight': return p?.weight ? `${p.weight} kg` : null;
    case 'goal': return p?.goal ?? null;
    case 'train_style': { const st = defaults(p)?.styles; return Array.isArray(st) && st.length ? st.join(', ') : null; }
    case 'place': return p?.equipment ?? null;
    case 'equipment': { const e = (p?.personalization_profile as { equipment?: string[] } | null | undefined)?.equipment; return Array.isArray(e) ? (e.length ? e.join(', ') : 'Nothing') : null; }
    case 'days': { const d = defaults(p)?.daysPerWeek; return d ? `${d}` : null; }
    case 'experience': { const m = p ? months(p) : null; return m === null ? null : experienceLabel(m); }
    case 'minutes': return p?.session_minutes ? `${p.session_minutes} min` : null;
    case 'hard': { const i = defaults(p)?.intensity; return has(i) ? (i as string) : null; }
    // `injuries` defaults to an empty list, so "none" counts as answered once the workout setup has been saved (it sets training_months).
    case 'hurts': return p && Array.isArray(p.injuries) && p.injuries.length > 0 ? p.injuries.map((i) => i.part).join(', ') : p && has(p.training_months) ? 'None' : null;
    case 'food_source': return r?.sources?.length ? r.sources.join(', ') : null;
    case 'cook_with': return r?.cookWith?.length ? r.cookWith.join(', ') : null;
    case 'diet': {
      // Setup's own answer wins; else what onboarding saved (Non-veg has no restriction, so the choice is kept too).
      const d = r?.diet ?? p?.personalization_profile?.dietChoice ?? dietFromRestrictions(p?.personalization_profile?.dietaryRestrictions ?? []);
      return d ? (DIET_OPTIONS.find((o) => o.value === d)?.label ?? d) : null;
    }
    case 'food_availability': return r && r.availability && Object.keys(r.availability).length ? `${Object.keys(r.availability).length} foods` : null;
    case 'budget': return r?.budgetInrDay ? `₹${r.budgetInrDay}` : null;
    // Answers that only live in personalization_profile.asks: the ask queue's own `answered` list covers them.
    case 'sleep_or_connect':
    case 'favourite_foods':
    case 'fasting_days':
      return null;
  }
}

export function isKnown(id: AnswerId, s: AnswerState): boolean {
  return valueLabel(id, s) !== null;
}

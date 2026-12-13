// v2 plan 4b task 2: which step of a journey is open. Pure; the list component draws it.

export type StepState = 'done' | 'current' | 'upcoming' | 'skipped';

/**
 * The first unanswered step is current and the rest wait. Answered steps are done. Editing a step reopens only that step:
 * it is current, everything else keeps its own state (later answers stay answered).
 */
export function stepStates(ids: string[], answered: Set<string>, editing: string | null): Record<string, StepState> {
  const out: Record<string, StepState> = {};
  const firstOpen = ids.find((id) => !answered.has(id)) ?? null;
  const focus = editing && ids.includes(editing) ? editing : firstOpen;
  for (const id of ids) {
    if (id === focus) out[id] = 'current';
    else out[id] = answered.has(id) ? 'done' : 'upcoming';
  }
  return out;
}

import { isKnown } from './answers';
import type { Profile } from './data';

/** The workout setup's questions in order. In onboarding goal, place, style and days were asked just before, so they are not repeated. */
/** With a chosen training mode the style question is gone: the mode decides the week, so the row did nothing. */
export function workoutStepIds(inOnboarding: boolean, place?: string | null, hasMode = false): string[] {
  return [...(inOnboarding ? [] : ['goal', 'place']), ...(place === 'home' ? ['equipment'] : []), ...(inOnboarding ? [] : [...(hasMode ? [] : ['style']), 'days']), 'experience', 'minutes', 'hard', 'hurts'].reduce<string[]>((a, id) => (a.includes(id) ? a : [...a, id]), ['basics']);
}

/** The workout setup questions the profile already answers: they open collapsed with a pencil, and nobody is asked them again. */
export function knownWorkoutSteps(profile: Profile | null): Set<string> {
  const s = { profile, resources: null };
  const out = new Set<string>();
  if (isKnown('height', s) && isKnown('weight', s)) out.add('basics');
  if (isKnown('goal', s)) out.add('goal');
  if (isKnown('place', s)) out.add('place');
  if (profile?.personalization_profile?.workoutDefaults?.splitPreference !== undefined) out.add('style');
  if (isKnown('equipment', s)) out.add('equipment');
  if (isKnown('days', s)) out.add('days');
  if (isKnown('experience', s)) out.add('experience');
  if (isKnown('minutes', s)) out.add('minutes');
  if (isKnown('hard', s)) out.add('hard');
  if (isKnown('hurts', s)) out.add('hurts');
  return out;
}

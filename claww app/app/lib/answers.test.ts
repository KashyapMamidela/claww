import { describe, expect, it } from 'vitest';
import { knownWorkoutSteps, stepStates, workoutStepIds } from './journey';
import { ANSWERS, experienceLabel, isKnown, valueLabel, type AnswerId } from './answers';
import { knownFacts } from './knownFacts';
import { nextAsk, type AskInput } from './askQueue';

const profile = (o: Record<string, unknown> = {}) => ({ id: 'u', name: 'A', email: '', age: 20, gender: 'male', height: 175, weight: 68, goal: 'muscle_gain', experience_level: 'intermediate', equipment: 'gym', personalization_profile: { workoutDefaults: { daysPerWeek: 4, styles: ['upper_lower'] } }, notifications_enabled: true, notification_prompt_shown_at: null, rating_prompt_shown_at: null, training_months: 12, session_minutes: 60, injuries: [], ...o }) as never;
const resources = (o: Record<string, unknown> = {}) => ({ sources: ['mess'], cookWith: ['kettle'], diet: 'eggetarian', budgetInrDay: 150, planStyle: 'same', availability: { eggs: 'yes' }, avoid: [], ...o }) as never;

describe('equipment step (plan 5, R70)', () => {
  const withPlace = (equipment: string | null, own?: string[]) => profile({ equipment, personalization_profile: { workoutDefaults: { daysPerWeek: 4, styles: [] }, ...(own ? { equipment: own } : {}) } });
  it('home with no equipment answer makes the equipment step current; gym skips it', () => {
    const home = workoutStepIds(false, 'home');
    expect(stepStates(home, knownWorkoutSteps(withPlace('home')), null).equipment).toBe('current');
    expect(workoutStepIds(false, 'gym')).not.toContain('equipment');
    expect(workoutStepIds(false, 'none')).not.toContain('equipment');
  });
  it('knows the equipment once it is saved', () => {
    expect(isKnown('equipment', { profile: withPlace('home', ['dumbbells']), resources: null })).toBe(true);
    expect(isKnown('equipment', { profile: withPlace('home'), resources: null })).toBe(false);
    expect(knownWorkoutSteps(withPlace('home', ['bands'])).has('equipment')).toBe(true);
  });
});

describe('answers registry', () => {
  it('every AnswerId has a definition that says where it is asked', () => {
    const ids: AnswerId[] = ['name', 'age', 'sex', 'height', 'weight', 'goal', 'train_style', 'place', 'equipment', 'days', 'experience', 'minutes', 'hard', 'hurts', 'food_source', 'cook_with', 'diet', 'food_availability', 'budget', 'sleep_or_connect', 'favourite_foods', 'fasting_days'];
    expect(Object.keys(ANSWERS).sort()).toEqual([...ids].sort());
    for (const id of ids) { expect(ANSWERS[id].id).toBe(id); expect(ANSWERS[id].askedIn.length).toBeGreaterThan(0); }
  });
  it('a profile with goal and train style set knows both', () => {
    const s = { profile: profile(), resources: null };
    expect(isKnown('goal', s)).toBe(true);
    expect(isKnown('train_style', s)).toBe(true);
    expect(isKnown('diet', s)).toBe(false);
  });
  it('an empty profile knows nothing', () => {
    const s = { profile: profile({ goal: null, equipment: null, training_months: null, experience_level: null, session_minutes: null, personalization_profile: null }), resources: null };
    for (const id of ['goal', 'train_style', 'place', 'days', 'experience', 'minutes', 'hurts'] as AnswerId[]) expect(isKnown(id, s)).toBe(false);
  });
  it('experience has one wording, the same one "What your coach knows" shows', () => {
    expect(experienceLabel(0)).toBe('New');
    expect(experienceLabel(12)).toBe('6 mo – 2 yrs');
    expect(experienceLabel(36)).toBe('2 yrs +');
    const s = { profile: profile(), resources: null };
    expect(valueLabel('experience', s)).toBe('6 mo – 2 yrs');
    const fact = knownFacts(profile(), { weightLog: null, sleepNights: [], lastSleep: null, resources: null }).find((f) => f.label === 'Training experience');
    expect(fact?.value).toBe(valueLabel('experience', s));
  });
  it('the ask card never asks what meal setup already answered', () => {
    const base: AskInput = { daysSinceStart: 9, firstLunchLogged: true, answered: [], dismissedToday: false, sessionsDone: 2 };
    expect(nextAsk(base)).toBe('where_food');
    const known = { profile: profile(), resources: resources() };
    expect(nextAsk({ ...base, known })).toBe('sleep_or_connect');
    expect(nextAsk({ ...base, answered: ['sleep_or_connect', 'week1_checkin'], known })).toBe('favourite_foods');
    expect(nextAsk({ ...base, answered: ['sleep_or_connect', 'week1_checkin', 'favourite_foods'], known })).toBe('fasting_days');
  });
});

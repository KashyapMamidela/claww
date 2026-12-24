import { describe, expect, it } from 'vitest';
import { isKnown, valueLabel } from './answers';
import { buildOnboardingProfile, dietSave, DIET_CHOICES } from './onboardingProfile';
import { dietFromRestrictions, restrictionsForDiet } from './resourceDefaults';
import type { Profile } from './data';

const base = { name: 'Anita', age: '24', gender: 'female', goalChoice: 'fat', styles: 'home', days: '0,1,3', diet: 'veg' };
const asProfile = (row: ReturnType<typeof buildOnboardingProfile>) => ({ ...row, id: 'u' }) as unknown as Profile;

describe('onboarding diet (R44)', () => {
  it('offers the five ways to eat, once', () => {
    expect(DIET_CHOICES.map((d) => d.label)).toEqual(['Vegetarian', 'Eggetarian', 'Non-veg', 'Vegan', 'Jain']);
  });
  it('each choice is saved as restrictions the scanner and planner read back to the same choice', () => {
    for (const c of DIET_CHOICES) {
      expect(dietFromRestrictions(restrictionsForDiet(c.value, []))).toBe(c.value === 'nonveg' ? null : c.value);
    }
  });
  it('keeps allergies and religion when the diet changes', () => {
    expect(dietSave('vegan', ['nut_allergy', 'vegetarian']).dietaryRestrictions).toEqual(['vegan', 'nut_allergy']);
    expect(dietSave('nonveg', ['vegetarian', 'halal']).dietaryRestrictions).toEqual(['halal']);
  });
  it('after onboarding the diet is known, so meal setup shows it pre-filled and never asks again', () => {
    const row = buildOnboardingProfile(base);
    expect(row.personalization_profile.dietaryRestrictions).toEqual(['vegetarian']);
    expect(isKnown('diet', { profile: asProfile(row), resources: null })).toBe(true);
    expect(valueLabel('diet', { profile: asProfile(row), resources: null })).toBe('Vegetarian');
  });
  it('Non-veg is a real answer too (empty restrictions, but known)', () => {
    const row = buildOnboardingProfile({ ...base, diet: 'nonveg' });
    expect(row.personalization_profile.dietaryRestrictions).toEqual([]);
    expect(isKnown('diet', { profile: asProfile(row), resources: null })).toBe(true);
  });
  it('before the question is answered the diet is not known', () => {
    const row = buildOnboardingProfile({ ...base, diet: undefined });
    expect(isKnown('diet', { profile: asProfile(row), resources: null })).toBe(false);
  });
});

describe('what onboarding saves is what was chosen (R42)', () => {
  it('Lose fat, Home workout, Mon Tue Thu', () => {
    const row = buildOnboardingProfile(base);
    expect(row.goal).toBe('fat_loss');
    expect(row.equipment).toBe('home');
    expect(row.personalization_profile.goalChoice).toBe('fat');
    expect(row.personalization_profile.workoutDefaults).toMatchObject({ daysPerWeek: 3, trainingDays: ['Monday', 'Tuesday', 'Thursday'] });
  });
  it('Build muscle in the gym for 5 days', () => {
    const row = buildOnboardingProfile({ ...base, goalChoice: 'muscle', styles: 'gym', days: '0,1,2,4,5' });
    expect(row.goal).toBe('muscle_gain');
    expect(row.equipment).toBe('gym');
    expect(row.personalization_profile.workoutDefaults).toMatchObject({ daysPerWeek: 5 });
  });
  it('every goal choice maps to the profile goal it says', () => {
    const goals = ['fat', 'gain', 'muscle', 'strong', 'fit'].map((g) => buildOnboardingProfile({ ...base, goalChoice: g }).goal);
    expect(goals).toEqual(['fat_loss', 'muscle_gain', 'muscle_gain', 'strength', 'maintenance']);
  });
  it('fewer than two days saves no day count rather than a wrong one', () => {
    expect(buildOnboardingProfile({ ...base, days: '2' }).personalization_profile.workoutDefaults).not.toHaveProperty('daysPerWeek');
  });
});

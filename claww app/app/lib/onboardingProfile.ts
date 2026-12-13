// Plan 6 task 6 (R44, R42): what onboarding saves, built in one pure place so it can be tested. The diet is asked here
// once ("How do you eat?") and read everywhere else; the goal, place and days saved are exactly the ones chosen.

import type { DietaryRestriction } from './data';
import { cleanStyles, cleanWeekdays, equipmentFromStyles, goalOption } from './onboardingChoices';
import { DIET_OPTIONS, restrictionsForDiet, type Diet } from './resourceDefaults';
import { WEEKDAY_NAMES } from './trainingWeek';

export const DIET_CHOICES: { value: Diet; label: string; line: string }[] = [
  { value: 'veg', label: DIET_OPTIONS[0].label, line: 'No meat, fish or eggs' },
  { value: 'egg', label: DIET_OPTIONS[1].label, line: 'Vegetarian, plus eggs' },
  { value: 'nonveg', label: DIET_OPTIONS[2].label, line: 'I eat everything' },
  { value: 'vegan', label: DIET_OPTIONS[3].label, line: 'No animal products' },
  { value: 'jain', label: DIET_OPTIONS[4].label, line: 'No meat, eggs, roots or onion' },
];

export const isDiet = (v: unknown): v is Diet => DIET_CHOICES.some((d) => d.value === v);

/** The diet answer as the two things stored: the restrictions the scanner and planner read, and the choice itself (Non-veg has no restriction). */
export function dietSave(diet: Diet, existing: DietaryRestriction[] = []): { dietaryRestrictions: DietaryRestriction[]; dietChoice: Diet } {
  return { dietaryRestrictions: restrictionsForDiet(diet, existing), dietChoice: diet };
}

export interface OnboardingAnswers {
  name?: string;
  age?: string;
  gender?: string;
  goalChoice?: string;
  styles?: string;
  days?: string;
  diet?: string;
}

/** The profiles row onboarding writes (without the consent timestamps). */
export function buildOnboardingProfile(a: OnboardingAnswers) {
  const styles = cleanStyles((a.styles ?? '').split(',').filter(Boolean));
  const trainingDays = cleanWeekdays((a.days ?? '').split(',').filter(Boolean).map(Number)).map((i) => WEEKDAY_NAMES[i]);
  const age = a.age ? Number(a.age) : null;
  const goal = goalOption(a.goalChoice);
  return {
    name: a.name ?? '',
    age,
    gender: a.gender ?? null,
    goal: goal?.goal ?? 'muscle_gain',
    equipment: equipmentFromStyles(styles),
    personalization_profile: {
      name: a.name ?? '',
      age,
      gender: a.gender ?? null,
      goalChoice: goal?.id ?? 'muscle',
      workoutDefaults: {
        modalities: ['strength' as const],
        activityLevel: 'moderate' as const,
        styles,
        ...(trainingDays.length >= 2 ? { daysPerWeek: trainingDays.length, trainingDays } : {}),
      },
      nutritionDefaults: null,
      ...(isDiet(a.diet) ? dietSave(a.diet) : {}),
    },
  };
}

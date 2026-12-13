import { describe, expect, it } from 'vitest';
import { cueIndexForSet, hasFormContent, toExerciseForm, workedLine } from './exerciseForm';

describe('toExerciseForm', () => {
  it('returns null without form steps, so the strip never renders empty', () => {
    expect(toExerciseForm(null)).toBeNull();
    expect(toExerciseForm({ primary_muscle: 'chest', form_steps: [] })).toBeNull();
    expect(toExerciseForm({ primary_muscle: 'chest', form_steps: ['  ', ''] })).toBeNull();
  });

  it('trims and normalises the fields', () => {
    expect(
      toExerciseForm({
        primary_muscle: ' chest ',
        secondary_muscles: ['triceps', ' shoulders', ''],
        form_steps: ['Grip just outside shoulders', ' Lower to mid-chest ', 'Press up'],
        common_mistake: ' Flaring elbows ',
      })
    ).toEqual({
      primaryMuscle: 'chest',
      secondaryMuscles: ['triceps', 'shoulders'],
      formSteps: ['Grip just outside shoulders', 'Lower to mid-chest', 'Press up'],
      commonMistake: 'Flaring elbows',
    });
  });

  it('tolerates missing optional fields', () => {
    const form = toExerciseForm({ form_steps: ['One'] });
    expect(form).toEqual({ primaryMuscle: null, secondaryMuscles: [], formSteps: ['One'], commonMistake: null });
    expect(hasFormContent(form)).toBe(true);
  });
});

describe('cueIndexForSet', () => {
  it('advances one cue per set and wraps', () => {
    expect([0, 1, 2, 3, 4].map((s) => cueIndexForSet(3, s))).toEqual([0, 1, 2, 0, 1]);
  });

  it('is 0 with no steps or a negative set', () => {
    expect(cueIndexForSet(0, 2)).toBe(0);
    expect(cueIndexForSet(3, -1)).toBe(0);
  });
});

describe('workedLine', () => {
  const f = (primaryMuscle: string | null, secondaryMuscles: string[]) => ({ primaryMuscle, secondaryMuscles, formSteps: [], commonMistake: null });
  it('names the main muscle and the helpers', () => {
    expect(workedLine(f('chest', ['shoulders', 'triceps']))).toBe('Chest, a little shoulders and triceps');
    expect(workedLine(f('quads', ['glutes']))).toBe('Quads, a little glutes');
    expect(workedLine(f('back', ['biceps', 'shoulders', 'forearms']))).toBe('Back, a little biceps, shoulders and forearms');
  });
  it('is just the main muscle with no helpers, and null with none', () => {
    expect(workedLine(f('chest', []))).toBe('Chest');
    expect(workedLine(f(null, ['chest']))).toBeNull();
    expect(workedLine(undefined)).toBeNull();
  });
});

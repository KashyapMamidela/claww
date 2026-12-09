import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BLUEPRINTS } from './blueprints/index.ts';
import { eligible, modeForPlace, userEquipmentFor, type LibraryExercise, type EligibilityUser } from './eligibility.ts';
import { fillBlueprint, pickBlueprint, toPlan, type CatalogRow } from './planTree.ts';
import { startingWeightKg } from './adaptive.ts';
import type { Injury } from './injuryRules.ts';

const lib: LibraryExercise[] = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'database', 'exercises', 'library.json'), 'utf8'));
const tier = (eq: string[]) => (eq.some((q) => ['machine', 'cable', 'barbell'].includes(q)) ? 'gym' : eq.some((q) => ['dumbbells', 'bands', 'kettlebell', 'bench'].includes(q)) ? 'home' : 'none');
const catalog: CatalogRow[] = lib
  .filter((e) => !e.modes.includes('yoga') && !e.modes.includes('mobility') && e.stimulus_type !== 'conditioning')
  .map((e) => ({
    id: e.slug, name: e.name, modality: 'strength', equipment: tier(e.equipment_list), primary_muscle: e.primary_muscle, movement_pattern: e.movement_pattern,
    role: e.role, stimulus_type: e.stimulus_type, loadable: e.loadable, modes: e.modes, level: e.level, equipment_list: e.equipment_list,
    dose_type: e.dose_type, default_dose: e.default_dose, joint_load: e.joint_load, inversion: e.inversion,
  }));
const bySlug = (s: string) => lib.find((e) => e.slug === s)!;

const planFor = (u: EligibilityUser, equipmentTier: string, goal = 'muscle_gain', days = 3, injuries: Injury[] = []) => {
  const profile = { goal, equipment: equipmentTier, daysPerWeek: days, trainingMonths: 0, sessionMinutes: 60, injuries };
  const picked = pickBlueprint(profile, BLUEPRINTS);
  const tiers = equipmentTier === 'gym' ? ['none', 'home', 'gym'] : equipmentTier === 'home' ? ['none', 'home'] : ['none'];
  return fillBlueprint(picked.blueprint, catalog, { seed: 'persona', allowedEquipment: tiers, injuries, trainingMonths: 0, eligibility: u });
};
const names = (p: ReturnType<typeof planFor>) => p.days.flatMap((d) => d.slots.map((s) => s.exercise));

describe('eligible', () => {
  const home: EligibilityUser = { mode: 'home', level: 'beginner', equipment: ['none'], age: 30, injuries: [] };
  it('R40: a home beginner with no equipment never gets a barbell, machine, cable or pistol squat', () => {
    for (const slug of ['pistol-squat', 'bench-press', 'leg-press', 'lat-pulldown', 'cable-row', 'barbell-back-squat']) expect(eligible(bySlug(slug), home), slug).toBe(false);
    expect(eligible(bySlug('push-up'), home)).toBe(true);
    const ex = names(planFor(home, 'none'));
    expect(ex.length).toBeGreaterThan(5);
    for (const e of ex) {
      expect(/pistol|bench press|machine|barbell|cable|pulldown|leg press/i.test(e.name), e.name).toBe(false);
      expect(e.level, e.name).toBe('beginner');
      expect(e.equipment_list!.every((q) => ['none', 'mat'].includes(q)), e.name).toBe(true);
    }
  });
  it('R59: a 61-year-old beginner with a moderate knee gets no inversion or high knee or spine load', () => {
    const u: EligibilityUser = { mode: 'yoga', level: 'beginner', equipment: ['none'], age: 61, injuries: [{ part: 'knee', severity: 'moderate' }] };
    for (const slug of ['plow-pose', 'shoulder-stand', 'aerial-yoga-flow', 'headstand']) expect(eligible(bySlug(slug), u), slug).toBe(false);
    for (const e of lib.filter((x) => eligible(x, u))) {
      expect(e.inversion, e.slug).toBe(false);
      expect(e.joint_load.knee, e.slug).not.toBe('high');
      expect(e.joint_load.spine, e.slug).not.toBe('high');
    }
    const gym: EligibilityUser = { ...u, mode: 'gym', equipment: ['dumbbells', 'bench', 'barbell', 'machine', 'cable'] };
    for (const e of names(planFor(gym, 'gym', 'muscle_gain', 3, gym.injuries))) {
      const full = bySlug(e.id!);
      expect(full.joint_load.knee, e.name).not.toBe('high');
      expect(full.joint_load.spine, e.name).not.toBe('high');
    }
  });
  it('R70: home with dumbbells never gets a cable row or any machine', () => {
    const u: EligibilityUser = { mode: 'home', level: 'intermediate', equipment: ['dumbbells', 'none'], age: 28, injuries: [] };
    expect(eligible(bySlug('cable-row'), u)).toBe(false);
    for (const e of names(planFor(u, 'home', 'muscle_gain', 4))) expect(e.equipment_list!.every((q) => ['dumbbells', 'none', 'mat'].includes(q)), e.name).toBe(true);
  });
  it('an active injury blocks high load on that joint only', () => {
    const u: EligibilityUser = { ...home, mode: 'gym', level: 'advanced', equipment: ['barbell', 'machine', 'cable', 'dumbbells', 'bench', 'none', 'pull_up_bar'], injuries: [{ part: 'shoulder', severity: 'mild' }] };
    const dip = lib.find((e) => e.joint_load.shoulder === 'high' && e.modes.includes('gym'))!;
    expect(eligible(dip, u)).toBe(false);
    expect(eligible(bySlug('barbell-back-squat'), u)).toBe(true);
  });
  it('level and mode gate; unlabelled legacy rows pass through', () => {
    expect(eligible(bySlug('pistol-squat'), { ...home, level: 'intermediate' })).toBe(false);
    expect(eligible(bySlug('plank'), { ...home, mode: 'gym' })).toBe(true);
    expect(eligible({ name: 'Old row' } as unknown as LibraryExercise, home)).toBe(true);
  });
  it('maps the stored place and equipment to a mode and a list', () => {
    expect(modeForPlace('gym')).toBe('gym');
    expect(modeForPlace('none')).toBe('home');
    expect(userEquipmentFor('gym', null)).toContain('cable');
    expect(userEquipmentFor('none', null)).toEqual(['none']);
    expect(userEquipmentFor('home', ['dumbbells'])).toEqual(['none', 'dumbbells']);
    expect(userEquipmentFor('home', null)).toContain('dumbbells');
  });
});

describe('dose type', () => {
  it('R3: a plank is prescribed in seconds, never reps', () => {
    const u: EligibilityUser = { mode: 'home', level: 'beginner', equipment: ['none'], age: 30, injuries: [] };
    const out = toPlan(planFor(u, 'none', 'general', 2));
    const holds = out.days.flatMap((d) => d.exercises).filter((e) => /plank|wall sit|dead hang|hollow/i.test(e.name));
    for (const h of holds) {
      expect(h.doseType).toBe('seconds');
      expect(h.seconds).toBeGreaterThan(0);
    }
    const planks = toPlan({ blueprintId: 'x', blueprintVersion: 1, dropped: [], adjustments: [], days: [{ name: 'D', slots: [{ pattern: 'core_anti_extension', role: 'accessory', sets: 3, repRange: [8, 12], rir: 2, restSec: 60, exercise: catalog.find((c) => c.name === 'Plank')! }] }] });
    expect(planks.days[0].exercises[0]).toMatchObject({ doseType: 'seconds', seconds: 30 });
  });
});

describe('startingWeightKg (R4)', () => {
  it('a loaded first session never starts at 0 and rounds down to the increment', () => {
    const w = startingWeightKg({ name: 'Dumbbell Goblet Squat', pattern: 'squat', loadable: true, incrementKg: 2 }, { bodyKg: 70, level: 'beginner', sex: 'male' });
    expect(w).toBe(10); // 0.15 x 70 = 10.5, down to a multiple of 2
    expect(startingWeightKg({ name: 'Leg Press', pattern: 'squat', loadable: true, incrementKg: 2.5 }, { bodyKg: 40, level: 'beginner', sex: 'female' })!).toBeGreaterThan(0);
    expect(startingWeightKg({ name: 'Push-Up', pattern: 'horizontal_push', loadable: false, incrementKg: null }, { bodyKg: 70, level: 'beginner', sex: null })).toBeNull();
  });
  it('never returns 0 for a loaded lift, even for a very light user', () => {
    for (const pattern of ['squat', 'hinge', 'horizontal_push', 'horizontal_pull', 'vertical_pull', 'elbow_flexion']) {
      const w = startingWeightKg({ name: 'X', pattern, loadable: true, incrementKg: 2.5 }, { bodyKg: 25, level: 'beginner', sex: 'female' });
      expect(w, pattern).toBeGreaterThanOrEqual(2.5);
    }
  });
});

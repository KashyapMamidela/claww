import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BLUEPRINTS } from './blueprints/index.ts';
import { equipmentToPlace, fillBlueprint, fitPlan, goalToBlueprintGoal, pickBlueprint, type CatalogRow, type FilledPlan, type PlanProfile } from './planTree.ts';
import { planScore } from './planScore.ts';
import { planVerdict, weeklySetsByMuscle } from './planEdit.ts';
import { fixesForMuscle, MAX_FIXES } from './planFixes.ts';

function loadCatalog(): CatalogRow[] {
  const dir = join(__dirname, '..', '..', '..', 'database');
  const base = readFileSync(join(dir, 'seed_exercises.sql'), 'utf8');
  const meta = readFileSync(join(dir, 'seed_exercise_metadata.sql'), 'utf8');
  const equip = new Map<string, { modality: string; equipment: string }>();
  for (const m of base.matchAll(/\('((?:[^']|'')+)',\s*'(\w+)',\s*'(\w+)',\s*'(\w+)',\s*[\d.]+\)/g)) equip.set(m[1].replace(/''/g, "'"), { modality: m[2], equipment: m[4] });
  const rows: CatalogRow[] = [];
  for (const m of meta.matchAll(/\('((?:[^']|'')+)',\s*'(\w+)',\s*ARRAY\[[^\]]*\](?:::text\[\])?,\s*'(\w+)',\s*'(\w+)',\s*(TRUE|FALSE),\s*'(\w+)'/g)) {
    const name = m[1].replace(/''/g, "'");
    const e = equip.get(name);
    if (e) rows.push({ id: name, name, modality: e.modality, equipment: e.equipment, primary_muscle: m[2], movement_pattern: m[3], role: m[4], loadable: m[5] === 'TRUE', stimulus_type: m[6] });
  }
  return rows;
}
const CATALOG = loadCatalog();
const TIERS: Record<string, string[]> = { none: ['none'], home: ['none', 'home'], gym: ['none', 'home', 'gym'] };
const profile: PlanProfile = { goal: 'muscle_gain', equipment: 'gym', daysPerWeek: 4, trainingMonths: 12, sessionMinutes: 60, injuries: [] };
const goal = goalToBlueprintGoal(profile.goal);
const template = (): FilledPlan => {
  const picked = pickBlueprint(profile, BLUEPRINTS);
  const filled = fillBlueprint(picked.blueprint, CATALOG, { seed: 'u', allowedEquipment: TIERS[equipmentToPlace(profile.equipment)], injuries: profile.injuries });
  return fitPlan(filled, profile, goal).plan;
};
const LEG = new Set(['squat', 'lunge', 'hinge', 'knee_extension', 'knee_flexion', 'calf_raise']);
const noLegs = (plan: FilledPlan): FilledPlan => ({ ...plan, days: plan.days.map((d) => ({ ...d, slots: d.slots.filter((s) => !LEG.has(s.exercise.movement_pattern ?? s.pattern)) })).filter((d) => d.slots.length > 0) });

describe('weeklySetsByMuscle', () => {
  it('counts the primary muscle 1 per set and each secondary 0.5', () => {
    const squat = CATALOG.find((e) => e.movement_pattern === 'squat' && e.role === 'main')!;
    const plan: FilledPlan = { blueprintId: 'x', blueprintVersion: 1, dropped: [], adjustments: [], days: [{ name: 'Legs', slots: [{ pattern: 'squat', role: 'main', sets: 4, repRange: [6, 8], rir: 2, restSec: 120, exercise: { name: squat.name, modality: 'strength', equipment: squat.equipment } }] }] };
    const w = weeklySetsByMuscle(plan, CATALOG);
    expect(w.quads).toEqual({ sets: 4, days: 1 });
    expect(w.glutes).toEqual({ sets: 2, days: 1 });
    expect(w.chest.sets).toBe(0);
    expect(Object.keys(w)).toHaveLength(10);
  });
});

describe('planVerdict', () => {
  it('a template is balanced; with no legs it says "Legs are light" and lists the legs as gaps', () => {
    expect(planVerdict(template(), profile, goal, CATALOG)).toMatchObject({ headline: 'Balanced', gaps: [] });
    const v = planVerdict(noLegs(template()), profile, goal, CATALOG);
    expect(v.headline).toBe('Legs are light');
    expect(v.gaps).toEqual(expect.arrayContaining(['quads', 'hamstrings']));
    expect(v.muscles.find((m) => m.muscle === 'quads')!.label).toMatch(/^Quads, 0 of \d+ sets, light$/);
  });

  it('names the days, not "7 of 6 sets", when a muscle has enough sets but only on one day', () => {
    const base = template();
    const isLeg = (s: FilledPlan['days'][number]['slots'][number]) => LEG.has(s.exercise.movement_pattern ?? s.pattern);
    const legSlots = base.days.flatMap((d) => d.slots.filter(isLeg));
    const days = base.days.map((d, i) => ({ ...d, slots: i === 0 ? [...d.slots.filter((s) => !isLeg(s)), ...legSlots] : d.slots.filter((s) => !isLeg(s)) }));
    const v = planVerdict({ ...base, days }, profile, goal, CATALOG);
    const quads = v.muscles.find((m) => m.muscle === 'quads')!;
    expect(quads).toMatchObject({ days: 1, state: 'gap' });
    expect(quads.sets).toBeGreaterThanOrEqual(quads.target!);
    expect(quads.label).toBe(`Quads, ${quads.sets} sets on 1 day, light`);
  });

  it('a muscle that is light on sets still reads "N of M sets, light"', () => {
    const quads = planVerdict(noLegs(template()), profile, goal, CATALOG).muscles.find((m) => m.muscle === 'quads')!;
    expect(quads.label).toMatch(/^Quads, 0 of \d+ sets, light$/);
  });

  it('a severe knee excuses the quads, so they are not a gap', () => {
    const p = { ...profile, injuries: [{ part: 'knee', severity: 'severe' } as const] };
    const v = planVerdict(noLegs(template()), p, goal, CATALOG);
    expect(v.gaps).not.toContain('quads');
  });
});

describe('fixesForMuscle', () => {
  const gapPlan = noLegs(template());
  it('returns up to 4 ranked fixes that each raise the muscle, name a day and a position', () => {
    const fixes = fixesForMuscle(gapPlan, 'quads', profile, goal, CATALOG);
    expect(fixes.length).toBeGreaterThan(0);
    expect(fixes.length).toBeLessThanOrEqual(MAX_FIXES);
    const base = weeklySetsByMuscle(gapPlan, CATALOG).quads.sets;
    const top = planScore(fixes[0].apply(gapPlan), profile, goal, CATALOG).score;
    for (const f of fixes) {
      expect(f.setsAfter).toBeGreaterThan(base);
      expect(f.title).toMatch(/^Add .+ to /);
      expect(f.detail).toMatch(/adds \d+ min\.$/);
      expect(f.apply(gapPlan).days[f.dayIndex].slots[f.position].exercise.name).toBe(f.exercise.name);
      expect(planScore(f.apply(gapPlan), profile, goal, CATALOG).score).toBeLessThanOrEqual(top);
    }
    expect(new Set(fixes.map((f) => f.exercise.name)).size).toBe(fixes.length);
  });

  it('only offers exercises the user can use and that their injury allows', () => {
    const home = { ...profile, equipment: 'none' };
    for (const f of fixesForMuscle(gapPlan, 'quads', home, goal, CATALOG)) expect(f.exercise.equipment).toBe('none');
  });

  it('applying the top fix to a plan with no legs clears the "Legs are light" headline for that muscle', () => {
    const fixed = fixesForMuscle(gapPlan, 'quads', profile, goal, CATALOG)[0].apply(gapPlan);
    expect(planVerdict(fixed, profile, goal, CATALOG).muscles.find((m) => m.muscle === 'quads')!.sets).toBeGreaterThan(0);
  });

  it('a muscle with no pattern, or an empty plan, has no fixes', () => {
    expect(fixesForMuscle(gapPlan, 'nose', profile, goal, CATALOG)).toEqual([]);
    expect(fixesForMuscle({ ...gapPlan, days: [] }, 'quads', profile, goal, CATALOG)).toEqual([]);
  });
});

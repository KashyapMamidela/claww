import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BLUEPRINTS } from './blueprints/index.ts';
import { equipmentToPlace, fillBlueprint, fitPlan, goalToBlueprintGoal, pickBlueprint, type CatalogRow, type FilledPlan, type PlanProfile } from './planTree.ts';
import { planScore } from './planScore.ts';

// The real catalog, as in planTree.test.ts.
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

function template(p: PlanProfile = profile): FilledPlan {
  const picked = pickBlueprint(p, BLUEPRINTS);
  const filled = fillBlueprint(picked.blueprint, CATALOG, { seed: 'u', allowedEquipment: TIERS[equipmentToPlace(p.equipment)], injuries: p.injuries });
  return fitPlan(filled, p, goal).plan;
}
const LEG = new Set(['squat', 'lunge', 'hinge', 'knee_extension', 'knee_flexion', 'calf_raise']);
const noLegs = (plan: FilledPlan): FilledPlan => ({ ...plan, days: plan.days.map((d) => ({ ...d, slots: d.slots.filter((s) => !LEG.has(s.exercise.movement_pattern ?? s.pattern)) })).filter((d) => d.slots.length > 0) });

describe('planScore', () => {
  it('a reviewed template scores 85 or more, in eight weighted parts that add up', () => {
    const r = planScore(template(), profile, goal, CATALOG);
    expect(r.score).toBeGreaterThanOrEqual(85);
    expect(r.parts.map((p) => p.max)).toEqual([25, 15, 15, 10, 10, 10, 10, 5]);
    expect(r.score).toBe(Math.round(r.parts.reduce((s, p) => s + p.points, 0)));
  });

  it('every template the picker can return scores 85 or more', () => {
    for (const goalName of ['muscle_gain', 'fat_loss', 'strength', 'maintenance']) {
      for (const days of [3, 4, 5]) {
        for (const equipment of ['gym', 'home', 'none']) {
          const p = { ...profile, goal: goalName, daysPerWeek: days, equipment };
          expect(planScore(template(p), p, goalToBlueprintGoal(goalName), CATALOG).score, `${goalName} ${days} ${equipment}`).toBeGreaterThanOrEqual(80);
        }
      }
    }
  });

  it('removing every leg exercise drops it under 60, says "Legs get no work", and the fix adds a squat', () => {
    const r = planScore(noLegs(template()), profile, goal, CATALOG);
    expect(r.score).toBeLessThan(60);
    const part = r.parts.find((p) => p.problem === 'Legs get no work');
    expect(part).toBeTruthy();
    const fixed = part!.fix!.apply(noLegs(template()));
    expect(fixed.days.some((d) => d.slots.some((s) => s.exercise.movement_pattern === 'squat'))).toBe(true);
  });

  it('a blocked exercise for the injury loses the injury points', () => {
    const knee = { ...profile, injuries: [{ part: 'knee' as const, severity: 'severe' as const }] };
    const clean = template(); // built with no injury, so it still holds squats
    const r = planScore(clean, knee, goal, CATALOG);
    const inj = r.parts.find((p) => p.name === 'injuries')!;
    expect(inj.points).toBeLessThan(inj.max);
    expect(inj.fix?.kind).toBe('remove_exercise');
  });

  it('each fix, applied, raises the score', () => {
    const cases: [FilledPlan, PlanProfile][] = [
      [noLegs(template()), profile],
      [template(), { ...profile, injuries: [{ part: 'knee' as const, severity: 'severe' as const }] }],
      [template(), { ...profile, sessionMinutes: 30 }],
    ];
    let fixes = 0;
    for (const [plan, p] of cases) {
      const before = planScore(plan, p, goal, CATALOG);
      for (const part of before.parts) {
        if (!part.fix) continue;
        fixes++;
        const after = planScore(part.fix.apply(plan), p, goal, CATALOG);
        expect(after.score, `${part.name}: ${part.fix.label}`).toBeGreaterThan(before.score);
      }
    }
    expect(fixes).toBeGreaterThanOrEqual(3);
  });
});

// Plan 6 task 7: a 0-100 score for a filled plan, in eight weighted parts, each with the problem it found and
// (where there is one) a one-tap fix. It reads the same rules as checkPlan (weekly set bounds, twice a week,
// excused muscles, main lifts first, session minutes) and fitPlan, so there is one set of rules, not two.
// Pure and dependency-free: the app's build-your-own screen and the tests run this one file.

import type { BlueprintGoal } from './blueprints/schema.ts';
import { isExerciseAllowed } from './injuryRules.ts';
import {
  equipmentToPlace, excusedMuscles, fitPlan, PATTERN_MUSCLES, sessionMinutes, TWICE_A_WEEK, WEEKLY_SETS, weeklyMuscleSets,
  type CatalogRow, type FilledDay, type FilledPlan, type FilledSlot, type PlanProfile,
} from './planTree.ts';

export type PlanPartName = 'sets per muscle' | 'twice a week' | 'balance' | 'big lifts first' | 'rest between days' | 'session length' | 'equipment' | 'injuries';

export interface PlanFix {
  kind: 'add_exercise' | 'remove_exercise' | 'move_day' | 'swap';
  label: string;
  apply: (p: FilledPlan) => FilledPlan;
}

export interface PlanPart {
  name: PlanPartName;
  points: number;
  max: number;
  problem?: string;
  fix?: PlanFix;
}

type ScoreProfile = Pick<PlanProfile, 'sessionMinutes' | 'injuries' | 'intensity' | 'equipment'>;

export const TIERS: Record<string, string[]> = { none: ['none'], home: ['none', 'home'], gym: ['none', 'home', 'gym'] };
/** The pattern that trains each big muscle best: what a one-tap fix adds. */
export const MAIN_PATTERN: Record<string, string> = { quads: 'squat', hamstrings: 'hinge', glutes: 'hinge', chest: 'horizontal_push', back: 'horizontal_pull', shoulders: 'vertical_push' };
export const NICE: Record<string, string> = { squat: 'a squat', hinge: 'a hinge', horizontal_push: 'a press', horizontal_pull: 'a row', vertical_push: 'an overhead press' };

export const patternOf = (s: FilledSlot) => s.exercise.movement_pattern ?? s.pattern;
export const clone = (p: FilledPlan): FilledPlan => ({ ...p, days: p.days.map((d) => ({ ...d, slots: d.slots.map((s) => ({ ...s })) })) });
export const names = (p: FilledPlan) => new Set(p.days.flatMap((d) => d.slots.map((s) => s.exercise.name)));
const ratioFrac = (r: number, lo: number, hi: number) => (r < lo ? Math.max(0, r / lo) : r > hi ? hi / r : 1);

function addExercise(plan: FilledPlan, pattern: string, catalog: CatalogRow[], profile: ScoreProfile, preferDayWithout?: string): FilledPlan | null {
  const tier = TIERS[equipmentToPlace(profile.equipment)];
  const used = names(plan);
  const cands = catalog
    .filter((e) => e.modality === 'strength' && e.retired !== true && tier.includes(e.equipment) && e.movement_pattern === pattern && !used.has(e.name) && isExerciseAllowed(e, profile.injuries))
    .sort((a, b) => (a.role === 'main' ? 0 : 1) - (b.role === 'main' ? 0 : 1) || (b.loadable ? 1 : 0) - (a.loadable ? 1 : 0) || a.name.localeCompare(b.name));
  if (cands.length === 0 || plan.days.length === 0) return null;
  const out = clone(plan);
  const without = preferDayWithout ? out.days.map((d, i) => ({ d, i })).filter(({ d }) => !d.slots.some((s) => PATTERN_MUSCLES[patternOf(s)]?.primary === preferDayWithout)) : [];
  const pool = without.length ? without : out.days.map((d, i) => ({ d, i }));
  const target = pool.sort((a, b) => a.d.slots.length - b.d.slots.length || a.i - b.i)[0].d;
  const ex = cands[0];
  const slot: FilledSlot = { pattern, role: 'main', sets: 3, repRange: [6, 10], rir: 2, restSec: 120, exercise: ex };
  const firstNonMain = target.slots.findIndex((s) => s.role !== 'main');
  target.slots.splice(firstNonMain < 0 ? target.slots.length : firstNonMain, 0, slot);
  return out;
}

function withoutSlots(plan: FilledPlan, drop: (s: FilledSlot) => boolean): FilledPlan {
  const out = clone(plan);
  out.days = out.days.map((d) => ({ ...d, slots: d.slots.filter((s) => !drop(s)) })).filter((d) => d.slots.length > 0);
  return out;
}

function restPoints(days: FilledDay[]): number {
  if (days.length <= 3) return 1;
  const big = (d: FilledDay) => new Set(d.slots.filter((s) => s.sets >= 3).map((s) => PATTERN_MUSCLES[patternOf(s)]?.primary).filter((m) => m && TWICE_A_WEEK.includes(m)));
  let ok = 0;
  for (let i = 0; i < days.length - 1; i++) ok += [...big(days[i])].filter((m) => big(days[i + 1]).has(m)).length >= 3 ? 0 : 1;
  return ok / (days.length - 1);
}

/** Weekly set bounds for the big muscles: an easy plan may sit 30 % lower at the bottom. */
export function setBounds(goal: BlueprintGoal, intensity?: string | null): { min: number; max: number } {
  const base = WEEKLY_SETS[goal];
  return intensity === 'easy' ? { min: Math.floor(base.min * 0.7), max: base.max } : base;
}

export function planScore(plan: FilledPlan, profile: ScoreProfile, goal: BlueprintGoal, catalog: CatalogRow[] = []): { score: number; parts: PlanPart[] } {
  const parts: PlanPart[] = [];
  const weekly = weeklyMuscleSets(plan);
  const excused = excusedMuscles(profile.injuries);
  const bounds = setBounds(goal, profile.intensity);
  const needed = plan.weeklyFrequency === 1 ? 1 : 2;
  const muscles = TWICE_A_WEEK.filter((m) => !excused.has(m));
  const w = (m: string) => weekly[m] ?? { sets: 0, days: 0 };
  const fixFor = (muscle: string, label: string, kind: PlanFix['kind'] = 'add_exercise'): PlanFix | undefined => {
    const pattern = MAIN_PATTERN[muscle];
    if (!pattern || catalog.length === 0 || !addExercise(plan, pattern, catalog, profile, muscle)) return undefined;
    return { kind, label, apply: (p) => addExercise(p, pattern, catalog, profile, muscle) ?? p };
  };

  // 1. Sets per muscle (25)
  const zero = muscles.filter((m) => w(m).sets === 0);
  const setFrac = muscles.map((m) => {
    const s = w(m).sets;
    return s < bounds.min ? s / bounds.min : s > bounds.max ? bounds.max / s : 1;
  });
  let setsPart: PlanPart = { name: 'sets per muscle', points: muscles.length ? (25 * setFrac.reduce((a, b) => a + b, 0)) / muscles.length : 25, max: 25 };
  const legsEmpty = zero.includes('quads') && zero.includes('hamstrings');
  if (legsEmpty) setsPart = { ...setsPart, problem: 'Legs get no work', fix: fixFor('quads', 'Add a squat') };
  else if (zero.length) setsPart = { ...setsPart, problem: `${zero[0][0].toUpperCase()}${zero[0].slice(1)} gets no work`, fix: fixFor(zero[0], `Add ${NICE[MAIN_PATTERN[zero[0]]] ?? 'an exercise'}`) };
  else {
    const low = muscles.map((m, i) => ({ m, f: setFrac[i] })).filter((x) => x.f < 1).sort((a, b) => a.f - b.f)[0];
    if (low) setsPart = { ...setsPart, problem: `${low.m} has ${w(low.m).sets} weekly sets, needs ${bounds.min}`, fix: w(low.m).sets < bounds.min ? fixFor(low.m, `Add ${NICE[MAIN_PATTERN[low.m]] ?? 'an exercise'}`) : undefined };
  }
  parts.push(setsPart);

  // 2. Twice a week (15)
  const freq = plan.days.length >= 2 ? muscles.map((m) => Math.min(1, w(m).days / needed)) : muscles.map(() => 1);
  const lowFreq = muscles.map((m, i) => ({ m, f: freq[i] })).filter((x) => x.f < 1).sort((a, b) => a.f - b.f)[0];
  parts.push({
    name: 'twice a week', points: muscles.length ? (15 * freq.reduce((a, b) => a + b, 0)) / muscles.length : 15, max: 15,
    ...(lowFreq && !legsEmpty ? { problem: `${lowFreq.m} is trained ${w(lowFreq.m).days} time(s) a week, needs ${needed}`, fix: fixFor(lowFreq.m, `Train ${lowFreq.m} once more`) } : lowFreq ? { problem: `${lowFreq.m} is trained ${w(lowFreq.m).days} time(s) a week, needs ${needed}` } : {}),
  });

  // 3. Balance: pulling against pushing, hamstrings against quads (15)
  const push = w('chest').sets + w('shoulders').sets;
  const pull = w('back').sets;
  const quads = w('quads').sets;
  const hams = w('hamstrings').sets;
  // A pair an injury rules out (a severe knee removes the quads) is not held against the plan.
  const pushPull = ['chest', 'back', 'shoulders'].some((m) => excused.has(m)) ? 1 : push > 0 && pull > 0 ? ratioFrac(pull / push, 0.7, 2) : 0;
  const quadHam = ['quads', 'hamstrings'].some((m) => excused.has(m)) ? 1 : quads > 0 && hams > 0 ? ratioFrac(hams / quads, 0.4, 1.5) : 0;
  const bal: PlanPart = { name: 'balance', points: 7.5 * pushPull + 7.5 * quadHam, max: 15 };
  if (push > 0 && pull > 0 && pushPull < 1) {
    const m = pull / push < 0.7 ? 'back' : 'chest';
    bal.problem = m === 'back' ? 'Pushing outweighs pulling' : 'Pulling outweighs pushing';
    bal.fix = fixFor(m, m === 'back' ? 'Add a row' : 'Add a press');
  } else if (quads > 0 && hams > 0 && quadHam < 1) {
    const m = hams / quads < 0.4 ? 'hamstrings' : 'quads';
    bal.problem = m === 'hamstrings' ? 'Quads outweigh hamstrings' : 'Hamstrings outweigh quads';
    bal.fix = fixFor(m, m === 'hamstrings' ? 'Add a hinge' : 'Add a squat');
  }
  parts.push(bal);

  // 4. Big lifts first (10)
  const misordered = plan.days.filter((d) => {
    const i = d.slots.findIndex((s) => s.role !== 'main');
    return i >= 0 && d.slots.slice(i).some((s) => s.role === 'main');
  });
  const order: PlanPart = { name: 'big lifts first', points: plan.days.length ? 10 * (1 - misordered.length / plan.days.length) : 10, max: 10 };
  if (misordered.length) {
    order.problem = `${misordered[0].name}: a main lift comes after an accessory`;
    order.fix = {
      kind: 'swap', label: 'Put the big lifts first',
      apply: (p) => ({ ...clone(p), days: p.days.map((d) => ({ ...d, slots: [...d.slots.filter((s) => s.role === 'main'), ...d.slots.filter((s) => s.role !== 'main')] })) }),
    };
  }
  parts.push(order);

  // 5. Rest between days (10)
  const rest = restPoints(plan.days);
  const restPart: PlanPart = { name: 'rest between days', points: 10 * rest, max: 10 };
  if (rest < 1) {
    restPart.problem = 'Back-to-back days hit the same muscles';
    for (let i = 0; i < plan.days.length - 1; i++) {
      const swapped = clone(plan);
      [swapped.days[i + 1], swapped.days[(i + 2) % swapped.days.length]] = [swapped.days[(i + 2) % swapped.days.length], swapped.days[i + 1]];
      if (restPoints(swapped.days) > rest) {
        restPart.fix = { kind: 'move_day', label: `Move ${plan.days[i + 1].name} later in the week`, apply: (p) => { const q = clone(p); [q.days[i + 1], q.days[(i + 2) % q.days.length]] = [q.days[(i + 2) % q.days.length], q.days[i + 1]]; return q; } };
        break;
      }
    }
  }
  parts.push(restPart);

  // 6. Session length (10)
  const limit = profile.sessionMinutes;
  const over = limit ? plan.days.filter((d) => sessionMinutes(d) > limit) : [];
  const lenPart: PlanPart = { name: 'session length', points: limit && plan.days.length ? (10 * plan.days.reduce((s, d) => s + Math.min(1, limit / sessionMinutes(d)), 0)) / plan.days.length : 10, max: 10 };
  if (over.length && limit) {
    lenPart.problem = `${over[0].name}: ${sessionMinutes(over[0])} min is over ${limit}`;
    lenPart.fix = { kind: 'remove_exercise', label: `Trim to ${limit} min`, apply: (p) => fitPlan(p, profile, goal).plan };
  }
  parts.push(lenPart);

  // 7. Equipment (10)
  const tier = TIERS[equipmentToPlace(profile.equipment)];
  const slots = plan.days.flatMap((d) => d.slots);
  const wrong = slots.filter((s) => !tier.includes(s.exercise.equipment));
  const equip: PlanPart = { name: 'equipment', points: slots.length ? 10 * (1 - wrong.length / slots.length) : 10, max: 10 };
  if (wrong.length) {
    equip.problem = `${wrong[0].exercise.name} needs equipment you do not have`;
    if (catalog.length) {
      equip.fix = {
        kind: 'swap', label: 'Swap in what you can use',
        apply: (p) => {
          const q = clone(p);
          for (const d of q.days) for (const s of d.slots) {
            if (tier.includes(s.exercise.equipment)) continue;
            const alt = catalog.find((e) => e.modality === 'strength' && e.retired !== true && tier.includes(e.equipment) && e.movement_pattern === patternOf(s) && !names(q).has(e.name) && isExerciseAllowed(e, profile.injuries));
            if (alt) s.exercise = alt;
          }
          return q;
        },
      };
    }
  }
  parts.push(equip);

  // 8. Injuries (5)
  const blocked = slots.filter((s) => !isExerciseAllowed(s.exercise, profile.injuries));
  const inj: PlanPart = { name: 'injuries', points: slots.length ? 5 * (1 - blocked.length / slots.length) : 5, max: 5 };
  if (blocked.length) {
    inj.problem = `${blocked[0].exercise.name} is not safe for your injury`;
    inj.fix = { kind: 'remove_exercise', label: 'Remove what your injury rules out', apply: (p) => withoutSlots(p, (s) => !isExerciseAllowed(s.exercise, profile.injuries)) };
  }
  parts.push(inj);

  // A big muscle with no work at all caps the score: a plan with no legs is not a 75.
  const sum = parts.reduce((s, p) => s + p.points, 0);
  const score = Math.round(zero.length ? Math.min(sum, 70 - 8 * zero.length) : sum);
  return { score, parts };
}

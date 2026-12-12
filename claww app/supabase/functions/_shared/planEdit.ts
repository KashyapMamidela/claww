// Plan 6 task 8: the body verdict for editing a plan in place. Pure and dependency-free, built on planTree's
// weeklyMuscleSets (primary 1 set, secondary 0.5) and planScore's bounds, so there is one set of rules.
// The body map lights `covered` muscles blue and `gap` muscles amber; the headline says it in words.

import type { BlueprintGoal } from './blueprints/schema.ts';
import { setBounds } from './planScore.ts';
import { excusedMuscles, TWICE_A_WEEK, weeklyMuscleSets, type CatalogRow, type FilledPlan, type PlanProfile } from './planTree.ts';

/** The ten muscles the body map draws. */
export const BODY_MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'core', 'quads', 'hamstrings', 'glutes', 'calves'] as const;
export type BodyMuscle = (typeof BODY_MUSCLES)[number];

type VerdictProfile = Pick<PlanProfile, 'injuries' | 'intensity'>;

/**
 * Effective weekly sets per body muscle: the primary muscle counts 1 per set, each secondary 0.5. Each slot's exercise
 * is looked up in the catalog by name first, so a plan whose rows lack movement_pattern still counts correctly.
 */
export function weeklySetsByMuscle(plan: FilledPlan, catalog: CatalogRow[] = []): Record<BodyMuscle, { sets: number; days: number }> {
  const byName = new Map(catalog.map((e) => [e.name, e]));
  const hydrated: FilledPlan = { ...plan, days: plan.days.map((d) => ({ ...d, slots: d.slots.map((s) => ({ ...s, exercise: { ...s.exercise, ...(byName.get(s.exercise.name) ?? {}) } })) })) };
  const raw = weeklyMuscleSets(hydrated);
  const out = {} as Record<BodyMuscle, { sets: number; days: number }>;
  for (const m of BODY_MUSCLES) out[m] = raw[m] ?? { sets: 0, days: 0 };
  return out;
}

export type MuscleState = 'covered' | 'gap' | 'none';

export interface MuscleVerdict {
  muscle: BodyMuscle;
  sets: number;
  days: number;
  /** Weekly sets a big muscle needs; null for the small ones (arms, core, calves), which have no target. */
  target: number | null;
  /** covered = blue, gap = amber, none = a small muscle with no work (left unlit). */
  state: MuscleState;
  /** "Quads, 3 of 10 sets, light" */
  label: string;
}

export interface Verdict {
  muscles: MuscleVerdict[];
  gaps: BodyMuscle[];
  /** "Legs are light", "Chest is light", "3 muscles are light" or "Balanced". */
  headline: string;
  /** The small line under it. */
  sub: string;
}

const LEGS: BodyMuscle[] = ['quads', 'hamstrings', 'glutes'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function planVerdict(plan: FilledPlan, profile: VerdictProfile, goal: BlueprintGoal, catalog: CatalogRow[] = []): Verdict {
  const weekly = weeklySetsByMuscle(plan, catalog);
  const excused = excusedMuscles(profile.injuries);
  const { min } = setBounds(goal, profile.intensity);
  const needed = plan.weeklyFrequency === 1 ? 1 : 2;
  const muscles: MuscleVerdict[] = BODY_MUSCLES.map((muscle) => {
    const { sets, days } = weekly[muscle];
    const big = TWICE_A_WEEK.includes(muscle) && !excused.has(muscle);
    const light = big && (sets < min || (plan.days.length >= 2 && days < needed));
    const state: MuscleState = light ? 'gap' : sets > 0 ? 'covered' : 'none';
    // Enough sets but spread over too few days: say so, instead of "7 of 6 sets, light".
    const rare = light && sets >= min;
    const label = big ? (rare ? `${cap(muscle)}, ${fmt(sets)} sets on ${days} day${days === 1 ? '' : 's'}, light` : `${cap(muscle)}, ${fmt(sets)} of ${min} sets, ${light ? 'light' : 'covered'}`) : `${cap(muscle)}, ${fmt(sets)} sets`;
    return { muscle, sets, days, target: big ? min : null, state, label };
  });
  const gaps = muscles.filter((m) => m.state === 'gap').map((m) => m.muscle);
  let headline = 'Balanced';
  if (gaps.length > 0) {
    const legs = LEGS.filter((m) => gaps.includes(m));
    headline = legs.length >= 2 ? 'Legs are light' : gaps.length === 1 ? `${cap(gaps[0])} is light` : `${gaps.length} muscles are light`;
  }
  const sub = gaps.length === 0 ? 'Every muscle covered' : legs(gaps) ? 'Everything else is covered' : 'The rest is covered';
  return { muscles, gaps, headline, sub };
}

const legs = (gaps: BodyMuscle[]) => LEGS.filter((m) => gaps.includes(m)).length >= 2 && gaps.every((g) => LEGS.includes(g));

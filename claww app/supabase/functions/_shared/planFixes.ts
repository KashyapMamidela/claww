// Plan 6 task 8: the one-tap fix for a light muscle. Same candidate rules as planScore's addExercise (equipment tier,
// injuries, not already in the plan, main lifts first), but it returns up to 4 ranked fixes, each saying which
// exercise, which day, which position and what changes. Ranked by the plan's score after the fix. Pure.

import type { BlueprintGoal } from './blueprints/schema.ts';
import { isExerciseAllowed } from './injuryRules.ts';
import { clone, MAIN_PATTERN, names, planScore, TIERS } from './planScore.ts';
import { equipmentToPlace, PATTERN_MUSCLES, sessionMinutes, weeklyMuscleSets, type CatalogRow, type FilledPlan, type FilledSlot, type PlanProfile } from './planTree.ts';

export const MAX_FIXES = 4;

type FixProfile = Pick<PlanProfile, 'sessionMinutes' | 'injuries' | 'intensity' | 'equipment'>;

export interface MuscleFix {
  exercise: CatalogRow;
  dayIndex: number;
  /** Where in the day's list it lands (0 = first). */
  position: number;
  slot: FilledSlot;
  /** "Add Back Squat to Wednesday" */
  title: string;
  /** "It goes first, as the day's big lift. 3 sets of 6–10 takes the quads to 6 sets and adds 9 min." */
  detail: string;
  /** The muscle's weekly sets after the fix. */
  setsAfter: number;
  minutesAdded: number;
  apply: (p: FilledPlan) => FilledPlan;
}

/** Every pattern whose primary muscle is this one, the best-known one first. */
function patternsFor(muscle: string): string[] {
  const all = Object.keys(PATTERN_MUSCLES).filter((p) => PATTERN_MUSCLES[p].primary === muscle);
  const main = MAIN_PATTERN[muscle];
  return main ? [main, ...all.filter((p) => p !== main)] : all;
}

/** The day that suits the new exercise: one that does not train this muscle yet, else the shortest day. */
function bestDay(plan: FilledPlan, muscle: string): number {
  const days = plan.days.map((d, i) => ({ d, i }));
  const without = days.filter(({ d }) => !d.slots.some((s) => PATTERN_MUSCLES[s.exercise.movement_pattern ?? s.pattern]?.primary === muscle));
  return (without.length ? without : days).sort((a, b) => a.d.slots.length - b.d.slots.length || a.i - b.i)[0].i;
}

const range = (r: [number, number]) => `${r[0]}–${r[1]}`;

export function fixesForMuscle(
  plan: FilledPlan,
  muscle: string,
  profile: FixProfile,
  goal: BlueprintGoal,
  catalog: CatalogRow[],
  dayLabels: string[] = [],
): MuscleFix[] {
  const patterns = patternsFor(muscle);
  if (patterns.length === 0 || plan.days.length === 0) return [];
  const tier = TIERS[equipmentToPlace(profile.equipment)];
  const used = names(plan);
  const cands = catalog
    .filter((e) => e.modality === 'strength' && e.retired !== true && tier.includes(e.equipment) && e.movement_pattern && patterns.includes(e.movement_pattern) && !used.has(e.name) && isExerciseAllowed(e, profile.injuries))
    .sort((a, b) => patterns.indexOf(a.movement_pattern!) - patterns.indexOf(b.movement_pattern!) || (a.role === 'main' ? 0 : 1) - (b.role === 'main' ? 0 : 1) || (b.loadable ? 1 : 0) - (a.loadable ? 1 : 0) || a.name.localeCompare(b.name))
    .slice(0, 12);

  const dayIndex = bestDay(plan, muscle);
  const dayName = dayLabels[dayIndex] ?? plan.days[dayIndex].name;
  const before = sessionMinutes(plan.days[dayIndex]);

  const built = cands.map((ex, order) => {
    const big = ex.role === 'main';
    const pattern = ex.movement_pattern!;
    const slot: FilledSlot = big
      ? { pattern, role: 'main', sets: 3, repRange: [6, 10], rir: 2, restSec: 120, exercise: ex }
      : { pattern, role: 'accessory', sets: 3, repRange: [8, 12], rir: 2, restSec: 75, exercise: ex };
    const place = (p: FilledPlan): FilledPlan => {
      const out = clone(p);
      const day = out.days[dayIndex];
      const firstNonMain = day.slots.findIndex((s) => s.role !== 'main');
      day.slots.splice(big ? (firstNonMain < 0 ? day.slots.length : firstNonMain) : day.slots.length, 0, { ...slot });
      return out;
    };
    const after = place(plan);
    const position = after.days[dayIndex].slots.findIndex((s) => s.exercise.name === ex.name);
    const setsAfter = weeklyMuscleSets(after)[muscle]?.sets ?? 0;
    const minutesAdded = sessionMinutes(after.days[dayIndex]) - before;
    const where = position === 0 ? "It goes first, as the day's big lift." : big ? 'It goes after the other big lifts.' : 'It goes at the end of the day.';
    const fix: MuscleFix = {
      exercise: ex, dayIndex, position, slot,
      title: `Add ${ex.name} to ${dayName}`,
      detail: `${where} ${slot.sets} sets of ${range(slot.repRange)} takes the ${muscle} to ${Number.isInteger(setsAfter) ? setsAfter : setsAfter.toFixed(1)} sets and adds ${minutesAdded} min.`,
      setsAfter, minutesAdded, apply: place,
    };
    return { fix, order, score: planScore(after, profile, goal, catalog).score };
  });
  return built.sort((a, b) => b.score - a.score || a.order - b.order).slice(0, MAX_FIXES).map((b) => b.fix);
}

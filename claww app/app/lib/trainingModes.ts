// Task 9: the pure parts of training modes the app needs: ladders (rung n of N, climbing in a plan), timed doses
// in seconds, hold growth and which days of a mixed week are mobility. Dependency-free so Vitest can test them.

import { ADAPTIVE_CONFIG } from './engine';
import type { PlanDay, PlanExercise, WorkoutPlan } from './data';

export interface LadderRow {
  id: string;
  name: string;
  harderId: string | null;
  easierId: string | null;
}

export interface Ladder {
  /** Easiest first. */
  names: string[];
  /** Where this move sits, 0-based. */
  index: number;
}

/** The chain this move belongs to (walked through the easier / harder links), or null when it has no neighbours. */
export function ladderFor(name: string, rows: LadderRow[]): Ladder | null {
  const key = name.trim().toLowerCase();
  const byId = new Map(rows.map((r) => [r.id, r]));
  const self = rows.find((r) => r.name.trim().toLowerCase() === key);
  if (!self) return null;
  const down: LadderRow[] = [];
  const seen = new Set([self.id]);
  for (let r = self.easierId ? byId.get(self.easierId) : undefined; r && !seen.has(r.id) && down.length < 12; r = r.easierId ? byId.get(r.easierId) : undefined) { seen.add(r.id); down.unshift(r); }
  const up: LadderRow[] = [];
  for (let r = self.harderId ? byId.get(self.harderId) : undefined; r && !seen.has(r.id) && up.length < 12; r = r.harderId ? byId.get(r.harderId) : undefined) { seen.add(r.id); up.push(r); }
  if (down.length + up.length === 0) return null;
  return { names: [...down, self, ...up].map((r) => r.name), index: down.length };
}

/** The pen note on a ladder, worded from the numbers: "12 clean reps twice and you climb". */
export function ladderNote(repMax: number, sessions: number = ADAPTIVE_CONFIG.ladder.sessionsToClimb): string {
  const times = sessions === 2 ? 'twice' : `${sessions} times`;
  return `${repMax} clean reps ${times} and you climb`;
}

/** "Rung 2 of 4". */
export const rungText = (l: Ladder): string => `Rung ${l.index + 1} of ${l.names.length}`;

/** A day is mobility when the plan says so, else when every exercise in it is held for seconds (older plans carry no kind). */
export function dayKind(day: Pick<PlanDay, 'exercises'> & { kind?: 'strength' | 'mobility' }): 'strength' | 'mobility' {
  if (day.kind) return day.kind;
  return day.exercises.length > 0 && day.exercises.every((e) => e.doseType === 'seconds') ? 'mobility' : 'strength';
}

/** A mixed week is one with both kinds of day; only then does the week strip colour them apart. */
export function isMixedWeek(days: (Pick<PlanDay, 'exercises'> & { kind?: 'strength' | 'mobility' })[]): boolean {
  const kinds = new Set(days.map(dayKind));
  return kinds.has('strength') && kinds.has('mobility');
}

/** The dose as the list shows it: "3 × 8–12", or for a hold "2 × 45 s". */
export function doseText(ex: Pick<PlanExercise, 'doseType'>, sets: number, repMin: number, repMax: number): string {
  if (ex.doseType === 'seconds') return `${sets} × ${repMin} s`;
  return `${sets} × ${repMin === repMax ? repMin : `${repMin}–${repMax}`}`;
}

/** The target of a held pose as one block, in minutes: sets x seconds. */
export function holdMinutes(sets: number, seconds: number): number {
  return Math.max(1, sets * seconds) / 60;
}

/** A climb or step down lands in the plan: every day that holds the old move uses the new one at the bottom of its range. */
export function applyLadderMove(plan: WorkoutPlan, from: string, to: { name: string; id?: string }, repMin: number, repMax: number): WorkoutPlan {
  const key = from.trim().toLowerCase();
  return {
    ...plan,
    days: plan.days.map((d) => ({
      ...d,
      exercises: d.exercises.map((e) => (e.name.trim().toLowerCase() === key ? { ...e, name: to.name, exerciseId: to.id ?? e.exerciseId, reps: repMin, ...({ repMin, repMax } as object) } : e)),
    })),
  };
}

/** Held poses start from the length the engine grew them to (state.next.repTarget, in seconds). */
export function applyHolds(plan: WorkoutPlan, seconds: Record<string, number>): WorkoutPlan {
  return {
    ...plan,
    days: plan.days.map((d) => ({
      ...d,
      exercises: d.exercises.map((e) => {
        const s = e.doseType === 'seconds' ? seconds[e.name.trim().toLowerCase()] : undefined;
        return s && s > 0 ? { ...e, reps: s, ...({ seconds: s, repMin: s, repMax: s } as object) } : e;
      }),
    })),
  };
}

/** What a timed block's logged minutes mean for a held pose: every set held for an equal share of the time. */
export function holdSets(sets: number, loggedMinutes: number): number[] {
  const per = Math.round((loggedMinutes * 60) / Math.max(1, sets));
  return Array.from({ length: Math.max(1, sets) }, () => per);
}

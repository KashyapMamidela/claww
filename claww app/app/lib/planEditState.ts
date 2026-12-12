// Task 8: the state behind editing the plan in place. Pure: a plan, the plan as it was when editing began, and a stack
// of earlier plans for Undo (one step at a time). Every change returns a new state; the screen saves it as a draft.

import type { PlanExercise, WorkoutPlan } from './data';
import { isWeekdayPlan, WEEKDAY_NAMES, weekdayIndex } from './trainingWeek';

/** Undo goes back this many steps (the brief asks for at least 10). */
export const UNDO_LIMIT = 25;

export interface EditState {
  plan: WorkoutPlan;
  /** The plan when edit mode began: Done compares with it, and the Plan balance sheet shows the change since. */
  start: WorkoutPlan;
  past: { plan: WorkoutPlan; label: string }[];
}

export const beginEdit = (plan: WorkoutPlan): EditState => ({ plan, start: plan, past: [] });

/** The next state after a change; the plan it replaces goes on the Undo stack. A change that changes nothing is ignored. */
export function change(s: EditState, next: WorkoutPlan, label: string): EditState {
  if (next === s.plan || JSON.stringify(next) === JSON.stringify(s.plan)) return s;
  return { ...s, plan: next, past: [...s.past, { plan: s.plan, label }].slice(-UNDO_LIMIT) };
}

/** Goes back one step. Returns the state and what was undone, or null when there is nothing to undo. */
export function undo(s: EditState): { state: EditState; label: string } | null {
  const last = s.past[s.past.length - 1];
  if (!last) return null;
  return { state: { ...s, plan: last.plan, past: s.past.slice(0, -1) }, label: last.label };
}

/** True when Done has something to save. */
export const isChanged = (s: EditState): boolean => JSON.stringify(s.plan) !== JSON.stringify(s.start);

// ─── Changes to one day's list (each returns a new plan) ────────────────────

const withDay = (plan: WorkoutPlan, dayIndex: number, exercises: PlanExercise[]): WorkoutPlan => ({
  ...plan,
  days: plan.days.map((d, i) => (i === dayIndex ? { ...d, exercises } : d)),
});

export function moveExercise(plan: WorkoutPlan, dayIndex: number, from: number, to: number): WorkoutPlan {
  const list = plan.days[dayIndex]?.exercises;
  if (!list || from === to || from < 0 || from >= list.length) return plan;
  const target = Math.max(0, Math.min(list.length - 1, to));
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return withDay(plan, dayIndex, next);
}

export function removeExercise(plan: WorkoutPlan, dayIndex: number, index: number): WorkoutPlan {
  const list = plan.days[dayIndex]?.exercises;
  if (!list || index < 0 || index >= list.length) return plan;
  return withDay(plan, dayIndex, list.filter((_, i) => i !== index));
}

export const clearDay = (plan: WorkoutPlan, dayIndex: number): WorkoutPlan => (plan.days[dayIndex] ? withDay(plan, dayIndex, []) : plan);

export function insertExercise(plan: WorkoutPlan, dayIndex: number, position: number, exercise: PlanExercise): WorkoutPlan {
  const list = plan.days[dayIndex]?.exercises;
  if (!list) return plan;
  const next = list.slice();
  next.splice(Math.max(0, Math.min(list.length, position)), 0, exercise);
  return withDay(plan, dayIndex, next);
}

// ─── Moving an exercise to another weekday (Task 8, Part 2) ─────────────────

export interface DayMove {
  plan: WorkoutPlan;
  /** Where the exercise landed: the target day's index in the new plan (a new day is inserted in calendar order). */
  dayIndex: number;
  /** Its position inside that day. */
  position: number;
}

/**
 * Moves one exercise onto a weekday of the plan, only for a weekday-labelled plan (trainingWeek's isWeekdayPlan).
 * A planned weekday takes it at the end; a rest weekday becomes a training day, labelled with that weekday and placed in
 * calendar order so the labels stay consistent with computeWeekdayStates. Anything else returns null.
 */
export function moveToDay(plan: WorkoutPlan, fromDay: number, index: number, toWeekday: number, focus = 'Added session'): DayMove | null {
  const src = plan.days[fromDay];
  if (!src || index < 0 || index >= src.exercises.length || toWeekday < 0 || toWeekday > 6) return null;
  if (!isWeekdayPlan(plan.days.map((d) => d.day))) return null;
  const target = plan.days.findIndex((d) => weekdayIndex(d.day) === toWeekday);
  if (target === fromDay) return null;
  const ex = src.exercises[index];
  const days = plan.days.map((d, i) => (i === fromDay ? { ...d, exercises: d.exercises.filter((_, j) => j !== index) } : d));
  if (target >= 0) {
    days[target] = { ...days[target], exercises: [...days[target].exercises, ex] };
    return { plan: { ...plan, days }, dayIndex: target, position: days[target].exercises.length - 1 };
  }
  const at = days.findIndex((d) => (weekdayIndex(d.day) as number) > toWeekday);
  const insertAt = at === -1 ? days.length : at;
  days.splice(insertAt, 0, { day: WEEKDAY_NAMES[toWeekday], focus, exercises: [ex] });
  return { plan: { ...plan, days }, dayIndex: insertAt, position: 0 };
}

/**
 * The line a row shows while it hovers over a weekday: "→ Friday · quads twice a week", "→ Sunday · new training day".
 * Null when the drop would do nothing (same day, or a plan without weekdays).
 */
export function movePreview(plan: WorkoutPlan, fromDay: number, index: number, toWeekday: number, primaryMuscleOf: (exercise: string) => string | null): string | null {
  const moved = moveToDay(plan, fromDay, index, toWeekday);
  if (!moved) return null;
  const name = WEEKDAY_NAMES[toWeekday];
  const exercise = plan.days[fromDay].exercises[index].name;
  const landedOnRest = plan.days.every((d) => weekdayIndex(d.day) !== toWeekday);
  if (landedOnRest) return `→ ${name} · new training day`;
  const muscle = primaryMuscleOf(exercise);
  if (!muscle) return `→ ${name}`;
  const n = moved.plan.days.filter((d) => d.exercises.some((e) => primaryMuscleOf(e.name) === muscle)).length;
  const m = muscle.toLowerCase();
  return `→ ${name} · ${n >= 3 ? `${m} ${n} days a week` : n === 2 ? `${m} twice a week` : `${m} on one day only`}`;
}

// ─── The local draft ────────────────────────────────────────────────────────

export const draftKey = (userId: string, workoutId: string) => `claww.planDraft.v1.${userId}.${workoutId}`;

export const serializeDraft = (s: EditState): string => JSON.stringify(s);

/** A saved draft, or null when it is missing or not a draft (a corrupt value never crashes edit mode). */
export function parseDraft(raw: string | null): EditState | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw);
    const okPlan = (p: unknown): p is WorkoutPlan => !!p && Array.isArray((p as WorkoutPlan).days);
    if (!okPlan(d?.plan) || !okPlan(d?.start) || !Array.isArray(d?.past)) return null;
    return { plan: d.plan, start: d.start, past: d.past.filter((p: { plan?: unknown }) => okPlan(p?.plan)).slice(-UNDO_LIMIT) };
  } catch {
    return null;
  }
}

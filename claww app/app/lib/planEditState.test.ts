import { describe, expect, it } from 'vitest';
import { beginEdit, change, clearDay, insertExercise, isChanged, moveExercise, movePreview, moveToDay, parseDraft, removeExercise, serializeDraft, undo, UNDO_LIMIT } from './planEditState';
import type { WorkoutPlan } from './data';
import { isWeekdayPlan, weekdayIndex } from './trainingWeek';

const ex = (name: string) => ({ name, sets: 3, reps: 8 });
const plan = (): WorkoutPlan => ({ days: [{ day: 'Monday', focus: 'Push', exercises: [ex('A'), ex('B'), ex('C')] }, { day: 'Wednesday', focus: 'Legs', exercises: [ex('D')] }] });
const names = (p: WorkoutPlan, d = 0) => p.days[d].exercises.map((e) => e.name);

describe('plan operations', () => {
  it('moves, removes, inserts and clears without touching the input or other days', () => {
    const p = plan();
    expect(names(moveExercise(p, 0, 0, 2))).toEqual(['B', 'C', 'A']);
    expect(names(moveExercise(p, 0, 2, 0))).toEqual(['C', 'A', 'B']);
    expect(names(removeExercise(p, 0, 1))).toEqual(['A', 'C']);
    expect(names(insertExercise(p, 1, 0, ex('X')), 1)).toEqual(['X', 'D']);
    expect(names(clearDay(p, 0))).toEqual([]);
    expect(names(p)).toEqual(['A', 'B', 'C']);
    expect(names(clearDay(p, 0), 1)).toEqual(['D']);
  });
  it('ignores impossible moves', () => {
    const p = plan();
    expect(moveExercise(p, 0, 1, 1)).toBe(p);
    expect(moveExercise(p, 0, 9, 0)).toBe(p);
    expect(removeExercise(p, 5, 0)).toBe(p);
    expect(names(moveExercise(p, 0, 0, 99))).toEqual(['B', 'C', 'A']);
  });
});

describe('Undo stack', () => {
  it('goes back one step at a time and reports what it undid', () => {
    let s = beginEdit(plan());
    s = change(s, removeExercise(s.plan, 0, 0), 'Removed A');
    s = change(s, removeExercise(s.plan, 0, 0), 'Removed B');
    expect(names(s.plan)).toEqual(['C']);
    const u1 = undo(s)!;
    expect(u1.label).toBe('Removed B');
    expect(names(u1.state.plan)).toEqual(['B', 'C']);
    const u2 = undo(u1.state)!;
    expect(names(u2.state.plan)).toEqual(['A', 'B', 'C']);
    expect(undo(u2.state)).toBeNull();
  });
  it('keeps at least 10 steps, and drops the oldest past the limit', () => {
    expect(UNDO_LIMIT).toBeGreaterThanOrEqual(10);
    let s = beginEdit(plan());
    for (let i = 0; i < UNDO_LIMIT + 5; i++) s = change(s, { ...s.plan, notes: `n${i}` }, `step ${i}`);
    expect(s.past).toHaveLength(UNDO_LIMIT);
    let back = s;
    for (let i = 0; i < 10; i++) back = undo(back)!.state;
    expect(back.plan.notes).toBe(`n${UNDO_LIMIT + 5 - 11}`);
  });
  it('a change that changes nothing adds no step, and isChanged compares with where editing began', () => {
    let s = beginEdit(plan());
    expect(change(s, moveExercise(s.plan, 0, 1, 1), 'x')).toBe(s);
    s = change(s, removeExercise(s.plan, 0, 0), 'Removed A');
    expect(isChanged(s)).toBe(true);
    s = undo(s)!.state;
    expect(isChanged(s)).toBe(false);
  });
});

describe('draft', () => {
  it('round-trips and refuses garbage', () => {
    const s = change(beginEdit(plan()), removeExercise(plan(), 0, 0), 'Removed A');
    expect(parseDraft(serializeDraft(s))).toEqual(s);
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft('not json')).toBeNull();
    expect(parseDraft('{"plan":1}')).toBeNull();
  });
});

describe('moving an exercise to another weekday', () => {
  it('appends to a planned weekday and leaves the source and the input alone', () => {
    const p = plan();
    const m = moveToDay(p, 0, 1, 2)!;
    expect(m.dayIndex).toBe(1);
    expect(m.position).toBe(1);
    expect(names(m.plan, 0)).toEqual(['A', 'C']);
    expect(names(m.plan, 1)).toEqual(['D', 'B']);
    expect(names(p, 0)).toEqual(['A', 'B', 'C']);
  });
  it('a rest weekday becomes a training day, in calendar order, labels still weekdays', () => {
    const p = plan();
    const fri = moveToDay(p, 0, 0, 4, 'Quads')!;
    expect(fri.plan.days.map((d) => d.day)).toEqual(['Monday', 'Wednesday', 'Friday']);
    expect(fri.dayIndex).toBe(2);
    expect(fri.plan.days[2]).toMatchObject({ day: 'Friday', focus: 'Quads' });
    expect(names(fri.plan, 2)).toEqual(['A']);
    const tue = moveToDay(p, 1, 0, 1)!;
    expect(tue.plan.days.map((d) => d.day)).toEqual(['Monday', 'Tuesday', 'Wednesday']);
    expect(tue.dayIndex).toBe(1);
    const sun = moveToDay(fri.plan, 0, 0, 6)!;
    expect(sun.plan.days.map((d) => d.day)).toEqual(['Monday', 'Wednesday', 'Friday', 'Sunday']);
    for (const r of [fri, tue, sun]) {
      expect(isWeekdayPlan(r.plan.days.map((d) => d.day))).toBe(true);
      const idx = r.plan.days.map((d) => weekdayIndex(d.day)!);
      expect(idx).toEqual([...idx].sort((a, b) => a - b));
    }
  });
  it('does nothing for the same day, a bad index or a plan without weekdays', () => {
    const p = plan();
    expect(moveToDay(p, 0, 0, 0)).toBeNull();
    expect(moveToDay(p, 0, 9, 2)).toBeNull();
    expect(moveToDay(p, 0, 0, 7)).toBeNull();
    const numbered: WorkoutPlan = { days: [{ day: 'Day 1', focus: 'Push', exercises: [ex('A')] }, { day: 'Day 2', focus: 'Legs', exercises: [ex('D')] }] };
    expect(moveToDay(numbered, 0, 0, 2)).toBeNull();
  });
  it('is one undoable step', () => {
    const s = beginEdit(plan());
    const m = moveToDay(s.plan, 0, 0, 4)!;
    const moved = change(s, m.plan, 'Moved A to Friday');
    expect(isChanged(moved)).toBe(true);
    const u = undo(moved)!;
    expect(u.label).toBe('Moved A to Friday');
    expect(isChanged(u.state)).toBe(false);
  });
  it('previews the result while hovering', () => {
    const muscle = (n: string) => ({ A: 'Quads', B: 'Chest', C: 'Quads', D: 'Quads' }[n] ?? null);
    const p = plan();
    expect(movePreview(p, 0, 0, 2, muscle)).toBe('→ Wednesday · quads twice a week');
    expect(movePreview(p, 0, 1, 2, muscle)).toBe('→ Wednesday · chest on one day only');
    expect(movePreview(p, 0, 0, 4, muscle)).toBe('→ Friday · new training day');
    expect(movePreview(p, 0, 0, 0, muscle)).toBeNull();
    expect(movePreview(p, 0, 0, 2, () => null)).toBe('→ Wednesday');
  });
});

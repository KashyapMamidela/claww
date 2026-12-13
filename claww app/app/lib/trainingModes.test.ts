import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyHolds, applyLadderMove, dayKind, doseText, holdMinutes, holdSets, isMixedWeek, ladderFor, ladderNote, rungText, type LadderRow } from './trainingModes';
import { equipmentForMode } from './engine';
import { planCard } from './planCard';

const lib: any[] = JSON.parse(readFileSync(join(__dirname, '..', '..', 'database', 'exercises', 'library.json'), 'utf8'));
const rows: LadderRow[] = lib.map((e) => ({ id: e.slug, name: e.name, harderId: e.harder, easierId: e.easier }));

describe('ladders from the library', () => {
  it('the push-up chain has 4 rungs and the push-up is the second', () => {
    const l = ladderFor('Push-Up', rows)!;
    expect(l.names.length).toBeGreaterThanOrEqual(4);
    expect(l.names[l.index]).toBe('Push-Up');
    expect(l.names[0]).toBe('Incline Push-Up');
    expect(rungText(l)).toBe(`Rung ${l.index + 1} of ${l.names.length}`);
  });
  it('the same chain is found from any rung', () => {
    const a = ladderFor('Incline Push-Up', rows)!;
    const b = ladderFor('Decline Push-Up', rows)!;
    expect(a.names).toEqual(b.names);
  });
  it('a move with no neighbours has no ladder, an unknown one neither', () => {
    const loner = lib.find((e) => !e.easier && !e.harder && !lib.some((o) => o.easier === e.slug || o.harder === e.slug))!;
    expect(ladderFor(loner.name, rows)).toBeNull();
    expect(ladderFor('Nothing', rows)).toBeNull();
  });
  it('survives a loop in the data', () => {
    const loop: LadderRow[] = [{ id: 'a', name: 'A', harderId: 'b', easierId: null }, { id: 'b', name: 'B', harderId: 'a', easierId: 'a' }];
    expect(ladderFor('A', loop)!.names.length).toBe(2);
  });
  it('words the note from the numbers', () => expect(ladderNote(12)).toBe('12 clean reps twice and you climb'));
});

const plan = (): any => ({
  days: [
    { day: 'Day 1', focus: 'Push', exercises: [{ name: 'Push-Up', exerciseId: 'p', sets: 3, reps: 10 }, { name: 'Plank', sets: 3, reps: 40, doseType: 'seconds' }] },
    { day: 'Day 2', focus: 'Push B', exercises: [{ name: 'Push-Up', exerciseId: 'p', sets: 3, reps: 10 }] },
  ],
});

describe('plan changes', () => {
  it('a climb replaces the move on every day at the bottom of the range, sets unchanged', () => {
    const out = applyLadderMove(plan(), 'push-up', { name: 'Decline Push-Up', id: 'd' }, 8, 12);
    for (const d of out.days) for (const e of d.exercises.filter((x) => x.name !== 'Plank')) expect(e).toMatchObject({ name: 'Decline Push-Up', exerciseId: 'd', sets: 3, reps: 8, repMin: 8, repMax: 12 });
    expect(out.days[0].exercises[1].name).toBe('Plank');
  });
  it('grown holds change only held poses', () => {
    const out = applyHolds(plan(), { plank: 45, 'push-up': 99 });
    expect(out.days[0].exercises[1]).toMatchObject({ reps: 45, seconds: 45 });
    expect(out.days[0].exercises[0].reps).toBe(10);
  });
  it('input plans are not changed', () => {
    const p = plan();
    applyLadderMove(p, 'Push-Up', { name: 'X' }, 1, 2);
    expect(p.days[0].exercises[0].name).toBe('Push-Up');
  });
});

describe('seconds and day kinds', () => {
  it('writes holds in seconds and reps as a range', () => {
    expect(doseText({ doseType: 'seconds' }, 2, 45, 45)).toBe('2 × 45 s');
    expect(doseText({}, 3, 8, 12)).toBe('3 × 8–12');
    expect(doseText({}, 3, 10, 10)).toBe('3 × 10');
  });
  it('a hold block is sets x seconds, and logged time splits evenly', () => {
    expect(holdMinutes(2, 45)).toBe(1.5);
    expect(holdSets(2, 1.5)).toEqual([45, 45]);
  });
  it('a day is mobility by its kind, or when every move is held (older plans)', () => {
    expect(dayKind({ exercises: [], kind: 'mobility' })).toBe('mobility');
    expect(dayKind({ exercises: [{ name: 'a', sets: 1, reps: 30, doseType: 'seconds' }] })).toBe('mobility');
    expect(dayKind(plan().days[0])).toBe('strength');
    expect(isMixedWeek([{ exercises: [], kind: 'strength' }, { exercises: [], kind: 'mobility' }])).toBe(true);
    expect(isMixedWeek(plan().days)).toBe(false);
  });
});

describe('the plan card follows the mode', () => {
  const base = { goal: 'muscle_gain', equipment: 'none', daysPerWeek: 4, trainingMonths: 6, sessionMinutes: 45, injuries: [] };
  it('mixed and yoga say what the week is', () => {
    expect(planCard({ ...base, mode: 'mixed' }).title).toBe('Strength + mobility · 3 + 1 days');
    expect(planCard({ ...base, mode: 'yoga' }).title).toBe('Yoga and mobility · timed holds');
  });
  it('calisthenics says so, gym and home are unchanged', () => {
    expect(planCard({ ...base, mode: 'calisthenics' }).title).toMatch(/calisthenics$/);
    const old = planCard({ ...base, equipment: 'gym' });
    expect(planCard({ ...base, equipment: 'gym', mode: 'gym' })).toEqual(old);
    expect(planCard({ ...base, equipment: 'home', mode: 'home' })).toEqual(planCard({ ...base, equipment: 'home' }));
  });
  it('writes the old equipment value for each mode', () => expect(['gym', 'home', 'calisthenics', 'yoga', 'mixed'].map((m) => equipmentForMode(m as any))).toEqual(['gym', 'home', 'none', 'none', 'home']));
});

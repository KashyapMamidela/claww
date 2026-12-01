import { describe, expect, it } from 'vitest';
import { combineFinished, finishedKey, mergeFinished, sessionNumbers, toFinished } from './finishedSessionMath';

describe('finished session numbers (v2 plan 2: B2, R35, R36)', () => {
  const finished = toFinished({ startedAt: new Date(2026, 11, 1, 18, 0).toISOString(), focus: 'Push', elapsedSeconds: 41 * 60 + 40, setsCompleted: 2, totalSetsPlanned: 10 });

  it('records what the Done card showed', () => {
    expect(finished).toEqual({ date: '2026-12-01', focus: 'Push', minutes: 42, setsDone: 2, setsPlanned: 10, startedAt: new Date(2026, 11, 1, 18, 0).toISOString() });
  });

  it('wins over numbers computed later from the plan (adding an exercise must not make 2 of 10 into 2 of 13)', () => {
    expect(sessionNumbers(finished, { minutes: 35, setsDone: 2, setsPlanned: 13 })).toEqual({ minutes: 42, setsDone: 2, setsPlanned: 10 });
  });

  it('falls back to computed numbers when nothing was recorded', () => {
    expect(sessionNumbers(null, { minutes: 35, setsDone: 2, setsPlanned: 13 })).toEqual({ minutes: 35, setsDone: 2, setsPlanned: 13 });
  });

  it('keys by user, local date and session name', () => {
    expect(finishedKey('u1', '2026-12-01', 'Push')).toBe('u1|2026-12-01|Push');
  });
});

describe('two sessions on one day (v2 plan 3 fixes)', () => {
  const at = (h: number) => new Date(2026, 11, 1, h, 0).toISOString();
  const first = toFinished({ startedAt: at(9), focus: 'Legs', elapsedSeconds: 180, setsCompleted: 3, totalSetsPlanned: 19 });
  const second = toFinished({ startedAt: at(15), focus: 'Legs', elapsedSeconds: 60, setsCompleted: 1, totalSetsPlanned: 19 });

  it('adds up minutes and sets of every session that day', () => {
    const list = mergeFinished(mergeFinished([], first), second);
    expect(combineFinished(list)).toMatchObject({ minutes: 4, setsDone: 4, setsPlanned: 19, focus: 'Legs', date: '2026-12-01' });
  });

  it('saving the same session again does not count it twice', () => {
    const list = mergeFinished(mergeFinished(mergeFinished([], first), second), first);
    expect(list).toHaveLength(2);
    expect(combineFinished(list)?.setsDone).toBe(4);
  });

  it('a session saved again with more sets replaces its earlier numbers', () => {
    const more = { ...first, setsDone: 5 };
    expect(combineFinished(mergeFinished(mergeFinished([], first), more))?.setsDone).toBe(5);
  });

  it('nothing finished is nothing', () => {
    expect(combineFinished([])).toBeNull();
  });
});

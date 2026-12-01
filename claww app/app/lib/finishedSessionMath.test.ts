import { describe, expect, it } from 'vitest';
import { finishedKey, sessionNumbers, toFinished } from './finishedSessionMath';

describe('finished session numbers (v2 plan 2: B2, R35, R36)', () => {
  const finished = toFinished({ startedAt: new Date(2026, 11, 1, 18, 0).toISOString(), focus: 'Push', elapsedSeconds: 41 * 60 + 40, setsCompleted: 2, totalSetsPlanned: 10 });

  it('records what the Done card showed', () => {
    expect(finished).toEqual({ date: '2026-12-01', focus: 'Push', minutes: 42, setsDone: 2, setsPlanned: 10 });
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

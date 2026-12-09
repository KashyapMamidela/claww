import { describe, expect, it } from 'vitest';
import { answerAsk, ASK_COPY, daysBetween, EMPTY_ASKS, feelToReason, nextAsk, notNowAsk, type Ask } from './askQueue';

const base = { daysSinceStart: 0, firstLunchLogged: false, answered: [] as Ask[], dismissedToday: false, sessionsDone: 0 };

describe('nextAsk order', () => {
  it('asks nothing on day 0 with no lunch', () => expect(nextAsk(base)).toBeNull());
  it('where_food comes after the first lunch log', () => expect(nextAsk({ ...base, firstLunchLogged: true })).toBe('where_food'));
  it('sleep_or_connect on day 3, week1_checkin from day 7', () => {
    expect(nextAsk({ ...base, daysSinceStart: 2 })).toBeNull();
    expect(nextAsk({ ...base, daysSinceStart: 3 })).toBe('sleep_or_connect');
    expect(nextAsk({ ...base, daysSinceStart: 7, answered: ['sleep_or_connect'] })).toBe('week1_checkin');
  });
  it('then one of the rest per later day, in order, once a session was done', () => {
    const d = { ...base, daysSinceStart: 9, answered: ['where_food', 'sleep_or_connect', 'week1_checkin'] as Ask[] };
    expect(nextAsk(d)).toBeNull();
    expect(nextAsk({ ...d, sessionsDone: 2 })).toBe('favourite_foods');
    expect(nextAsk({ ...d, sessionsDone: 2, answered: [...d.answered, 'favourite_foods'] })).toBe('budget');
  });
  it('returns null when everything is answered', () => {
    const all = Object.keys(ASK_COPY) as Ask[];
    expect(nextAsk({ ...base, daysSinceStart: 30, sessionsDone: 5, firstLunchLogged: true, answered: all })).toBeNull();
  });
});

describe('one a day and three strikes', () => {
  it('nothing more today after an answer or Not now', () => {
    expect(nextAsk({ ...base, daysSinceStart: 3, dismissedToday: true })).toBeNull();
  });
  it('Not now waits a day, then the same ask returns', () => {
    const s = notNowAsk(EMPTY_ASKS, 'sleep_or_connect', '2026-12-09');
    expect(s.lastActionDate).toBe('2026-12-09');
    expect(nextAsk({ ...base, daysSinceStart: 3, notNow: s.notNow, dismissedToday: s.lastActionDate === '2026-12-10' })).toBe('sleep_or_connect');
  });
  it('three Not nows stop that ask and the next one takes over', () => {
    let s = EMPTY_ASKS;
    for (const d of ['09', '10', '11']) s = notNowAsk(s, 'sleep_or_connect', `2026-12-${d}`);
    expect(s.notNow.sleep_or_connect).toBe(3);
    expect(nextAsk({ ...base, daysSinceStart: 7, notNow: s.notNow })).toBe('week1_checkin');
  });
  it('answering records it once', () => {
    const s = answerAsk(answerAsk(EMPTY_ASKS, 'budget', '2026-12-09'), 'budget', '2026-12-09');
    expect(s.answered).toEqual(['budget']);
  });
});

describe('helpers', () => {
  it('feel maps to the next block reason', () => {
    expect(feelToReason('hard')).toBe('too_hard');
    expect(feelToReason('easy')).toBe('too_easy');
    expect(feelToReason('right')).toBeUndefined();
  });
  it('daysBetween counts calendar days', () => expect(daysBetween('2026-12-01', '2026-12-09')).toBe(8));
});

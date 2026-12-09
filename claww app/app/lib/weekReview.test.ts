import { describe, expect, it } from 'vitest';
import { reviewLine, sessionsDoneThisWeek, weekSessionCount } from './weekReview';

const monday = new Date(2026, 10, 9);
const ev = (dayLabel: string, day: number, status = 'completed') => ({ status, dayLabel, createdAt: new Date(2026, 10, day, 18).toISOString() });

describe('sessionsDoneThisWeek', () => {
  it('counts each plan day once, however many times it was completed', () => {
    expect(sessionsDoneThisWeek([ev('Wednesday', 11), ev('Wednesday', 11), ev('Thursday', 12)], monday, 6)).toBe(2);
  });
  it('never exceeds the number of days in the plan', () => {
    const events = ['Monday', 'Tuesday', 'Wednesday', 'Thursday'].map((d, i) => ev(d, 9 + i));
    expect(sessionsDoneThisWeek(events, monday, 3)).toBe(3);
  });
  it('ignores skipped events and anything before this week', () => {
    expect(sessionsDoneThisWeek([ev('Monday', 9, 'skipped'), ev('Friday', 6)], monday, 4)).toBe(0);
  });
});

describe('weekSessionCount (v2 plan 2: B1, C3, R32)', () => {
  const now = new Date(2026, 11, 3, 12); // Thursday
  const ev = (dayLabel: string, d: number) => ({ status: 'completed', dayLabel, createdAt: new Date(2026, 11, d, 18).toISOString() });
  it('counts the same plan day finished twice once (the recap counted 2)', () => {
    expect(weekSessionCount([ev('Push', 1), ev('Push', 2)], 6, now)).toBe(1);
  });
  it('ignores last week', () => expect(weekSessionCount([ev('Push', 28 - 31)], 6, now)).toBe(0));
  it('never exceeds the plan', () => expect(weekSessionCount([ev('A', 1), ev('B', 2), ev('C', 3)], 2, now)).toBe(2));
});

import { weekIsOver, headlineTone } from './weekReview';
import { weekStrip } from './weekStrip';
describe('week review mid-week (fix 4)', () => {
  const days = [{ day: 'Monday', focus: 'Push' }, { day: 'Wednesday', focus: 'Pull' }, { day: 'Friday', focus: 'Legs' }];
  const wed = new Date(2026, 11, 9, 12);
  const sun = new Date(2026, 11, 13, 20);
  it('the headline reads progress so far before the last planned day', () => {
    const f = { sessionsDone: 1, sessionsPlanned: 3, proteinDays: 0, mealDays: 0, climbs: 0 };
    expect(reviewLine({ ...f, weekOver: false })).toBe('1 of 3 sessions so far this week.');
    expect(reviewLine({ ...f, weekOver: true })).toBe('1 of 3 sessions. Next week holds steady.');
    expect(reviewLine(f)).toBe('1 of 3 sessions. Next week holds steady.');
  });
  it('says nothing about next week until the week ends, and is neutral with 0 sessions so far', () => {
    const f = { sessionsDone: 0, sessionsPlanned: 3, proteinDays: 0, mealDays: 0, climbs: 1 };
    expect(reviewLine({ ...f, weekOver: false })).toBe('0 of 3 sessions so far this week.');
    expect(reviewLine({ ...f, weekOver: false, mealDays: 2, proteinDays: 1 })).toBe('0 of 3 sessions so far this week, protein hit on 1 day.');
    expect(headlineTone({ ...f, weekOver: false })).toBe('neutral');
    expect(headlineTone({ ...f, sessionsDone: 1, weekOver: false })).toBe('green');
    expect(headlineTone({ ...f, weekOver: true })).toBe('green');
  });
  it('the week is over only after the last planned weekday has passed', () => {
    expect(weekIsOver(weekStrip(days, [], wed))).toBe(false);
    expect(weekIsOver(weekStrip(days, [], new Date(2026, 11, 11, 12)))).toBe(false); // Friday itself, still open
    expect(weekIsOver(weekStrip(days, [], new Date(2026, 11, 12, 12)))).toBe(true); // Saturday
    expect(weekIsOver(weekStrip(days, [], sun))).toBe(true);
  });
  it('a plan without weekdays has no week to wait for', () => {
    expect(weekIsOver(null)).toBe(true);
  });
});

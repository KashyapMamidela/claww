import { describe, expect, it } from 'vitest';
import { sessionsDoneThisWeek, weekSessionCount } from './weekReview';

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

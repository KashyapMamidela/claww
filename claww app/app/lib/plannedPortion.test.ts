import { describe, expect, it } from 'vitest';
import { plannedTime, portionProblem } from './plannedPortion';

const defaults = new Map([['roti', 40], ['dal', 150]]);

describe('Ate as planned (R58)', () => {
  it('normal portions log in one tap', () => {
    expect(portionProblem([{ food: 'Roti', grams: 80 }, { food: 'Dal', grams: 150 }], defaults)).toBeNull();
    expect(portionProblem([{ food: 'Roti', grams: 20 }], defaults)).toBeNull(); // exactly half is still normal
  });
  it('a portion over twice or under half the usual is shown first', () => {
    expect(portionProblem([{ food: 'Roti', grams: 120 }], defaults)).toBe('Roti');
    expect(portionProblem([{ food: 'Dal', grams: 60 }], defaults)).toBe('Dal');
  });
  it('a food the list does not know is shown first, never guessed', () => {
    expect(portionProblem([{ food: 'Mystery', grams: 100 }], defaults)).toBe('Mystery');
  });
  it('a skipped meal is stamped with its own planned time, not now', () => {
    const t = plannedTime('lunch', new Date(2026, 11, 11, 21, 45));
    expect([t.getHours(), t.getMinutes(), t.getDate()]).toEqual([13, 30, 11]);
  });
});

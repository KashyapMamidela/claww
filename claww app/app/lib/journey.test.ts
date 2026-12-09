import { describe, expect, it } from 'vitest';
import { stepStates } from './journey';

const ids = ['goal', 'place', 'days', 'minutes'];
describe('stepStates', () => {
  it('with nothing answered the first step is current and the rest wait', () => {
    expect(stepStates(ids, new Set(), null)).toEqual({ goal: 'current', place: 'upcoming', days: 'upcoming', minutes: 'upcoming' });
  });
  it('the first unanswered step is current, earlier ones are done', () => {
    expect(stepStates(ids, new Set(['goal', 'place']), null)).toEqual({ goal: 'done', place: 'done', days: 'current', minutes: 'upcoming' });
  });
  it('with everything answered no step is current', () => {
    const s = stepStates(ids, new Set(ids), null);
    expect(Object.values(s).every((v) => v === 'done')).toBe(true);
  });
  it('editing an earlier step opens only it and keeps the later answers', () => {
    expect(stepStates(ids, new Set(['goal', 'place', 'days']), 'place')).toEqual({ goal: 'done', place: 'current', days: 'done', minutes: 'upcoming' });
  });
  it('editing an id that is not in the list is ignored', () => {
    expect(stepStates(ids, new Set(['goal']), 'nope').place).toBe('current');
  });
});

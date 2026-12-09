import { describe, expect, it } from 'vitest';
import { doneCardLabels } from './doneCard';

describe('doneCardLabels (plan 3b task 4: Home is the day, the Done card is the session)', () => {
  it('says "this session" on the numbers that are one session\'s, so they are never read as the day\'s total', () => {
    const l = doneCardLabels();
    expect(l.time).toMatch(/this session/);
    expect(l.kcal).toMatch(/this session/);
    expect(l.kcal).toMatch(/estimated/);
  });
});

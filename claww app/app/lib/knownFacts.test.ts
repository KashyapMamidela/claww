import { describe, expect, it } from 'vitest';
import { knownFacts, learningMeter, agoText, sourceWord } from './knownFacts';

const now = new Date('2026-12-09T10:00:00Z');
const profile = { height: 175, weight: 68, age: 21, gender: 'male', training_months: 12, session_minutes: 55, injuries: [{ part: 'knee', severity: 'mild', until: '2026-12-20' }], personalization_profile: { workoutDefaults: { daysPerWeek: 4 }, nutritionDefaults: { protein_g: 140 } } };
const empty = { weightLog: null, sleepNights: [] as string[], lastSleep: null, resources: null };

describe('knownFacts', () => {
  it('every fact has a source word and an age', () => {
    const facts = knownFacts(profile as never, { ...empty, weightLog: { kg: 67.5, at: '2026-12-07T08:00:00Z' }, lastSleep: { hours: 7, at: '2026-12-09T06:00:00Z' }, sleepNights: ['2026-12-09'] }, now);
    for (const f of facts) {
      expect(f.label.length).toBeGreaterThan(0);
      expect(sourceWord(f.source).length).toBeGreaterThan(0);
      expect(f.age.length).toBeGreaterThan(0);
    }
    const w = facts.find((f) => f.label === 'Weight')!;
    expect(w.value).toBe('67.5 kg');
    expect(w.source).toBe('logged');
    expect(w.age).toBe('2 days ago');
  });
  it('a typed weight with no log reads as told by the user', () => {
    const w = knownFacts(profile as never, empty, now).find((f) => f.label === 'Weight')!;
    expect(w.source).toBe('user');
    expect(w.value).toBe('68 kg');
  });
  it('missing facts read Not yet and say where to add them', () => {
    const facts = knownFacts({ personalization_profile: {} } as never, empty, now);
    const h = facts.find((f) => f.label === 'Height')!;
    expect(h.value).toBe('Not yet');
    expect(h.hint).toBeTruthy();
    expect(h.editable).toBe(true);
    expect(facts.find((f) => f.label === 'Last night\'s sleep')!.value).toBe('Not yet');
  });
  it('groups: Body, Training, Food, Sleep', () => {
    expect(new Set(knownFacts(profile as never, empty, now).map((f) => f.group))).toEqual(new Set(['Body', 'Training', 'Food', 'Sleep']));
  });
  it('lists an active injury and ignores an expired one', () => {
    const inj = (u: string) => knownFacts({ ...profile, injuries: [{ part: 'knee', severity: 'mild', until: u }] } as never, empty, now).find((f) => f.label === 'Pain areas')!.value;
    expect(inj('2026-12-20')).toMatch(/knee/i);
    expect(inj('2026-12-01')).toBe('None');
  });
});

describe('learningMeter', () => {
  it('counts days of 14 and caps at 14', () => {
    expect(learningMeter(4)).toEqual({ days: 4, of: 14, line: 'Learning you: 4 of 14 days' });
    expect(learningMeter(30).days).toBe(14);
    expect(learningMeter(-2).days).toBe(0);
  });
});

describe('agoText', () => {
  it('reads plain words', () => {
    expect(agoText('2026-12-09T09:00:00Z', now)).toBe('today');
    expect(agoText('2026-12-08T09:00:00Z', now)).toBe('yesterday');
    expect(agoText('2026-12-02T09:00:00Z', now)).toBe('7 days ago');
  });
});

import { distinctLocalDays } from './knownFacts';
describe('distinctLocalDays', () => {
  const now = new Date(2026, 11, 9, 12, 0); // local noon, 9 Dec
  const at = (d: number, h = 10) => new Date(2026, 11, d, h, 0).toISOString();
  it('counts a day once however many logs it has, from any source', () => {
    expect(distinctLocalDays([at(9, 8), at(9, 20), at(8), at(5)], now)).toBe(3);
  });
  it('ignores logs older than 14 days and future ones', () => {
    expect(distinctLocalDays([at(9), new Date(2026, 10, 20).toISOString(), new Date(2026, 11, 12).toISOString()], now)).toBe(1);
  });
  it('is 0 with no logs', () => expect(distinctLocalDays([], now)).toBe(0));
});

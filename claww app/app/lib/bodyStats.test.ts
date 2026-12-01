import { describe, expect, it } from 'vitest';
import { BODY_LIMITS, checkBodyStat, cleanBodyInput, parseBodyNumber } from './bodyStats';

describe('parseBodyNumber', () => {
  it('reads a decimal comma as a decimal point', () => expect(parseBodyNumber('70,5')).toBe(70.5));
  it('trims spaces', () => expect(parseBodyNumber(' 175 ')).toBe(175));
  it('returns null for empty text', () => expect(parseBodyNumber('')).toBeNull());
  it('returns null for text that is not a number', () => expect(parseBodyNumber('7o')).toBeNull());
  it('returns null for two decimal separators', () => expect(parseBodyNumber('7.0,5')).toBeNull());
});

describe('checkBodyStat', () => {
  it('rejects 720 kg (R53)', () => expect(checkBodyStat('weightKg', 720)).toBe('Weight must be between 30 and 250 kg'));
  it('rejects 1780 cm (R53)', () => expect(checkBodyStat('heightCm', 1780)).toBe('Height must be between 120 and 230 cm'));
  it('accepts 13 years (age gate removed, owner 2026-12-01)', () => expect(checkBodyStat('age', 13)).toBeNull());
  it('rejects 12 years with the range', () => expect(checkBodyStat('age', 12)).toBe('Age must be between 13 and 80'));
  it('rejects 81 years with the range', () => expect(checkBodyStat('age', 81)).toBe('Age must be between 13 and 80'));
  it('asks for a missing weight', () => expect(checkBodyStat('weightKg', null)).toBe('Enter your weight'));
  it('accepts the upper height limit', () => expect(checkBodyStat('heightCm', 230)).toBeNull());
  it('keeps the limits the plan pins', () => {
    expect(BODY_LIMITS).toEqual({ heightCm: [120, 230], weightKg: [30, 250], age: [13, 80] });
  });
});

describe('review fixes', () => {
  it('keeps a decimal comma while typing (review 1)', () => expect(cleanBodyInput('70,5')).toBe('70,5'));
  it('drops letters while typing', () => expect(cleanBodyInput('7a0.5kg')).toBe('70.5'));
  it('needs a whole-number age (profiles.age is INT)', () => expect(checkBodyStat('age', 25.5)).toBe('Enter your age in whole years'));
});

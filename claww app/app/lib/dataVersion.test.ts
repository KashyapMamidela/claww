import { describe, expect, it } from 'vitest';
import { affects } from './requestCache';

describe('affects', () => {
  it('reacts to a watched table', () => expect(affects('water_logs:', ['water_logs:', 'meal_logs:'])).toBe(true));
  it('ignores an unrelated table', () => expect(affects('workout_logs:', ['water_logs:'])).toBe(false));
  it('reacts to a narrower key under a watched table', () => expect(affects('meal_logs:u1:', ['meal_logs:'])).toBe(true));
  it('reacts to a full clear (sign-out)', () => expect(affects('', ['plan:'])).toBe(true));
});

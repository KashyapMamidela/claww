import { describe, expect, it } from 'vitest';
import { SHAPES } from './shapes';
import { MUSCLE_IDS, MUSCLES } from './muscleIds';

describe('BodyMap muscle ids', () => {
  for (const sex of ['male', 'female'] as const) {
    it(`every muscle maps to shapes in ${sex}`, () => {
      const present = new Set(SHAPES[sex].map((s) => s.m));
      for (const m of MUSCLES) {
        expect(MUSCLE_IDS[m].some((id) => present.has(id)), m).toBe(true);
      }
    });
  }
});

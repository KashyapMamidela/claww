import { describe, expect, it } from 'vitest';
import { localDay, namesKey, protein24hKey, tableKey } from './cacheKeys';

describe('protein24hKey', () => {
  it('is one meal_logs key per user, shared by the recovery score and the recovery inputs', () => {
    expect(protein24hKey('u1')).toBe(protein24hKey('u1'));
    expect(protein24hKey('u1').startsWith('meal_logs:u1:')).toBe(true);
    expect(protein24hKey('u1')).not.toBe(protein24hKey('u2'));
  });
});

describe('tableKey', () => {
  it('starts with the table so invalidate("<table>:") clears it', () => {
    expect(tableKey('workout_logs', 'u1', 'recent', 96).startsWith('workout_logs:')).toBe(true);
  });

  it('is the same for two readers of the same rows', () => {
    expect(tableKey('meal_logs', 'u1', 'day', '2026-12-01')).toBe(tableKey('meal_logs', 'u1', 'day', '2026-12-01'));
  });

  it('differs by user and by scope', () => {
    expect(tableKey('meal_logs', 'u1', 'day', 'a')).not.toBe(tableKey('meal_logs', 'u2', 'day', 'a'));
    expect(tableKey('meal_logs', 'u1', 'day', 'a')).not.toBe(tableKey('meal_logs', 'u1', 'day', 'b'));
  });
});

describe('namesKey', () => {
  it('ignores order, case and repeats of exercise names', () => {
    expect(namesKey(['Bench Press', 'squat', 'Squat'])).toBe(namesKey(['SQUAT', 'bench press']));
  });
});

describe('localDay', () => {
  it('uses the local calendar day, so a new day never reads yesterday', () => {
    expect(localDay(new Date(2026, 11, 1, 23, 59))).toBe('2026-12-01');
    expect(localDay(new Date(2026, 11, 2, 0, 1))).toBe('2026-12-02');
  });
});

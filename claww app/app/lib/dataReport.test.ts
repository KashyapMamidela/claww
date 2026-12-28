import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

// Plan 5, task 8: the L3 pass. The report is the evidence, so the test runs it.
describe('data report (L3)', () => {
  it('resolves all 200 top dishes and has no exercise coverage gap', () => {
    const out = execFileSync('node', ['../database/report.mjs', '--no-write'], { encoding: 'utf8' });
    expect(out).toMatch(/top200 200\/200/);
    expect(out).toMatch(/0 coverage gaps/);
  }, 60000);
});

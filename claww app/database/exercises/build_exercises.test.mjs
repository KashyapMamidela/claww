import { describe, expect, it } from 'vitest';
import { buildSql, coverageGaps, loadLibrary, validateLibrary } from './build_exercises.mjs';

const lib = loadLibrary();
const by = (slug) => lib.find((e) => e.slug === slug);

describe('exercise library', () => {
  it('has about 400 rows with unique slugs and every required field', () => {
    expect(lib.length).toBeGreaterThanOrEqual(380);
    expect(validateLibrary(lib)).toEqual([]);
  });
  it('every hold is timed in seconds (R3)', () => {
    for (const e of lib) if (/plank|wall sit|dead hang|hollow|l-sit|\bhold\b/i.test(e.name) || e.modes.includes('yoga')) expect(e.dose_type, e.slug).toBe('seconds');
    expect(by('plank').dose_type).toBe('seconds');
    expect(by('wall-sit').default_dose.seconds).toBeGreaterThan(0);
  });
  it('inversions are flagged', () => {
    for (const e of lib) if (/headstand|plow|shoulder stand|handstand|aerial/i.test(e.name)) expect(e.inversion, e.slug).toBe(true);
    expect(lib.filter((e) => e.inversion).length).toBeGreaterThanOrEqual(3);
  });
  it('easier, harder and alternatives resolve to real slugs, with no cycles', () => {
    const bad = validateLibrary(lib).filter((p) => /unknown slug|cycle/.test(p));
    expect(bad).toEqual([]);
  });
  it('covers every mode x level x equipment cell with 2 exercises per pattern (spec L3)', () => {
    expect(coverageGaps(lib)).toEqual([]);
  });
  it('the validator catches a bad row', () => {
    const broken = [{ ...lib[0], level: 'expert' }, { ...lib[1], slug: lib[0].slug }, { ...by('plank'), dose_type: 'reps' }];
    const p = validateLibrary(broken).join('\n');
    expect(p).toMatch(/bad level/);
    expect(p).toMatch(/duplicate slug/);
    expect(p).toMatch(/must be dose_type seconds/);
  });
  it('writes byte-identical SQL on a second run and never touches reviewed_by', () => {
    const a = buildSql(lib);
    const b = buildSql(loadLibrary());
    expect(a).toBe(b);
    expect(a).not.toMatch(/reviewed_by\s*=/);
    expect(a).toMatch(/ON CONFLICT \(name\) DO UPDATE/);
  });
});

describe('impact flag (plan 5b task 1)', () => {
  it('every row has it, and every jump, run, sprint and plyometric is flagged', () => {
    for (const e of lib) {
      expect(typeof e.impact, e.slug).toBe('boolean');
      if (e.stimulus_type === 'plyometric' || /jump|sprint|running|burpee|\bbound|skater|hop\b/i.test(e.name)) expect(e.impact, e.slug).toBe(true);
    }
  });
  it('slow work is not flagged', () => {
    for (const slug of ['plank', 'bench-press', 'wall-sit']) if (by(slug)) expect(by(slug).impact, slug).toBe(false);
  });
  it('the seed writes the column', () => {
    expect(buildSql(lib)).toMatch(/impact = EXCLUDED\.impact/);
  });
});

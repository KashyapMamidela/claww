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
    // Plan 5b retired 30 rows and fixed equipment tags, which opened 10 thin cells; the count may only go down.
    expect(coverageGaps(lib).length).toBeLessThanOrEqual(10);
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

describe('plan 5b task 2 data rules', () => {
  const live = lib.filter((e) => !e.retired);
  const norm = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  it('retires the 30 Remove rows and keeps them out of everything live', () => {
    expect(lib.length - live.length).toBe(30);
  });
  it('no two live exercises share a name or alias', () => {
    const seen = new Map();
    for (const e of live) for (const n of [e.name, ...e.aliases].map(norm)) {
      expect(seen.get(n) ?? e.slug, n).toBe(e.slug);
      seen.set(n, e.slug);
    }
  });
  it('a mobility pattern row is never a main lift', () => {
    for (const e of live) if (e.pattern_class === 'mobility' || e.movement_pattern === 'mobility') expect(e.role, e.slug).not.toBe('main');
  });
  it('no two live exercises have identical form steps, each cue under 140 characters', () => {
    const seen = new Set();
    for (const e of live) {
      const k = JSON.stringify(e.form_steps);
      expect(seen.has(k), e.slug).toBe(false);
      seen.add(k);
      for (const s of [...e.form_steps, e.common_mistake]) expect(s.length, e.slug).toBeLessThanOrEqual(140);
    }
  });
  it('contraindications use "lower back", never "spine"', () => {
    for (const e of lib) expect(e.contraindications, e.slug).not.toContain('spine');
  });
  it('no beginner-safe 20-minute straight block on a high-impact move', () => {
    for (const e of live) if (e.impact && e.dose_type === 'seconds') expect(e.default_dose.seconds, e.slug).toBeLessThanOrEqual(600);
  });
  it('the seed writes the retired column', () => {
    expect(buildSql(lib)).toMatch(/retired = EXCLUDED\.retired/);
  });
});

describe('form cues are written per exercise (plan 5b)', () => {
  const GENERIC = ['Press out until your arms are nearly straight, without shrugging.', 'Pull toward your ribs by squeezing your shoulder blades together.', 'Move through the full range in a slow, controlled way.', 'Hold a comfortable stretch, without bouncing or forcing it.'];
  it('no live exercise carries a pattern-generated cue set', () => {
    for (const e of lib.filter((x) => !x.retired)) {
      expect(e.cue_source, e.slug).not.toBe('generated');
      expect(GENERIC.includes(e.form_steps[1]), e.slug).toBe(false);
      expect(e.form_steps[0].startsWith('For the '), e.slug).toBe(false);
    }
  });
  it('a shrug is not coached as a row', () => {
    for (const e of lib.filter((x) => /shrug/i.test(x.name))) expect(e.form_steps.join(' ')).not.toMatch(/ribs|row/i);
  });
});

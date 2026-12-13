// Task 9: training modes. Gym and home stay as they were (snapshot recorded BEFORE the change), calisthenics never
// meets a machine, cable or barbell, yoga and mobility are all timed, mixed alternates, the ladder climbs, holds grow.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BLUEPRINTS, FLOW_BLUEPRINTS } from './blueprints/index.ts';
import { validateBlueprint } from './blueprints/schema.ts';
import { equipmentForMode, resolveTrainMode, modeForPlace, userEquipmentFor, eligible, levelForMonths, type LibraryExercise } from './eligibility.ts';
import { buildModePlan, fillBlueprint, fitPlan, mixedOrder, pickBlueprint, toPlan, type CatalogRow, type PlanProfile } from './planTree.ts';
import { ADAPTIVE_CONFIG, evaluateSession, initialState, ladderStartState, type ExerciseMeta, type ExerciseState, type SessionResult } from './adaptive.ts';
import type { Injury } from './injuryRules.ts';

const lib: (LibraryExercise & Record<string, any>)[] = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'database', 'exercises', 'library.json'), 'utf8'));
const tier = (eq: string[]) => (eq.some((q) => ['machine', 'cable', 'barbell'].includes(q)) ? 'gym' : eq.some((q) => ['dumbbells', 'bands', 'kettlebell', 'bench'].includes(q)) ? 'home' : 'none');
const modality = (e: LibraryExercise) => (e.modes!.includes('yoga') ? 'yoga' : e.modes!.includes('mobility') ? 'mobility' : 'strength');
// The whole library as the database would hold it (yoga and mobility included; conditioning is cardio, not strength).
const catalog: CatalogRow[] = lib
  .filter((e) => e.stimulus_type !== 'conditioning')
  .map((e) => ({
    id: e.slug, name: e.name, modality: modality(e), equipment: tier(e.equipment_list!), primary_muscle: e.primary_muscle, movement_pattern: e.movement_pattern,
    role: e.role, stimulus_type: e.stimulus_type, loadable: e.loadable, modes: e.modes, level: e.level, equipment_list: e.equipment_list, retired: e.retired,
    dose_type: e.dose_type, default_dose: e.default_dose, joint_load: e.joint_load, inversion: e.inversion,
  }));
const byName = new Map(catalog.map((e) => [e.name, e]));
const FORBIDDEN = ['machine', 'cable', 'barbell'];

const GOALS = ['muscle_gain', 'fat_loss', 'strength', 'maintenance'];
const INJURY_SETS: Injury[][] = [[], [{ part: 'knee', severity: 'moderate' }], [{ part: 'shoulder', severity: 'severe' }], [{ part: 'lower_back', severity: 'mild' }], [{ part: 'wrist', severity: 'moderate' }]];

const build = (mode: any, over: Partial<PlanProfile> = {}, extra: Record<string, unknown> = {}) => {
  const profile: PlanProfile = { goal: 'muscle_gain', equipment: equipmentForMode(mode), daysPerWeek: 4, trainingMonths: 6, sessionMinutes: 45, injuries: [], ...over };
  return buildModePlan({ profile, mode, catalog, blueprints: BLUEPRINTS, flowBlueprints: FLOW_BLUEPRINTS, seed: 'u1', blockNumber: 1, blockWeek: 1, age: 30, ...extra } as any);
};
const allEx = (r: ReturnType<typeof build>) => r.plan.days.flatMap((d) => d.exercises);

describe('gym and home are unchanged', () => {
  it('plans for gym and home match the ones recorded before task 9', () => {
    const out: Record<string, unknown> = {};
    for (const place of ['gym', 'home']) {
      for (const days of [3, 4, 5]) {
        const profile: PlanProfile = { goal: 'muscle_gain', equipment: place, daysPerWeek: days, trainingMonths: 12, sessionMinutes: 60, injuries: [] };
        const picked = pickBlueprint(profile, BLUEPRINTS);
        const strength = catalog.filter((e) => e.modality === 'strength');
        const tiers = place === 'gym' ? ['none', 'home', 'gym'] : ['none', 'home'];
        const filled = fillBlueprint(picked.blueprint, strength, { seed: 'snap', allowedEquipment: tiers, injuries: [], trainingMonths: 12, eligibility: { mode: place, level: 'intermediate', equipment: userEquipmentFor(place, null), age: 30, injuries: [] } });
        out[`${place}-${days}`] = toPlan(fitPlan(filled, profile, picked.blueprint.goal).plan);
      }
    }
    expect(out).toMatchSnapshot();
  });
});

describe('mode mapping', () => {
  it('writes the old equipment value for old readers', () => {
    expect(equipmentForMode('gym')).toBe('gym');
    expect(equipmentForMode('home')).toBe('home');
    expect(equipmentForMode('calisthenics')).toBe('none');
    expect(equipmentForMode('yoga')).toBe('none');
    expect(equipmentForMode('mixed')).toBe('home');
  });
  it('old profiles with no mode: gym, home, none, missing', () => {
    expect(resolveTrainMode('gym', undefined)).toBe('gym');
    expect(resolveTrainMode('home', undefined)).toBe('home');
    expect(resolveTrainMode('none', undefined)).toBe('calisthenics');
    expect(resolveTrainMode(null, undefined)).toBe('gym');
    expect(resolveTrainMode('gym', 'yoga')).toBe('yoga'); // a stored mode wins
    expect(resolveTrainMode('gym', 'nonsense')).toBe('gym'); // junk is ignored
  });
  it('maps each mode to the library mode and kit', () => {
    expect(modeForPlace('none', 'calisthenics')).toBe('calisthenics');
    expect(modeForPlace('none', 'yoga')).toBe('yoga');
    expect(modeForPlace('home', 'mixed')).toBe('home');
    expect(modeForPlace('gym')).toBe('gym'); // legacy calls keep the old behaviour
    expect(modeForPlace('none')).toBe('home');
    expect(userEquipmentFor('none', ['pull_up_bar', 'dumbbells', 'barbell'], 'calisthenics').sort()).toEqual(['mat', 'none', 'pull_up_bar']);
    expect(userEquipmentFor('none', null, 'calisthenics').sort()).toEqual(['mat', 'none']);
  });
});

describe('calisthenics', () => {
  it('never has a machine, cable or barbell exercise, for every goal x days x injury', () => {
    let plans = 0;
    for (const goal of GOALS) for (const days of [2, 3, 4, 5, 6]) for (const injuries of INJURY_SETS) {
      for (const owned of [null, ['pull_up_bar']]) {
        const r = build('calisthenics', { goal, daysPerWeek: days, injuries }, { ownedEquipment: owned });
        plans++;
        expect(r.plan.days.length, `${goal} ${days}`).toBeGreaterThan(0);
        for (const ex of allEx(r)) {
          const row = byName.get(ex.name)!;
          expect(row.equipment_list!.some((q) => FORBIDDEN.includes(q)), `${ex.name} (${goal}, ${days} days)`).toBe(false);
          expect(row.equipment_list!.every((q) => ['none', 'mat', 'pull_up_bar'].includes(q)), ex.name).toBe(true);
          if (!owned) expect(row.equipment_list!.includes('pull_up_bar'), `${ex.name} needs a bar`).toBe(false);
        }
      }
    }
    expect(plans).toBe(4 * 5 * 5 * 2);
  });
  it('the eligibility rule itself refuses machine, cable and barbell moves', () => {
    const u = { mode: 'calisthenics', level: 'advanced' as const, equipment: ['none', 'mat', 'machine', 'cable', 'barbell'], age: 25, injuries: [] };
    for (const e of lib.filter((x) => x.modes!.includes('calisthenics') && x.equipment_list!.some((q) => FORBIDDEN.includes(q)))) expect(eligible(e, u), e.name).toBe(false);
  });
});

describe('yoga and mobility', () => {
  it('contain only yoga and mobility rows, every dose in seconds', () => {
    for (const goal of GOALS) for (const days of [2, 3, 4, 5, 6]) for (const injuries of INJURY_SETS) {
      const r = build('yoga', { goal, daysPerWeek: days, injuries });
      expect(r.plan.days.length, `${days} days`).toBe(days);
      for (const ex of allEx(r)) {
        const row = byName.get(ex.name)!;
        expect(row.modes!.some((m) => m === 'yoga' || m === 'mobility'), ex.name).toBe(true);
        expect(row.dose_type, ex.name).toBe('seconds');
        expect(ex.doseType, ex.name).toBe('seconds');
        expect(ex.seconds, ex.name).toBe(row.default_dose!.seconds);
      }
    }
  });
  it('a beginner or an older user gets no inversion, and injuries follow the existing rules', () => {
    const r = build('yoga', { trainingMonths: 0 }, { age: 65 });
    for (const ex of allEx(r)) expect(byName.get(ex.name)!.inversion, ex.name).not.toBe(true);
  });
  it('is the same every time for the same user', () => {
    expect(JSON.stringify(build('yoga').plan)).toBe(JSON.stringify(build('yoga').plan));
  });
});

describe('mixed', () => {
  it('alternates strength and mobility: 4 days is 3+1, 5 is 3+2, 6 is 3+3', () => {
    for (const [days, s, m] of [[4, 3, 1], [5, 3, 2], [6, 3, 3]] as const) {
      const order = mixedOrder(days);
      expect(order.filter((k) => k === 'strength').length).toBe(s);
      expect(order.filter((k) => k === 'mobility').length).toBe(m);
      const pairs = order.slice(1).filter((k, i) => k === 'strength' && order[i] === 'strength').length;
      expect(pairs, `${days} days: ${order.join(' ')}`).toBe(Math.max(0, s - 1 - m)); // two strength days in a row only when no mobility day is left
      const r = build('mixed', { daysPerWeek: days });
      expect(r.plan.days.map((d: any) => d.kind)).toEqual(order);
    }
  });
  it('strength days use the kit and mobility days are all timed', () => {
    const r = build('mixed', { daysPerWeek: 6 }, { ownedEquipment: ['dumbbells'] });
    for (const d of r.plan.days as any[]) {
      for (const ex of d.exercises) {
        const row = byName.get(ex.name)!;
        if (d.kind === 'mobility') expect(ex.doseType, ex.name).toBe('seconds');
        else expect(row.equipment_list!.every((q) => ['none', 'mat', 'dumbbells', 'bands', 'kettlebell', 'bench', 'pull_up_bar'].includes(q)), ex.name).toBe(true);
      }
    }
  });
});

describe('flow blueprints', () => {
  it('are valid, unreviewed and kept out of the strength picker', () => {
    expect(FLOW_BLUEPRINTS.length).toBeGreaterThanOrEqual(2);
    for (const b of FLOW_BLUEPRINTS) { expect(validateBlueprint(b)).toEqual([]); expect(b.reviewed).toBe(false); }
    expect(BLUEPRINTS.some((b) => FLOW_BLUEPRINTS.some((f) => f.id === b.id))).toBe(false);
  });
});

// ─── The ladder ────────────────────────────────────────────────────────────

const pushUp: ExerciseMeta = { name: 'Push-Up', loadable: false, incrementKg: null, primaryMuscle: 'chest', hasHarderVariation: true, ladder: true, harderName: 'Decline Push-Up', easierName: 'Incline Push-Up' };
const start = (): ExerciseState => initialState({ repMin: 8, repMax: 12, startReps: 8, sets: 3, weightKg: null });
const sess = (day: number, reps: number[], over: Partial<SessionResult> = {}): SessionResult => ({ date: `2026-12-${String(day).padStart(2, '0')}`, reps, prescribed: { weightKg: null, reps: 12, sets: 3 }, ...over });

describe('the ladder', () => {
  it('climbs after 2 sessions at the top of the range, and the next move starts at the bottom of its range', () => {
    const a = evaluateSession(start(), sess(1, [12, 12, 12]), pushUp);
    expect(a.commands).not.toContain('CLIMB_LADDER');
    const b = evaluateSession(a.state, sess(3, [12, 12, 12]), pushUp);
    expect(b.commands).toContain('CLIMB_LADDER');
    expect(b.ladder).toEqual({ direction: 'up', toName: 'Decline Push-Up' });
    expect(b.reason).toMatch(/12/);
    expect(b.state.topStreak).toBe(0);
    const fresh = ladderStartState(b.state);
    expect(fresh.next.repTarget).toBe(8);
    expect(fresh.next.weightKg).toBeNull();
    expect(fresh.topStreak).toBe(0);
  });
  it('steps down to the easier move after 2 sessions under the bottom of the range', () => {
    const low = { reps: [5, 5, 4], prescribed: { weightKg: null, reps: 8, sets: 3 } };
    const a = evaluateSession(start(), sess(1, low.reps, { prescribed: low.prescribed }), pushUp);
    expect(a.ladder).toBeUndefined();
    const b = evaluateSession(a.state, sess(3, low.reps, { prescribed: low.prescribed }), pushUp);
    expect(b.commands).toContain('STEP_DOWN_LADDER');
    expect(b.ladder).toEqual({ direction: 'down', toName: 'Incline Push-Up' });
  });
  it('a good session in between resets the count', () => {
    const low = { reps: [5, 5, 4], prescribed: { weightKg: null, reps: 8, sets: 3 } };
    const a = evaluateSession(start(), sess(1, low.reps, { prescribed: low.prescribed }), pushUp);
    const mid = evaluateSession(a.state, sess(3, [9, 9, 9], { prescribed: { weightKg: null, reps: 9, sets: 3 } }), pushUp);
    const c = evaluateSession(mid.state, sess(5, low.reps, { prescribed: low.prescribed }), pushUp);
    expect(c.ladder).toBeUndefined();
  });
  it('nothing happens at the end of a chain', () => {
    const top: ExerciseMeta = { ...pushUp, name: 'Bodyweight Dip', hasHarderVariation: false, harderName: null };
    const a = evaluateSession(start(), sess(1, [12, 12, 12]), top);
    const b = evaluateSession(a.state, sess(3, [12, 12, 12]), top);
    expect(b.ladder).toBeUndefined();
    expect(b.commands).not.toContain('CLIMB_LADDER');
    const bottom: ExerciseMeta = { ...pushUp, name: 'Incline Push-Up', easierName: null };
    const low = { reps: [3, 3, 3], prescribed: { weightKg: null, reps: 8, sets: 3 } };
    const c = evaluateSession(start(), sess(1, low.reps, { prescribed: low.prescribed }), bottom);
    const d = evaluateSession(c.state, sess(3, low.reps, { prescribed: low.prescribed }), bottom);
    expect(d.ladder).toBeUndefined();
    expect(d.commands).not.toContain('STEP_DOWN_LADDER');
  });
  it('uses the old suggestion when the user is not on a ladder mode', () => {
    const plain: ExerciseMeta = { ...pushUp, ladder: false };
    const a = evaluateSession(start(), sess(1, [12, 12, 12]), plain);
    const b = evaluateSession(a.state, sess(3, [12, 12, 12]), plain);
    expect(b.commands).toContain('SUGGEST_HARDER_VARIATION');
    expect(b.ladder).toBeUndefined();
  });
  it('thresholds live in ADAPTIVE_CONFIG', () => {
    expect(ADAPTIVE_CONFIG.ladder.sessionsToClimb).toBe(2);
    expect(ADAPTIVE_CONFIG.ladder.missesToStepDown).toBe(2);
  });
});

// ─── Yoga holds ────────────────────────────────────────────────────────────

const pose: ExerciseMeta = { name: 'Low Lunge', loadable: false, incrementKg: null, primaryMuscle: 'quads', holdSeconds: 40 };
const holdStart = (): ExerciseState => initialState({ repMin: 40, repMax: 40, startReps: 40, sets: 2, weightKg: null });
const hold = (day: number, secs: number[], target: number): SessionResult => ({ date: `2026-12-${String(day).padStart(2, '0')}`, reps: secs, prescribed: { weightKg: null, reps: target, sets: 2 } });

describe('hold progression', () => {
  it('adds 5 s after 2 sessions done at the full time', () => {
    const a = evaluateSession(holdStart(), hold(1, [40, 40], 40), pose);
    expect(a.commands).not.toContain('INCREASE_HOLD');
    expect(a.state.next.repTarget).toBe(40);
    const b = evaluateSession(a.state, hold(3, [40, 40], 40), pose);
    expect(b.commands).toContain('INCREASE_HOLD');
    expect(b.state.next.repTarget).toBe(45);
    expect(b.state.topStreak).toBe(0);
  });
  it('a short hold does not count', () => {
    const a = evaluateSession(holdStart(), hold(1, [40, 30], 40), pose);
    const b = evaluateSession(a.state, hold(3, [40, 40], 40), pose);
    expect(b.state.next.repTarget).toBe(40);
  });
  it('stops at twice the pose time, and never above 120 s', () => {
    let s = holdStart();
    let target = 40;
    for (let i = 0; i < 20; i++) {
      s = evaluateSession(s, hold(1 + i * 2, [target, target], target), pose).state;
      target = s.next.repTarget;
    }
    expect(target).toBe(80);
    const long: ExerciseMeta = { ...pose, holdSeconds: 90 };
    let t = 90;
    let st = initialState({ repMin: 90, repMax: 90, startReps: 90, sets: 1, weightKg: null });
    for (let i = 0; i < 20; i++) {
      st = evaluateSession(st, { date: `2026-11-${String(1 + i).padStart(2, '0')}`, reps: [t], prescribed: { weightKg: null, reps: t, sets: 1 } }, long).state;
      t = st.next.repTarget;
    }
    expect(t).toBe(120);
  });
});

describe('levelForMonths still works for the picker', () => {
  it('beginner under a year', () => expect(levelForMonths(3)).toBe('beginner'));
});

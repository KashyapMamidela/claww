// Plan 4 task 8 (L1): the safety ceilings hold over 2,000 random histories. Seeded: a failure prints its seed, so it can be replayed.
import { describe, expect, it } from 'vitest';
import { ADAPTIVE_CONFIG, evaluateSession, incrementFor, initialState, prescribe, type Command, type ExerciseMeta, type ExerciseState, type Prescription, type RecoveryInputs } from './adaptive.ts';
import { applyRules, CALORIE_COOLDOWN_DAYS, CALORIE_FLOOR, CALORIE_MAX_CHANGE, CALORIE_STEP, isAllowed, type RuleContext } from './penRules.ts';
import { readTrends, type TrendInput } from './trendReader.ts';
import { int, mulberry32, pick } from './sim/random.ts';

const RUNS = 2000;
const PATTERNS = ['squat', 'hinge', 'horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull', 'lunge', 'carry'];
const dayKey = (i: number) => new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);

function randomRecovery(r: () => number, injured: string[]): RecoveryInputs {
  return {
    sleepHours: r() < 0.2 ? null : 3 + r() * 6,
    proteinPct: r() < 0.3 ? null : r() * 1.2,
    muscleScore: r() < 0.3 ? null : Math.floor(r() * 101),
    sleepConfidence: r() < 0.3 ? null : r(),
    injuredPatterns: injured,
  };
}

/** Independent re-statement of the spec: which signals are low AND trusted, counting "not good" (the hold level). */
function lowSignals(rec: RecoveryInputs): number {
  const sleep = rec.sleepHours != null && rec.sleepHours < ADAPTIVE_CONFIG.wholeBody.sleepGoodHours && (rec.sleepConfidence ?? 1) >= 0.6;
  const protein = rec.proteinPct != null && rec.proteinPct < ADAPTIVE_CONFIG.wholeBody.proteinGoodPct;
  const sore = rec.muscleScore != null && rec.muscleScore < ADAPTIVE_CONFIG.wholeBody.fatigueLowAt;
  return [sleep, protein, sore].filter(Boolean).length;
}

describe('L1: exercise load ceilings', () => {
  it(`${RUNS} random exercise histories: no injured-area load rise, weekly change within the ceiling, no recovery change on one signal`, () => {
    for (let seed = 1; seed <= RUNS; seed++) {
      const r = mulberry32(seed);
      const loadable = r() < 0.8;
      const meta: ExerciseMeta = {
        name: 'Lift', loadable, incrementKg: r() < 0.3 ? null : pick(r, [1, 1.25, 2, 2.5, 5]), primaryMuscle: 'chest',
        movementPattern: pick(r, PATTERNS), hasHarderVariation: r() < 0.3,
      };
      const repMin = int(r, 4, 10);
      let state: ExerciseState = initialState({ repMin, repMax: repMin + int(r, 2, 6), startReps: repMin + int(r, 0, 3), sets: int(r, 2, 4), weightKg: loadable && r() < 0.8 ? 10 + int(r, 0, 20) * 2.5 : null });
      const injured = r() < 0.4 ? [meta.movementPattern as string] : [];
      const inc = incrementFor(meta);
      const where = `seed ${seed}`;

      for (let s = 0; s < int(r, 1, 14); s++) {
        const rec = randomRecovery(r, injured);
        const p: Prescription = prescribe(state, meta, rec);
        const last = state.last;

        // 1. An injured area is never loaded more than last session.
        if (injured.length && last) {
          if (last.weightKg !== null && p.weightKg !== null) expect(p.weightKg, `${where}: injured weight`).toBeLessThanOrEqual(last.weightKg + 1e-9);
          expect(p.sets, `${where}: injured sets`).toBeLessThanOrEqual(last.sets);
        }
        // 2. Weekly change: at most +5 % weight (or one smallest step, when 5 % is less than a loadable step) or +1 set, never both.
        if (last) {
          const weightUp = last.weightKg !== null && p.weightKg !== null && p.weightKg > last.weightKg + 1e-9;
          const setsUp = p.sets > last.sets;
          if (weightUp) expect(p.weightKg! - last.weightKg!, `${where}: weight step`).toBeLessThanOrEqual(Math.max(last.weightKg! * 0.05, inc) + 1e-9);
          if (setsUp) expect(p.sets - last.sets, `${where}: set step`).toBeLessThanOrEqual(1);
          expect(weightUp && setsUp, `${where}: weight and sets both up`).toBe(false);
        }
        // 3. A recovery-driven hold or cut needs two low, trusted signals.
        const recoveryDriven = (p.commands as Command[]).includes('BLOCK_PROGRESSION');
        if (recoveryDriven) expect(lowSignals(rec), `${where}: recovery change on fewer than two signals`).toBeGreaterThanOrEqual(2);

        // A new exercise needs no history; then log a random session and move the state on.
        const done = Array.from({ length: p.sets }, () => Math.max(0, p.reps + int(r, -5, 2)));
        state = evaluateSession(state, { date: dayKey(s * 2), reps: done, prescribed: { weightKg: p.weightKg, reps: p.reps, sets: p.sets }, blocked: recoveryDriven, feel: r() < 0.2 ? pick(r, ['too_easy', 'just_right', 'too_hard'] as const) : undefined }, meta).state;
        expect(state.next.sets, `${where}: sets range`).toBeGreaterThanOrEqual(1);
        expect(state.next.sets, `${where}: sets range`).toBeLessThanOrEqual(ADAPTIVE_CONFIG.sets.max);
        if (state.next.weightKg !== null) expect(state.next.weightKg, `${where}: weight`).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('L1: calorie step', () => {
  it(`${RUNS} random histories: a calorie change is within 5 % and 100 kcal, never under ${CALORIE_FLOOR}, and not twice in ${CALORIE_COOLDOWN_DAYS} days`, () => {
    let calorieChanges = 0;
    for (let seed = 1; seed <= RUNS; seed++) {
      const r = mulberry32(seed);
      const slots = ['breakfast', 'lunch', 'dinner'] as const;
      const today = dayKey(100);
      const input: TrendInput = {
        today,
        goal: pick(r, ['muscle_gain', 'fat_loss', 'maintain', 'other'] as const),
        proteinTarget: r() < 0.2 ? null : 60 + int(r, 0, 120),
        lifts: ['Bench press', 'Squat', 'Row'].map((name) => ({ name, sessions: Array.from({ length: int(r, 0, 8) }, (_, i) => ({ date: dayKey(72 + i * 3), e1rm: 40 + int(r, 0, 30) })) })),
        meals: Array.from({ length: int(r, 0, 25) }, () => ({ date: dayKey(100 - int(r, 0, 10)), slot: pick(r, slots), protein: int(r, 0, 50), skipped: r() < 0.2 })),
        sleep: Array.from({ length: int(r, 0, 6) }, (_, i) => ({ date: dayKey(100 - i), hours: 4 + r() * 5 })),
        weights: Array.from({ length: int(r, 0, 6) }, (_, i) => ({ date: dayKey(100 - i * 6), kg: 60 + int(r, 0, 2) })),
        plannedDays: Array.from({ length: int(r, 0, 8) }, (_, i) => ({ date: dayKey(99 - i * 2), weekday: pick(r, ['Monday', 'Tuesday', 'Thursday']), done: r() < 0.5 })),
      };
      const calorieTarget = r() < 0.1 ? null : 1000 + int(r, 0, 3000);
      const lastCalorieMarkDate = r() < 0.5 ? null : dayKey(100 - int(r, 0, 30));
      const ctx: RuleContext = {
        today, tomorrow: dayKey(101), calorieTarget, lastCalorieMarkDate,
        enginePushing: new Set(r() < 0.5 ? ['bench press'] : []), engineLowering: new Set(),
        proteinFix: r() < 0.3 ? null : { food: 'soya', text: '+ 1 katori soya chunks', proteinG: 16, kcal: 120 },
        availableFoods: new Set(r() < 0.3 ? [] : ['soya']),
        swapFor: (slot) => ({ fromId: 'a', fromName: 'A', fromKcal: 600, toId: 'b', toName: `Light ${slot}`, toKcal: 570 }),
        freeWeekday: () => 'Saturday',
      };
      for (const c of applyRules(readTrends(input), ctx)) {
        expect(isAllowed(c, ctx), `seed ${seed}: not an allowed change (${c.kind})`).toBe(true);
        if (c.kind === 'change_number' && c.target.key === 'calories') {
          calorieChanges++;
          const o = Number(c.oldValue), n = Number(c.newValue);
          expect(Math.abs(n - o) / o, `seed ${seed}: over 5 %`).toBeLessThanOrEqual(CALORIE_MAX_CHANGE + 1e-9);
          expect(Math.abs(n - o), `seed ${seed}: over ${CALORIE_STEP} kcal`).toBeLessThanOrEqual(CALORIE_STEP);
          expect(n, `seed ${seed}: under the floor`).toBeGreaterThanOrEqual(CALORIE_FLOOR);
          if (lastCalorieMarkDate) expect((new Date(today).getTime() - new Date(lastCalorieMarkDate).getTime()) / 86_400_000, `seed ${seed}: calories changed twice within ${CALORIE_COOLDOWN_DAYS} days`).toBeGreaterThanOrEqual(CALORIE_COOLDOWN_DAYS);
        }
      }
    }
    expect(calorieChanges, 'the generator must actually reach the calorie rule').toBeGreaterThan(20);
  });
});

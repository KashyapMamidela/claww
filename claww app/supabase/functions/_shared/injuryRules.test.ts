import { describe, expect, it } from 'vitest';
import { activeInjuries, isExerciseAllowed, loadCeilingPatterns, painArea, parseInjuries } from './injuryRules';

describe('something hurts (plan 4)', () => {
  const today = '2026-12-10';
  it('painArea is a mild injury that lasts 14 days', () => {
    expect(painArea('knee', today)).toEqual({ part: 'knee', severity: 'mild', until: '2026-12-24' });
  });
  it('activeInjuries drops an entry after its until date and keeps ones without a date', () => {
    const list = [{ part: 'knee' as const, severity: 'mild' as const, until: '2026-12-24' }, { part: 'hip' as const, severity: 'moderate' as const }];
    expect(activeInjuries(list, '2026-12-24')).toHaveLength(2);
    expect(activeInjuries(list, '2026-12-25')).toEqual([{ part: 'hip', severity: 'moderate' }]);
  });
  it('a hurting knee removes knee-dominant exercises from swap candidates', () => {
    const inj = [painArea('knee', today)];
    expect(isExerciseAllowed({ name: 'Walking Lunge', movement_pattern: 'lunge' }, inj)).toBe(false);
    expect(isExerciseAllowed({ name: 'Leg Extension', movement_pattern: 'knee_extension' }, inj)).toBe(false);
    expect(isExerciseAllowed({ name: 'Bench Press', movement_pattern: 'horizontal_push' }, inj)).toBe(true);
  });
  it('a plain mild injury without a date still removes nothing for the knee', () => {
    expect(isExerciseAllowed({ name: 'Walking Lunge', movement_pattern: 'lunge' }, [{ part: 'knee', severity: 'mild' }])).toBe(true);
  });
  it('loadCeilingPatterns names every pattern that loads the area, squats included', () => {
    const p = loadCeilingPatterns([painArea('knee', today)]);
    expect(p.has('squat') && p.has('lunge') && p.has('knee_extension')).toBe(true);
  });
  it('parseInjuries keeps the until date', () => {
    expect(parseInjuries([{ part: 'knee', severity: 'mild', until: '2026-12-24' }])[0].until).toBe('2026-12-24');
  });
});

// v2 plan 5b task 1: the trainer pre-review's rules (every row of tab "1 Injury rules" that is data).
import { INJURY_PARTS, SEEK_HELP_LINE, needsProfessional } from './injuryRules';
const ok = (name: string, pattern: string | null, inj: Parameters<typeof isExerciseAllowed>[1], extra: object = {}) => isExerciseAllowed({ name, movement_pattern: pattern, ...extra }, inj);
const knee = (severity: 'mild' | 'moderate' | 'severe') => [{ part: 'knee' as const, severity }];

describe('knee', () => {
  it('moderate: no jumps, running, sprints, pistol, sissy, shrimp or deep squats', () => {
    for (const [n, p, x] of [['Box Jump', 'conditioning', { stimulus_type: 'plyometric' }], ['Running', 'conditioning', {}], ['Hill Sprints', 'conditioning', {}], ['Pistol Squat', 'squat', {}], ['Sissy squat', 'knee_extension', {}], ['Shrimp Squat', 'squat', {}], ['Deep Squat Hold', 'mobility', {}], ['Jump Rope', 'conditioning', { impact: true }]] as const) {
      expect(ok(n, p, knee('moderate'), x), n).toBe(false);
    }
  });
  it('moderate still allows upper body and a plain goblet squat', () => {
    expect(ok('Bench Press', 'horizontal_push', knee('moderate'))).toBe(true);
    expect(ok('Goblet Squat', 'squat', knee('moderate'))).toBe(true);
  });
  it('mild blocks jumping only', () => {
    expect(ok('Jump Squat', 'squat', knee('mild'), { stimulus_type: 'plyometric' })).toBe(false);
    expect(ok('Walking Lunge', 'lunge', knee('mild'))).toBe(true);
  });
  it('severe leaves upper body and seated work only', () => {
    for (const [n, p] of [['Back Squat', 'squat'], ['Romanian Deadlift', 'hinge'], ['Calf Raise', 'calf_raise'], ['Leg Curl', 'knee_flexion'], ['Running', 'conditioning']] as const) expect(ok(n, p, knee('severe')), n).toBe(false);
    expect(ok('Bench Press', 'horizontal_push', knee('severe'))).toBe(true);
    expect(ok('Seated Dumbbell Curl', 'elbow_flexion', knee('severe'))).toBe(true);
  });
});

describe('lower back', () => {
  const lb = (severity: 'mild' | 'moderate' | 'severe') => [{ part: 'lower_back' as const, severity }];
  it('mild keeps back extensions but blocks good mornings and the Jefferson curl', () => {
    expect(ok('Back Extension', 'back_extension', lb('mild'))).toBe(true);
    expect(ok('Dumbbell Good Morning', 'hinge', lb('mild'))).toBe(false);
    expect(ok('Jefferson Curl Drill', 'mobility', lb('mild'))).toBe(false);
  });
  it('moderate blocks loaded flexion, back squat, bent-over rows, swings and the ab wheel', () => {
    for (const [n, p] of [['Dumbbell Weighted Sit-Up', 'core_flexion'], ['Russian twist', 'core_anti_rotation'], ['V-Up', 'core_flexion'], ['Barbell Back Squat', 'squat'], ['Bent-Over Row', 'horizontal_pull'], ['Kettlebell Swing', 'hinge'], ['Ab wheel rollout', 'core_anti_extension']] as const) {
      expect(ok(n, p, lb('moderate')), n).toBe(false);
    }
  });
});

describe('shoulder, wrist, ankle, hip, elbow, neck', () => {
  it('shoulder moderate blocks dips, pike push-ups, handstands, upright rows, flyes, pullovers, muscle-ups', () => {
    for (const [n, p] of [['Bench Dip', 'vertical_push'], ['Pike Push-Up', 'horizontal_push'], ['Wall Handstand Hold', 'vertical_push'], ['Upright Row', 'vertical_pull'], ['Flat dumbbell fly', 'horizontal_push'], ['Dumbbell pullover', 'vertical_pull'], ['Muscle-Up', 'vertical_pull']] as const) {
      expect(ok(n, p, [{ part: 'shoulder', severity: 'moderate' }]), n).toBe(false);
    }
  });
  it('shoulder severe also blocks hanging work', () => {
    expect(ok('Dead Hang', 'mobility', [{ part: 'shoulder', severity: 'severe' }])).toBe(false);
  });
  it('wrist moderate no longer blocks forearm planks but blocks push-ups, burpees, mountain climbers, crow', () => {
    const w = [{ part: 'wrist' as const, severity: 'moderate' as const }];
    expect(ok('Forearm Plank', 'core_anti_extension', w)).toBe(true);
    for (const n of ['Push-Up', 'Burpee', 'Mountain Climbers', 'Crow Pose']) expect(ok(n, null, w), n).toBe(false);
  });
  it('ankle moderate blocks jumping, running, lunges and calf raises', () => {
    const a = [{ part: 'ankle' as const, severity: 'moderate' as const }];
    expect(ok('Jump Rope', 'conditioning', a, { impact: true })).toBe(false);
    expect(ok('Walking Lunge', 'lunge', a)).toBe(false);
    expect(ok('Standing Calf Raise', 'calf_raise', a)).toBe(false);
  });
  it('hip moderate blocks deep squats and side lunges', () => {
    const h = [{ part: 'hip' as const, severity: 'moderate' as const }];
    expect(ok('Cossack Squat', 'lunge', h)).toBe(false);
    expect(ok('Deep Squat Hold', 'mobility', h)).toBe(false);
  });
  it('elbow moderate blocks dips, close-grip bench, diamond push-ups, skull crushers', () => {
    const e = [{ part: 'elbow' as const, severity: 'moderate' as const }];
    for (const n of ['Bodyweight Dip', 'Close-Grip Bench Press', 'Diamond Push-Up', 'Skull Crusher']) expect(ok(n, null, e), n).toBe(false);
  });
  it('neck mild blocks neck rolls and inversions; moderate blocks shrugs', () => {
    expect(ok('Neck Rolls', 'mobility', [{ part: 'neck', severity: 'mild' }])).toBe(false);
    expect(ok('Headstand', 'yoga', [{ part: 'neck', severity: 'mild' }])).toBe(false);
    expect(ok('Dumbbell shrug', 'horizontal_pull', [{ part: 'neck', severity: 'moderate' }])).toBe(false);
  });
});

describe('new parts and the severe message', () => {
  it('hamstring, chest, upper back, groin and foot are listed', () => {
    for (const p of ['hamstring', 'chest', 'upper_back', 'groin', 'foot']) expect(INJURY_PARTS.some((x) => x.part === p), p).toBe(true);
  });
  it('a hamstring moderate injury blocks hinges and leg curls; a chest one blocks flyes', () => {
    expect(ok('Romanian Deadlift', 'hinge', [{ part: 'hamstring', severity: 'moderate' }])).toBe(false);
    expect(ok('Leg Curl', 'knee_flexion', [{ part: 'hamstring', severity: 'moderate' }])).toBe(false);
    expect(ok('Pec deck fly', 'horizontal_push', [{ part: 'chest', severity: 'moderate' }])).toBe(false);
  });
  it('a severe injury returns the see-a-professional line for that area only', () => {
    expect(needsProfessional([{ part: 'knee', severity: 'severe' }, { part: 'neck', severity: 'mild' }])).toEqual(['knee']);
    expect(SEEK_HELP_LINE).toBe("With pain this strong, see a physio or doctor first. Today's plan skips this area.");
    expect(needsProfessional([{ part: 'knee', severity: 'moderate' }])).toEqual([]);
  });
});

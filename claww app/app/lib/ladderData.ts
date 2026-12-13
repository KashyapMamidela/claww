// Task 9: what a finished session does to ladders (climb / step down) and held poses (longer holds). Saved here so the player stays small.
import { supabase } from './supabase';
import { invalidate } from './requestCache';
import { evaluateSession, initialState, ladderStartState, type ExerciseState } from './engine';
import { getCatalog, getExerciseProgress, saveExerciseProgress, saveSessionOutcomes } from './adaptiveData';
import { catalogKey } from './muscleRecovery';
import { recordEngineMarks } from './penData';
import { applyLadderMove, holdSets } from './trainingModes';
import type { SessionOutcome } from './sessionPrescription';
import type { WorkoutPlan } from './data';
import { TTL, cachedQuery } from './requestCache';
import type { LadderRow } from './trainingModes';

interface Args {
  userId: string;
  sessionId: string;
  workoutId: string;
  plan: WorkoutPlan;
  dayIndex: number;
  /** Strength outcomes already worked out by sessionOutcomes. */
  outcomes: SessionOutcome[];
  /** Logged minutes per timed exercise name. */
  minutes: Record<string, number>;
  date: string;
}

export async function saveModeOutcomes(a: Args): Promise<void> {
  const exercises = a.plan.days[a.dayIndex]?.exercises ?? [];

  // Held poses: full time in 2 sessions adds seconds, through the same exercise_progress row.
  const poses = exercises.filter((e) => e.doseType === 'seconds' && (a.minutes[e.name] ?? 0) > 0);
  if (poses.length > 0) {
    const progress = await getExerciseProgress(a.userId, poses.map((e) => e.name)).catch(() => ({} as Record<string, ExerciseState>));
    const holds: SessionOutcome[] = poses.map((e) => {
      const target = e.seconds ?? e.reps;
      const prev = progress[catalogKey(e.name)];
      const before = prev ?? initialState({ repMin: target, repMax: target, startReps: target, sets: e.sets, weightKg: null });
      const evaluation = evaluateSession(
        before,
        { date: a.date, reps: holdSets(e.sets, a.minutes[e.name]), prescribed: { weightKg: null, reps: target, sets: e.sets }, weightKg: null, blocked: false },
        { name: e.name, loadable: false, incrementKg: null, primaryMuscle: '', holdSeconds: before.repMin }
      );
      return { name: e.name, exerciseId: e.exerciseId, before, evaluation };
    });
    await saveSessionOutcomes(a.userId, a.sessionId, holds);
  }

  // Ladders: the new move starts at the bottom of its range, the plan switches, and a pen mark says so.
  let plan = a.plan;
  const marks: Parameters<typeof recordEngineMarks>[1] = [];
  for (const o of a.outcomes) {
    const move = o.evaluation.ladder;
    if (!move) continue;
    const entry = Object.values(await getCatalog([move.toName]))[0];
    const s = o.evaluation.state;
    await saveExerciseProgress(a.userId, move.toName, entry?.id, ladderStartState(s));
    plan = applyLadderMove(plan, o.name, { name: move.toName, id: entry?.id }, s.repMin, s.repMax);
    marks.push({ name: o.name, kind: 'reps', oldText: o.name, newText: move.toName, note: move.direction === 'up' ? 'One rung up' : 'One rung back', reason: o.evaluation.reason });
  }
  if (plan !== a.plan) {
    await supabase.from('workouts').update({ plan }).eq('id', a.workoutId);
    invalidate('plan:');
    recordEngineMarks(a.userId, marks, a.date).catch(() => {});
  }
}

/** Every exercise with its easier / harder link, for "Rung n of N". One cached query. */
export async function getLadderRows(): Promise<LadderRow[]> {
  const { data } = await cachedQuery('exercises:ladder', TTL.profile, () => supabase.from('exercises').select('id, name, harder_variation_id, easier_variation_id'));
  return ((data ?? []) as { id: string; name: string; harder_variation_id: string | null; easier_variation_id: string | null }[]).map((r) => ({ id: r.id, name: r.name, harderId: r.harder_variation_id, easierId: r.easier_variation_id }));
}

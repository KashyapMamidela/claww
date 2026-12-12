import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { emitSessionSaved } from './sessionEvents';
import { sessionName } from './format';
import { AppState } from 'react-native';
import * as Haptics from 'expo-haptics';
import { isBarbellLift } from './plateMath';
import { getExerciseForms, getLastTimeSets, getProfile, logWorkoutDayEvent, logWorkoutSet, type WorkoutRow } from './data';
import type { ExerciseForm } from './exerciseForm';
import { useAppState } from './appState';
import { newClientId, useSetQueueFlusher } from './setQueueRuntime';
import { getLastWeights, getModalities, saveSessionOutcomes, saveSwap } from './adaptiveData';
import { catalogKey, type CatalogEntry } from './muscleRecovery';
import { clearLiveSession, loadLiveSession, markResumed, saveLiveSession } from './liveSessionStore';
import { shouldResetSession } from './accountTeardown';
import { commandPill, localDateKey, prescribeDay, reasonLine, sessionOutcomes, type PrescribedExercise } from './sessionPrescription';
import { refreshReminders } from './reminderSync';
import {
  adjustRest as adjustRestClock,
  elapsedSeconds,
  endRest,
  pause,
  restIsOver,
  resume,
  startClock,
  startRest,
  type ClockState,
} from './sessionClock';
import {
  applyLastTimeWeights,
  buildInitialState,
  currentSetIndex,
  isExerciseComplete,
  isSessionComplete,
  markDone,
  markSkipped,
  nextExerciseWithWork,
  sessionTotals,
  updateRow,
  type ExerciseState,
  type LastTimeMap,
  type SetRowState,
} from './sessionPlan';
import { restSecondsFor } from './engine';
import { lockActionStep, lockScreenContent } from './lockScreen';
import { endLiveActivity, syncLiveActivity } from './liveActivity';
import { isTimedModality, targetMinutes } from './timedExercise';
import { saveModeOutcomes } from './ladderData';
import { holdMinutes } from './trainingModes';
import { hideSessionNotification, onSessionNotificationAction, showSessionNotification } from '../modules/claww-session-notification';

/** Rest for an exercise the session knows nothing about (no catalog entry); NG PHASE 3.2 sets rest by role. */
export const REST_SECONDS = 90;

export type SessionStatus = 'idle' | 'active' | 'resting' | 'completed';

export interface SessionSummary {
  elapsedSeconds: number;
  setsCompleted: number;
  totalSetsPlanned: number;
  repsCompleted: number;
  exercisesCompleted: number;
  totalExercises: number;
  xpEarned: number;
  /** NG PHASE 12: for the session-complete card. */
  focus: string;
  /** Every set that was ticked, with the weight and reps actually logged (timed blocks and warm-ups excluded). */
  doneSets: { name: string; weightKg: number; reps: number }[];
  /** What the engine set for each exercise's next session, by exercise name. */
  nextTargets: Record<string, { weightKg: number | null; reps: number; sets: number }>;
  /** When the session started (ISO), so "volume vs last time" looks only at earlier sessions. */
  startedAtIso: string;
}

export interface LastCompletedSet {
  exerciseName: string;
  setNumber: number;
  totalSets: number;
  reps: number;
  weight: number;
}

interface WorkoutSessionState {
  status: SessionStatus;
  workout: WorkoutRow | null;
  dayIndex: number;
  exerciseIndex: number;
  /** Index of the first unlogged set of the current exercise, or -1 when it's complete. */
  setIndex: number;
  /** Every exercise's set rows — what the player renders and edits. */
  plan: ExerciseState[];
  /** Last session's sets per exercise name, for the "last" column. */
  lastTime: LastTimeMap;
  /** Form-guide content per exercise name — empty until the catalog has it (V2 PHASE 6.2 / 8). */
  forms: Record<string, ExerciseForm>;
  /** True once lastTime has loaded, so "first time doing this exercise" isn't guessed from an empty map. */
  lastTimeLoaded: boolean;
  /** Start, pause and rest timestamps. Changes only on those events — never
   * once a second — so ticking displays derive their value locally with
   * useNow (see components/player/clocks.tsx). */
  clock: ClockState | null;
  /** When the current rest ends (ms since epoch), or null. Same as clock.restEndsAt. */
  restEndsAt: number | null;
  isPaused: boolean;
  lastSummary: SessionSummary | null;
  /**
   * NG PHASE 12: "How did that feel?" Re-runs the session's performance step with the answer (too hard stops a
   * progression for a session, too easy counts a good session as a top one) and saves the new next-session numbers.
   * Returns the new targets by exercise name, or null when there is nothing to re-run.
   */
  applyFeel: (feel: 'too_easy' | 'just_right' | 'too_hard') => Promise<SessionSummary['nextTargets'] | null>;
  /** The set that was just logged — shown on the rest screen. */
  lastCompletedSet: LastCompletedSet | null;
  /** `rx` carries the engine's prescriptions for the day (V2 PHASE 7); without it the plan's own numbers are used. */
  startSession: (workout: WorkoutRow, dayIndex?: number, rx?: { sessionId: string; prescribed: PrescribedExercise[] }) => void;
  /** Today's prescription for an exercise, when the engine made one. */
  /**
   * Today's engine prescription for an exercise, or null for one the engine doesn't manage.
   * NG PHASE 3.1: also the weight step and rep range the player's steppers and rows use.
   */
  prescriptionFor: (exerciseName: string) => {
    reason: string;
    pill: string;
    incrementKg: number | null;
    repMin: number;
    repMax: number;
    /** The catalog role ('main' / 'accessory'): main lifts get warm-up sets (NG PHASE 3.3). */
    role: 'main' | 'accessory' | null;
    /** Weight the plan had for this exercise before today's recovery check, and today's prescription. Both null for bodyweight. */
    planWeightKg: number | null;
    todayWeightKg: number | null;
  } | null;
  /** Rest after a set of this exercise, in seconds (NG PHASE 3.2). */
  restSecondsForExercise: (exerciseName: string) => number;
  /**
   * NG PHASE 3.4: swap the exercise at `exIdx` for another from the catalog ("bench taken?"). The slot keeps its
   * sets and reps; the new exercise starts from its own last weight, or finds one if it is new. Only an exercise
   * with no set logged yet can be swapped. Resolves false when nothing changed.
   */
  swapExercise: (exIdx: number, entry: CatalogEntry) => Promise<boolean>;
  /** NG PHASE 3.6: catalog modality of an exercise (strength, cardio, mobility, yoga); null until loaded or unknown. */
  modalityFor: (exerciseName: string) => string | null;
  /**
   * NG PHASE 3.6: finishes a timed block (cardio, yoga, mobility) in one go: every set of the exercise is marked
   * done and ONE log row is written with the time (and distance when entered). No rest follows.
   */
  logTimedExercise: (exIdx: number, input: { minutes: number; distanceKm: number | null }) => void;
  togglePause: () => void;
  /** Starts the session clock again from now, while nothing is logged. The start intro calls it at Go, so the timer only runs once you are training. */
  restartClock: () => void;
  /** Edits a set row; a weight change carries forward to later unlogged sets. */
  /** `patch` may be a function of the row as it is now, so repeated steps (a held stepper) never read a stale value. */
  updateSetRow: (exIdx: number, setIdx: number, patch: Partial<Pick<SetRowState, 'reps' | 'weight'>> | ((row: SetRowState) => Partial<Pick<SetRowState, 'reps' | 'weight'>>)) => void;
  /** Logs a set with its row's numbers — the current one by default. Updates the UI at once; saving happens in the background. `rir` is the optional reps-left-in-the-tank chip (0-3, 3 = 3+). */
  logSet: (exIdx?: number, setIdx?: number, rir?: number | null) => void;
  /** Id shared by every set of this session (V2 PHASE 6.3), or null when idle. */
  sessionId: string | null;
  skipExercise: () => void;
  goToExercise: (exIdx: number) => void;
  previousExercise: () => void;
  skipRest: () => void;
  /** Adds or removes rest time, in seconds (e.g. ±15). */
  adjustRest: (deltaSeconds: number) => void;
  endSession: () => void;
  /** Premium B3: end now and keep what was logged (finishes like the last set when any set is done). */
  finishNow: () => void;
  /** Premium B3: close the session without finishing it. Returns a function that brings it back. */
  closeSession: () => () => void;
}

const WorkoutSessionContext = createContext<WorkoutSessionState | null>(null);

export function WorkoutSessionProvider({ children }: { children: React.ReactNode }) {
  const { userId, bumpXp, refreshStreak } = useAppState();
  useSetQueueFlusher(userId);
  const [status, setStatus] = useState<SessionStatus>('idle');
  const [workout, setWorkout] = useState<WorkoutRow | null>(null);
  const [dayIndex, setDayIndex] = useState(0);
  const [exerciseIndex, setExerciseIndex] = useState(0);
  const [plan, setPlanState] = useState<ExerciseState[]>([]);
  const [lastTime, setLastTime] = useState<LastTimeMap>({});
  const [forms, setForms] = useState<Record<string, ExerciseForm>>({});
  const [lastTimeLoaded, setLastTimeLoaded] = useState(false);
  const [modalities, setModalities] = useState<Record<string, string>>({});
  const [clock, setClock] = useState<ClockState | null>(null);
  const [lastSummary, setLastSummary] = useState<SessionSummary | null>(null);
  const [lastCompletedSet, setLastCompletedSet] = useState<LastCompletedSet | null>(null);

  // Mirrors of state that taps read synchronously, so two quick taps can't
  // both act on a stale copy.
  const planRef = useRef<ExerciseState[]>([]);
  const touched = useRef(new Set<string>());
  const sessionKey = useRef(0);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const lastRunRef = useRef<{ sessionId: string; prescribed: PrescribedExercise[]; rowsByName: Record<string, { reps: number; weight: number; done: boolean }[]>; date: string } | null>(null);
  const prescribedRef = useRef<PrescribedExercise[]>([]);
  const timedMinutesRef = useRef<Record<string, number>>({}); // logged minutes per timed exercise, for held poses
  const [prescribed, setPrescribed] = useState<PrescribedExercise[]>([]);

  const setPlan = useCallback((next: ExerciseState[]) => {
    planRef.current = next;
    setPlanState(next);
  }, []);

  const today = workout?.plan.days[dayIndex] ?? null;
  const exercises = useMemo(() => today?.exercises ?? [], [today]);
  const isPaused = clock?.pausedAt != null;
  const restEndsAt = clock?.restEndsAt ?? null;
  const setIndex = currentSetIndex(plan[exerciseIndex]);

  const finishRest = useCallback(() => {
    setClock((c) => (c ? endRest(c) : c));
    setStatus((s) => (s === 'resting' ? 'active' : s));
    // Premium F4: rest over is a double buzz you can feel with the phone in a pocket.
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, []);

  // One timeout to the rest's end time — not a per-second interval. Re-armed
  // whenever the end time changes (±15 s, pause/resume).
  useEffect(() => {
    if (status !== 'resting' || !clock || clock.restEndsAt === null || clock.pausedAt !== null) return;
    const ms = clock.restEndsAt - Date.now();
    if (ms <= 0) {
      finishRest();
      return;
    }
    const id = setTimeout(finishRest, ms);
    // Premium F4: a light warning tick 10 seconds before the rest ends.
    const warnId = ms > 10500 ? setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), ms - 10000) : null;
    return () => {
      clearTimeout(id);
      if (warnId) clearTimeout(warnId);
    };
  }, [status, clock, finishRest]);

  // JS timers are suspended in the background, so the timeout above can't
  // fire there. Coming back, end a rest whose time has already passed.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      setClock((c) => {
        if (c && restIsOver(c, Date.now())) {
          setStatus((s) => (s === 'resting' ? 'active' : s));
          return endRest(c);
        }
        return c;
      });
    });
    return () => sub.remove();
  }, []);

  const startSession = useCallback(
    (w: WorkoutRow, startDayIndex = 0, rx?: { sessionId: string; prescribed: PrescribedExercise[] }) => {
      const key = ++sessionKey.current;
      const dayExercises = w.plan.days[startDayIndex]?.exercises ?? [];
      touched.current = new Set();
      sessionIdRef.current = rx?.sessionId ?? newClientId();
      timedMinutesRef.current = {};
      setSessionId(sessionIdRef.current);
      prescribedRef.current = rx?.prescribed ?? [];
      setPrescribed(prescribedRef.current);
      setWorkout(w);
      setDayIndex(startDayIndex);
      setExerciseIndex(0);
      const initial = buildInitialState(dayExercises, {});
      // Rows start at the engine's weight where it set one, and the last-time prefill below leaves them alone.
      prescribedRef.current.forEach((p) => {
        const e = dayExercises.findIndex((x) => x.name === p.name);
        if (e === -1 || !p.managed || p.prescription.weightKg === null) return;
        initial[e] = { ...initial[e], rows: initial[e].rows.map((r, s) => { touched.current.add(`${e}:${s}`); return { ...r, weight: p.prescription.weightKg as number, prescribedWeight: p.prescription.weightKg as number }; }) };
      });
      // A barbell lift with no weight yet starts at the empty bar (20 kg), never at 0 kg: 0 can't be loaded and the
      // user had to tap + eight times to reach the bar. Last time's weight, if any, still replaces it once it loads.
      dayExercises.forEach((ex, e) => {
        if (!isBarbellLift(ex.name)) return;
        initial[e] = { ...initial[e], rows: initial[e].rows.map((r) => (r.weight > 0 ? r : { ...r, weight: 20, prescribedWeight: 20 })) };
      });
      setPlan(initial);
      setLastTime({});
      setLastTimeLoaded(false);
      setForms({});
      setClock(startClock(Date.now()));
      setLastSummary(null);
      setLastCompletedSet(null);
      setStatus('active');

      if (userId) {
        getLastTimeSets(userId, dayExercises.map((ex) => ex.name)).then((map) => {
          if (sessionKey.current !== key) return;
          setLastTime(map);
          setLastTimeLoaded(true);
          setPlan(applyLastTimeWeights(planRef.current, dayExercises, map, (e, s) => !touched.current.has(`${e}:${s}`)));
        });
      }
      getExerciseForms(dayExercises.map((ex) => ex.name)).then((f) => {
        if (sessionKey.current === key) setForms(f);
      });
      getModalities(dayExercises.map((ex) => ex.name)).then((m) => {
        if (sessionKey.current === key) setModalities(m);
      });
    },
    [userId, setPlan]
  );

  const restartClock = useCallback(() => {
    if (planRef.current.some((ex) => ex.rows.some((r) => r.done))) return;
    setClock((c) => (c ? startClock(Date.now()) : c));
  }, []);

  const togglePause = useCallback(() => {
    setClock((c) => {
      if (!c) return c;
      const now = Date.now();
      return c.pausedAt === null ? pause(c, now) : resume(c, now);
    });
  }, []);

  const updateSetRow = useCallback(
    (exIdx: number, setIdx: number, patchOrFn: Partial<Pick<SetRowState, 'reps' | 'weight'>> | ((row: SetRowState) => Partial<Pick<SetRowState, 'reps' | 'weight'>>)) => {
      const current = planRef.current[exIdx]?.rows[setIdx];
      if (typeof patchOrFn === 'function' && !current) return;
      const patch = typeof patchOrFn === 'function' ? patchOrFn(current!) : patchOrFn;
      touched.current.add(`${exIdx}:${setIdx}`);
      if (patch.weight !== undefined) {
        planRef.current[exIdx]?.rows.forEach((row, s) => {
          if (s > setIdx && !row.done) touched.current.add(`${exIdx}:${s}`);
        });
      }
      setPlan(updateRow(planRef.current, exIdx, setIdx, patch));
    },
    [setPlan]
  );

  const finish = useCallback(
    (finalPlan: ExerciseState[]) => {
      // The session belongs to the day it started: one finished after midnight must not mark that day missed.
      const startedAt = clock ? new Date(clock.startedAt) : new Date();
      if (userId && workout && today) {
        logWorkoutDayEvent(userId, workout.id, today.day, today.focus, 'completed', startedAt).then(() => {
          refreshReminders(userId).catch(() => {}); // drops today's workout reminder
          refreshStreak(); // a finished session moves the plan streak
          emitSessionSaved();
        });
      }
      const nextTargets: SessionSummary['nextTargets'] = {};
      let strengthOutcomes: ReturnType<typeof sessionOutcomes> = [];
      // V2 PHASE 7.3: the performance step for each exercise, saved as next session's starting point.
      if (userId && sessionIdRef.current && prescribedRef.current.length > 0) {
        const rowsByName: Record<string, { reps: number; weight: number; done: boolean }[]> = {};
        (workout?.plan.days[dayIndex]?.exercises ?? []).forEach((ex, i) => {
          rowsByName[ex.name] = finalPlan[i]?.rows ?? [];
        });
        const date = localDateKey(startedAt);
        const outcomes = sessionOutcomes(prescribedRef.current, rowsByName, date);
        saveSessionOutcomes(userId, sessionIdRef.current, outcomes).catch(() => {});
        strengthOutcomes = outcomes;
        lastRunRef.current = { sessionId: sessionIdRef.current, prescribed: prescribedRef.current, rowsByName, date };
        for (const o of outcomes) nextTargets[o.name] = { weightKg: o.evaluation.state.next.weightKg, reps: o.evaluation.state.next.repTarget, sets: o.evaluation.state.next.sets };
      }
      // Task 9: held poses grow, ladders climb or step down, once the session is over.
      if (userId && workout && sessionIdRef.current && (strengthOutcomes.length > 0 || Object.keys(timedMinutesRef.current).length > 0)) {
        saveModeOutcomes({ userId, sessionId: sessionIdRef.current, workoutId: workout.id, plan: workout.plan, dayIndex, outcomes: strengthOutcomes, minutes: timedMinutesRef.current, date: localDateKey(startedAt) }).catch(() => {});
      }
      const totals = sessionTotals(finalPlan);
      const exercises = workout?.plan.days[dayIndex]?.exercises ?? [];
      const doneSets: SessionSummary['doneSets'] = [];
      exercises.forEach((ex, i) => {
        for (const row of finalPlan[i]?.rows ?? []) if (row.done) doneSets.push({ name: ex.name, weightKg: row.weight, reps: row.reps });
      });
      setLastSummary({
        ...totals,
        elapsedSeconds: clock ? elapsedSeconds(clock, Date.now()) : 0,
        totalSetsPlanned: finalPlan.reduce((s, ex) => s + ex.rows.length, 0),
        totalExercises: finalPlan.length,
        xpEarned: totals.setsCompleted * 5,
        focus: today?.focus ?? '',
        doneSets,
        nextTargets,
        startedAtIso: new Date(Date.now() - (clock ? elapsedSeconds(clock, Date.now()) : 0) * 1000).toISOString(),
      });
      setClock((c) => (c ? endRest(c) : c));
      setStatus('completed');
    },
    [userId, workout, dayIndex, today, clock, refreshStreak]
  );

  const applyFeel = useCallback(
    async (feel: 'too_easy' | 'just_right' | 'too_hard'): Promise<SessionSummary['nextTargets'] | null> => {
      const run = lastRunRef.current;
      if (!userId || !run) return null;
      const outcomes = sessionOutcomes(run.prescribed, run.rowsByName, run.date, feel);
      await saveSessionOutcomes(userId, run.sessionId, outcomes).catch(() => {});
      const next: SessionSummary['nextTargets'] = {};
      for (const o of outcomes) next[o.name] = { weightKg: o.evaluation.state.next.weightKg, reps: o.evaluation.state.next.repTarget, sets: o.evaluation.state.next.sets };
      setLastSummary((prev) => (prev ? { ...prev, nextTargets: next } : prev));
      return next;
    },
    [userId]
  );

  const swapExercise = useCallback(
    async (exIdx: number, entry: CatalogEntry): Promise<boolean> => {
      if (!workout || !userId) return false;
      const day = workout.plan.days[dayIndex];
      const old = day?.exercises[exIdx];
      const state = planRef.current[exIdx];
      if (!day || !old || !state || state.rows.some((r) => r.done)) return false;
      const key = sessionKey.current;

      const lastWeights = await getLastWeights(userId, [entry.name]);
      if (sessionKey.current !== key) return false;
      const oldP = prescribedRef.current.find((p) => p.name === old.name);
      // The slot keeps its sets and reps: the range collapses to the slot's own numbers.
      const range = oldP?.managed
        ? { minReps: oldP.state.repMin, maxReps: oldP.state.repMax, minSets: old.sets, maxSets: old.sets }
        : { minReps: old.reps, maxReps: old.reps, minSets: old.sets, maxSets: old.sets };
      const [fresh] = prescribeDay({
        exercises: [{ name: entry.name, exerciseId: entry.id, sets: old.sets, reps: old.reps }],
        catalog: { [catalogKey(entry.name)]: entry },
        progress: {},
        range,
        muscleScores: {},
        sleepHours: null,
        proteinPct: null,
        lastWeights,
      });

      const swapped = { ...old, name: entry.name, exerciseId: entry.id };
      setWorkout({
        ...workout,
        plan: { ...workout.plan, days: workout.plan.days.map((d, i) => (i === dayIndex ? { ...d, exercises: d.exercises.map((x, k) => (k === exIdx ? swapped : x)) } : d)) },
      });

      prescribedRef.current = [...prescribedRef.current.filter((p) => p.name !== old.name), fresh];
      setPrescribed(prescribedRef.current);

      const weight = fresh.prescription.weightKg ?? lastWeights[entry.name] ?? 0;
      state.rows.forEach((_, s) => touched.current.add(`${exIdx}:${s}`));
      setPlan(planRef.current.map((st, i) => (i === exIdx ? { skipped: false, rows: st.rows.map((r) => ({ ...r, reps: old.reps, weight, prescribedWeight: weight })) } : st)));

      getLastTimeSets(userId, [entry.name]).then((map) => {
        if (sessionKey.current === key) setLastTime((prev) => ({ ...prev, ...map }));
      });
      getExerciseForms([entry.name]).then((f) => {
        if (sessionKey.current === key) setForms((prev) => ({ ...prev, ...f }));
      });
      setModalities((prev) => ({ ...prev, [entry.name]: entry.modality }));
      if (sessionIdRef.current) saveSwap(userId, sessionIdRef.current, old.name, fresh).catch(() => {});
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      return true;
    },
    [workout, userId, dayIndex, setPlan]
  );

  const modalityFor = useCallback((exerciseName: string) => modalities[exerciseName] ?? null, [modalities]);

  const logTimedExercise = useCallback(
    (exIdx: number, input: { minutes: number; distanceKm: number | null }) => {
      if (!userId || !workout || !today) return;
      const exercise = exercises[exIdx];
      const state = planRef.current[exIdx];
      if (!exercise || !state || state.rows.every((r) => r.done)) return;
      let next = planRef.current;
      state.rows.forEach((r, s) => {
        if (!r.done) next = markDone(next, exIdx, s);
      });
      setPlan(next);
      timedMinutesRef.current[exercise.name] = input.minutes;
      bumpXp(5); // one block earns what one set does (see logWorkoutSet)
      logWorkoutSet(userId, {
        exerciseName: exercise.name,
        exerciseId: exercise.exerciseId,
        setNumber: 1,
        repsPrescribed: 0,
        repsAchieved: 0,
        weightPrescribed: 0,
        weightAchieved: 0,
        sessionId: sessionIdRef.current,
        durationMinutes: input.minutes,
        distanceKm: input.distanceKm,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (isSessionComplete(next)) {
        finish(next);
        return;
      }
      const nextIdx = nextExerciseWithWork(next, exIdx);
      if (nextIdx !== -1) setExerciseIndex(nextIdx);
    },
    [userId, workout, today, exercises, bumpXp, finish, setPlan]
  );

  /** Rest after a set of this exercise, by its catalog role (NG PHASE 3.2). */
  const restSecondsForExercise = useCallback(
    (exerciseName: string) => {
      const entry = prescribed.find((x) => x.name === exerciseName)?.entry;
      return entry ? restSecondsFor(entry.role, entry.stimulusType) : REST_SECONDS;
    },
    [prescribed]
  );

  const logSet = useCallback(
    (exIdxArg?: number, setIdxArg?: number, rir?: number | null) => {
      if (!userId || !workout || !today) return;
      const current = planRef.current;
      const exIdx = exIdxArg ?? exerciseIndex;
      const setIdx = setIdxArg ?? currentSetIndex(current[exIdx]);
      const exercise = exercises[exIdx];
      const row = current[exIdx]?.rows[setIdx];
      if (!exercise || !row || row.done) return;

      const next = markDone(current, exIdx, setIdx);
      setPlan(next);
      setLastCompletedSet({
        exerciseName: exercise.name,
        setNumber: setIdx + 1,
        totalSets: row ? current[exIdx].rows.length : exercise.sets,
        reps: row.reps,
        weight: row.weight,
      });
      bumpXp(5); // matches awardXp(userId, 5, 'set_completed') in logWorkoutSet

      // Fire-and-forget: the UI above has already moved on.
      logWorkoutSet(userId, {
        exerciseName: exercise.name,
        exerciseId: exercise.exerciseId,
        setNumber: setIdx + 1,
        repsPrescribed: exercise.reps,
        repsAchieved: row.reps,
        weightPrescribed: row.prescribedWeight,
        weightAchieved: row.weight,
        rir: rir ?? null,
        sessionId: sessionIdRef.current,
      });

      if (isSessionComplete(next)) {
        finish(next);
        return;
      }
      if (isExerciseComplete(next[exIdx])) {
        const nextIdx = nextExerciseWithWork(next, exIdx);
        if (nextIdx !== -1) setExerciseIndex(nextIdx);
      } else if (exIdx !== exerciseIndex) {
        setExerciseIndex(exIdx);
      }
      // NG PHASE 3.2: rest by the exercise's role: main 150 s, accessory 90 s, isolation 60 s.
      const seconds = restSecondsForExercise(exercise.name);
      setClock((c) => (c ? startRest(c, Date.now(), seconds) : c));
      setStatus('resting');
    },
    [userId, workout, today, exercises, exerciseIndex, bumpXp, finish, setPlan, restSecondsForExercise]
  );

  const skipExercise = useCallback(() => {
    const next = markSkipped(planRef.current, exerciseIndex);
    setPlan(next);
    if (isSessionComplete(next)) {
      finish(next);
      return;
    }
    const nextIdx = nextExerciseWithWork(next, exerciseIndex);
    if (nextIdx !== -1) setExerciseIndex(nextIdx);
  }, [exerciseIndex, finish, setPlan]);

  const goToExercise = useCallback(
    (exIdx: number) => {
      if (exIdx >= 0 && exIdx < planRef.current.length) {
        // Coming back to a skipped exercise un-skips it, so its sets can be logged.
        if (planRef.current[exIdx].skipped) {
          setPlan(planRef.current.map((ex, i) => (i === exIdx ? { ...ex, skipped: false } : ex)));
        }
        setExerciseIndex(exIdx);
      }
    },
    [setPlan]
  );

  const previousExercise = useCallback(() => {
    if (exerciseIndex > 0) goToExercise(exerciseIndex - 1);
  }, [exerciseIndex, goToExercise]);

  const skipRest = useCallback(() => {
    setClock((c) => (c ? endRest(c) : c));
    setStatus((s) => (s === 'resting' ? 'active' : s));
  }, []);

  const adjustRest = useCallback((deltaSeconds: number) => {
    setClock((c) => (c ? adjustRestClock(c, Date.now(), deltaSeconds) : c));
  }, []);

  const endSession = useCallback(() => {
    sessionKey.current += 1;
    setStatus('idle');
    setWorkout(null);
    setDayIndex(0);
    setPlan([]);
    setClock(null);
  }, [setPlan]);

  // v2 plan 1 (R71): a session started by one account never survives into the next account on this phone.
  const prevUserId = useRef<string | null>(userId ?? null);
  useEffect(() => {
    const next = userId ?? null;
    if (shouldResetSession(prevUserId.current, next)) {
      endSession();
      setExerciseIndex(0);
      setLastSummary(null);
      setLastCompletedSet(null);
      setSessionId(null);
      sessionIdRef.current = null;
      lastRunRef.current = null;
      prescribedRef.current = [];
      setPrescribed([]);
      hideSessionNotification();
    }
    prevUserId.current = next;
  }, [userId, endSession]);

  const closeSession = useCallback(() => {
    const snap = { status, workout, dayIndex, exerciseIndex, plan: planRef.current, clock, prescribed: prescribedRef.current };
    endSession();
    return () => {
      sessionKey.current += 1;
      setWorkout(snap.workout);
      setDayIndex(snap.dayIndex);
      setExerciseIndex(snap.exerciseIndex);
      setPlan(snap.plan);
      setClock(snap.clock);
      setPrescribed(snap.prescribed);
      setStatus(snap.status);
    };
  }, [status, workout, dayIndex, exerciseIndex, clock, endSession, setPlan]);

  const finishNow = useCallback(() => {
    const current = planRef.current;
    if (current.some((ex) => ex.rows.some((r) => r.done))) finish(current);
    else endSession();
  }, [finish, endSession]);

  const prescriptionFor = useCallback(
    (exerciseName: string) => {
      const p = prescribed.find((x) => x.name === exerciseName);
      if (!p || !p.managed) return null;
      return {
        reason: reasonLine(p),
        pill: commandPill(p.prescription.commands).label,
        incrementKg: p.entry?.loadIncrementKg ?? null,
        repMin: p.state.repMin,
        repMax: p.state.repMax,
        role: p.entry?.role ?? null,
        planWeightKg: p.state.next.weightKg,
        todayWeightKg: p.prescription.weightKg,
      };
    },
    [prescribed]
  );

  // ── NG PHASE 3.5: the lock-screen notification (Android) ───────────────────────────────────────────
  // One ongoing notification while a session runs: the current set, or the rest with a countdown the
  // system draws itself, so it keeps counting with the phone locked. Its Done / Skip buttons run the
  // same functions as the on-screen buttons.
  const sessionLabel = sessionName(today?.focus) || today?.day || 'Workout';
  // The current exercise's target minutes when it is a timed block (cardio, yoga, mobility), else null.
  const currentExercise = exercises[exerciseIndex];
  const currentModality = currentExercise ? modalities[currentExercise.name] ?? null : null;
  const timedMinutesNow = currentExercise && isTimedModality(currentModality) ? (currentExercise.doseType === 'seconds' ? holdMinutes(currentExercise.sets, currentExercise.seconds ?? currentExercise.reps) : targetMinutes(currentModality, currentExercise.sets, currentExercise.reps)) : null;
  useEffect(() => {
    const ex = exercises[exerciseIndex];
    const st = plan[exerciseIndex];
    if (status === 'idle' || !ex || !st) {
      hideSessionNotification();
      endLiveActivity();
      return;
    }
    const row = st.rows[setIndex] ?? st.rows[st.rows.length - 1];
    const c = lockScreenContent({
      sessionName: sessionLabel,
      exerciseName: ex.name,
      setNumber: Math.max(1, (setIndex >= 0 ? setIndex : st.rows.length - 1) + 1),
      totalSets: st.rows.length,
      weightKg: row?.weight ?? 0,
      reps: row?.reps ?? ex.reps,
      resting: status === 'resting',
      restEndsAtMs: restEndsAt,
      paused: isPaused,
      timedMinutes: timedMinutesNow,
    });
    showSessionNotification(c.title, c.text, c.chronometerAtMs, c.countDown, c.actions);
    syncLiveActivity(c); // iOS, behind LIVE_ACTIVITY_ENABLED
  }, [status, exercises, exerciseIndex, setIndex, plan, restEndsAt, isPaused, sessionLabel, timedMinutesNow]);

  useEffect(
    () => () => {
      hideSessionNotification();
      endLiveActivity();
    },
    []
  );

  const lockRef = useRef({ status, logSet, skipRest, adjustRest, logTimedExercise, exerciseIndex, timedMinutesNow });
  lockRef.current = { status, logSet, skipRest, adjustRest, logTimedExercise, exerciseIndex, timedMinutesNow };
  useEffect(() => {
    const lastTapAt: Record<string, number> = {};
    const sub = onSessionNotificationAction((action) => {
      const { status: st, logSet: logStrength, skipRest: skip, adjustRest: adjust, logTimedExercise: logTimed, exerciseIndex: exI, timedMinutesNow: timedNow } = lockRef.current;
      // A timed block's Done logs the block as planned, never a strength set.
      const log = timedNow ? () => logTimed(exI, { minutes: timedNow, distanceKm: null }) : logStrength;
      const now = Date.now();
      const step = lockActionStep(action, st === 'resting', lastTapAt, now);
      if (step === 'ignore') return;
      lastTapAt[action] = now;
      if (step === 'skipRest' || step === 'skipRestThenLog') skip();
      if (step === 'log' || step === 'skipRestThenLog') log();
      if (step === 'adjustRest') adjust(-15);
    });
    return () => sub.remove();
  }, []);

  // A workout in progress survives the app being closed or killed (lib/liveSessionStore.ts). Written as the session
  // changes, read back once at launch, and cleared when the session ends or finishes.
  const hydrated = useRef(false);
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    loadLiveSession(userId).then((snap) => {
      hydrated.current = true;
      if (cancelled || !snap || sessionIdRef.current) return;
      const key = ++sessionKey.current;
      const w = snap.workout as WorkoutRow;
      const dayExercises = w.plan.days[snap.dayIndex]?.exercises ?? [];
      touched.current = new Set();
      sessionIdRef.current = snap.sessionId;
      setSessionId(snap.sessionId);
      prescribedRef.current = snap.prescribed as PrescribedExercise[];
      setPrescribed(prescribedRef.current);
      setWorkout(w);
      setDayIndex(snap.dayIndex);
      setExerciseIndex(snap.exerciseIndex);
      setPlan(snap.plan as ExerciseState[]);
      setModalities(snap.modalities);
      // A rest that ran out while the app was closed is over.
      const c = snap.clock as unknown as ClockState;
      const over = restIsOver(c, Date.now());
      setClock(over ? endRest(c) : c);
      setStatus(c.restEndsAt !== null && !over ? 'resting' : 'active');
      markResumed();
      getLastTimeSets(userId, dayExercises.map((ex) => ex.name)).then((map) => {
        if (sessionKey.current !== key) return;
        setLastTime(map);
        setLastTimeLoaded(true);
      });
      getExerciseForms(dayExercises.map((ex) => ex.name)).then((f) => {
        if (sessionKey.current === key) setForms(f);
      });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    if (!hydrated.current) return;
    if ((status !== 'active' && status !== 'resting') || !workout || !clock || !userId) {
      if (status === 'idle' || status === 'completed') clearLiveSession();
      return;
    }
    const id = setTimeout(() => {
      saveLiveSession({
        v: 1,
        userId,
        savedAt: Date.now(),
        sessionId: sessionIdRef.current,
        workout,
        dayIndex,
        exerciseIndex,
        plan: planRef.current,
        clock: clock as unknown as { startedAt: number },
        prescribed: prescribedRef.current,
        modalities,
      });
    }, 300);
    return () => clearTimeout(id);
  }, [status, workout, dayIndex, exerciseIndex, plan, clock, modalities, userId]);

  const value = useMemo<WorkoutSessionState>(
    () => ({
      status,
      workout,
      dayIndex,
      exerciseIndex,
      setIndex,
      plan,
      lastTime,
      forms,
      lastTimeLoaded,
      clock,
      restEndsAt,
      isPaused,
      lastSummary,
      applyFeel,
      lastCompletedSet,
      sessionId,
      startSession,
      prescriptionFor,
      restSecondsForExercise,
      swapExercise,
      modalityFor,
      logTimedExercise,
      togglePause,
      restartClock,
      updateSetRow,
      logSet,
      skipExercise,
      goToExercise,
      previousExercise,
      skipRest,
      adjustRest,
      endSession,
      finishNow,
      closeSession,
    }),
    [
      status,
      workout,
      dayIndex,
      exerciseIndex,
      setIndex,
      plan,
      lastTime,
      forms,
      lastTimeLoaded,
      clock,
      restEndsAt,
      isPaused,
      lastSummary,
      applyFeel,
      lastCompletedSet,
      sessionId,
      startSession,
      prescriptionFor,
      restSecondsForExercise,
      swapExercise,
      modalityFor,
      logTimedExercise,
      togglePause,
      restartClock,
      updateSetRow,
      logSet,
      skipExercise,
      goToExercise,
      previousExercise,
      skipRest,
      adjustRest,
      endSession,
      finishNow,
      closeSession,
    ]
  );

  return <WorkoutSessionContext.Provider value={value}>{children}</WorkoutSessionContext.Provider>;
}

export function useWorkoutSession(): WorkoutSessionState {
  const ctx = useContext(WorkoutSessionContext);
  if (!ctx) throw new Error('useWorkoutSession must be used within WorkoutSessionProvider');
  return ctx;
}

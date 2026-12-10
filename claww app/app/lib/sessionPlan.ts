// Pure state for the set-row workout player (V2 PHASE 2.3). Every set of
// every exercise is a row the user can edit before logging; the provider
// (workoutSession.tsx) holds an ExerciseState[] and calls these helpers.
// Dependency-free so Vitest can test it.

export interface PlannedExercise {
  name: string;
  sets: number;
  reps: number;
  /** Plan 5 (R3): a hold is done in seconds; its `reps` then holds the seconds. */
  doseType?: 'reps' | 'seconds' | 'distance';
}

export interface SetRowState {
  reps: number;
  weight: number;
  /** What the row was prefilled with — logged as weight_prescribed. */
  prescribedWeight: number;
  done: boolean;
}

export interface ExerciseState {
  rows: SetRowState[];
  skipped: boolean;
}

export interface LastSet {
  reps: number;
  weight: number;
}

/** Last session's sets per exercise name, in set order. */
export type LastTimeMap = Record<string, LastSet[]>;

export interface LastTimeRow {
  exercise_name: string;
  sets: number | null; // set NUMBER within the exercise
  reps_achieved: number | null;
  reps_prescribed: number | null;
  weight_achieved: number | null;
  weight_prescribed: number | null;
  completed_at: string;
}

function localDayKey(iso: string): string {
  return new Date(iso).toDateString();
}

/**
 * For each exercise, the sets from its most recent calendar day of logs,
 * ordered by set number. `rows` may be in any order.
 */
export function lastSessionSets(rows: LastTimeRow[]): LastTimeMap {
  const latestDay = new Map<string, string>();
  const latestTime = new Map<string, number>();
  for (const r of rows) {
    const t = new Date(r.completed_at).getTime();
    if (!latestTime.has(r.exercise_name) || t > (latestTime.get(r.exercise_name) as number)) {
      latestTime.set(r.exercise_name, t);
      latestDay.set(r.exercise_name, localDayKey(r.completed_at));
    }
  }
  const out: LastTimeMap = {};
  const grouped = new Map<string, LastTimeRow[]>();
  for (const r of rows) {
    if (localDayKey(r.completed_at) !== latestDay.get(r.exercise_name)) continue;
    const list = grouped.get(r.exercise_name) ?? [];
    list.push(r);
    grouped.set(r.exercise_name, list);
  }
  for (const [name, list] of grouped) {
    list.sort((a, b) => (a.sets ?? 0) - (b.sets ?? 0) || new Date(a.completed_at).getTime() - new Date(b.completed_at).getTime());
    out[name] = list.map((r) => ({
      reps: r.reps_achieved ?? r.reps_prescribed ?? 0,
      weight: r.weight_achieved ?? r.weight_prescribed ?? 0,
    }));
  }
  return out;
}

/** Last time's numbers for one set, falling back to that session's final set when it had fewer sets. */
export function lastFor(lastTime: LastTimeMap, name: string, setIndex: number): LastSet | null {
  const sets = lastTime[name];
  if (!sets || sets.length === 0) return null;
  return sets[setIndex] ?? sets[sets.length - 1];
}

/** Rows prefilled with today's prescription: plan reps, and last time's weight for that set (0 if never done). */
export function buildInitialState(exercises: PlannedExercise[], lastTime: LastTimeMap): ExerciseState[] {
  return exercises.map((ex) => ({
    skipped: false,
    rows: Array.from({ length: Math.max(1, ex.sets) }, (_, i) => {
      const weight = lastFor(lastTime, ex.name, i)?.weight ?? 0;
      return { reps: ex.reps, weight, prescribedWeight: weight, done: false };
    }),
  }));
}

/** Fills in weights once last-time data arrives, without touching anything the user already edited or logged. */
export function applyLastTimeWeights(
  state: ExerciseState[],
  exercises: PlannedExercise[],
  lastTime: LastTimeMap,
  untouched: (exIdx: number, setIdx: number) => boolean
): ExerciseState[] {
  return state.map((ex, e) => ({
    ...ex,
    rows: ex.rows.map((row, s) => {
      if (row.done || !untouched(e, s)) return row;
      const weight = lastFor(lastTime, exercises[e]?.name ?? '', s)?.weight;
      return weight === undefined ? row : { ...row, weight, prescribedWeight: weight };
    }),
  }));
}

/** Index of the first set not yet logged, or -1 when the exercise is complete. */
export function currentSetIndex(ex: ExerciseState | undefined): number {
  if (!ex) return -1;
  return ex.rows.findIndex((r) => !r.done);
}

export function isExerciseComplete(ex: ExerciseState): boolean {
  return ex.rows.every((r) => r.done);
}

/** Edits a row. A weight change carries forward to every later set of the same exercise that hasn't been logged yet. */
export function updateRow(
  state: ExerciseState[],
  exIdx: number,
  setIdx: number,
  patch: Partial<Pick<SetRowState, 'reps' | 'weight'>>
): ExerciseState[] {
  return state.map((ex, e) => {
    if (e !== exIdx) return ex;
    return {
      ...ex,
      rows: ex.rows.map((row, s) => {
        if (s === setIdx) return { ...row, ...patch };
        if (patch.weight !== undefined && s > setIdx && !row.done) return { ...row, weight: patch.weight };
        return row;
      }),
    };
  });
}

export function markDone(state: ExerciseState[], exIdx: number, setIdx: number): ExerciseState[] {
  return state.map((ex, e) =>
    e !== exIdx ? ex : { ...ex, rows: ex.rows.map((row, s) => (s === setIdx ? { ...row, done: true } : row)) }
  );
}

export function markSkipped(state: ExerciseState[], exIdx: number): ExerciseState[] {
  return state.map((ex, e) => (e === exIdx ? { ...ex, skipped: true } : ex));
}

function hasWorkLeft(ex: ExerciseState): boolean {
  return !ex.skipped && !isExerciseComplete(ex);
}

/** Next exercise with work left, looking forward from `from` and then wrapping to the start. -1 when nothing is left. */
export function nextExerciseWithWork(state: ExerciseState[], from: number): number {
  for (let i = from + 1; i < state.length; i++) if (hasWorkLeft(state[i])) return i;
  for (let i = 0; i <= from && i < state.length; i++) if (hasWorkLeft(state[i])) return i;
  return -1;
}

export function isSessionComplete(state: ExerciseState[]): boolean {
  return state.every((ex) => !hasWorkLeft(ex));
}

export interface SessionTotals {
  setsCompleted: number;
  repsCompleted: number;
  exercisesCompleted: number;
}

export function sessionTotals(state: ExerciseState[]): SessionTotals {
  let setsCompleted = 0;
  let repsCompleted = 0;
  let exercisesCompleted = 0;
  for (const ex of state) {
    for (const r of ex.rows) {
      if (r.done) {
        setsCompleted += 1;
        repsCompleted += r.reps;
      }
    }
    if (isExerciseComplete(ex)) exercisesCompleted += 1;
  }
  return { setsCompleted, repsCompleted, exercisesCompleted };
}

/**
 * The quick-pick chips for a value: the prescription, one step either side,
 * and last time's — de-duplicated, never negative, at most 4, in that order.
 */
export function quickValues(prescribed: number, step: number, last: number | null): number[] {
  const candidates = [prescribed, prescribed - step, prescribed + step, last];
  const out: number[] = [];
  for (const v of candidates) {
    if (v === null || !Number.isFinite(v) || v < 0) continue;
    const rounded = Math.round(v * 100) / 100;
    if (!out.includes(rounded)) out.push(rounded);
  }
  return out.slice(0, 4);
}

/** Values for the picker wheel: 0..max in `step` increments. */
export function wheelValues(step: number, max: number): number[] {
  const count = Math.floor(max / step) + 1;
  return Array.from({ length: count }, (_, i) => Math.round(i * step * 100) / 100);
}

// ─── NG PHASE 3.1: the v3 player (screen 07) ─────────────────────────────────

/**
 * What a tap on a set row's tick does. Only the current set (the first one not yet logged)
 * logs, exactly as planned; logged rows and later rows ignore the tap, so a stray tap can't
 * log sets out of order or twice.
 */
/** v2 plan 4: the one-tap effort answer, stored as the set's existing reps-in-reserve (easy 3, good 2, hard 0). */
export type Effort = 'easy' | 'good' | 'hard';
export function effortToRir(e: Effort): 0 | 2 | 3 {
  return e === 'easy' ? 3 : e === 'good' ? 2 : 0;
}

export function tickTap(state: ExerciseState[], exIdx: number, setIdx: number): 'log' | 'ignore' {
  const ex = state[exIdx];
  if (!ex || ex.skipped) return 'ignore';
  const row = ex.rows[setIdx];
  if (!row || row.done) return 'ignore';
  return setIdx === currentSetIndex(ex) ? 'log' : 'ignore';
}

/** The short hint at the right of a set row: "now" on the current set, "top of range" on a logged set that reached the top. */
export function rowHint(row: SetRowState, isCurrent: boolean, repMax: number | null): string {
  if (isCurrent && !row.done) return 'now';
  if (row.done && repMax !== null && row.reps >= repMax) return 'top of range';
  return '';
}

/** "6–8" when the exercise has a rep range, else the planned reps. */
export function repsText(reps: number, repMin: number | null, repMax: number | null): string {
  if (repMin !== null && repMax !== null && repMin < repMax) return `${repMin}–${repMax}`;
  return `${reps}`;
}

/** Weight × reps of the logged sets. Bodyweight sets (weight 0) add nothing. */
export function exerciseVolume(ex: ExerciseState): number {
  return ex.rows.reduce((v, r) => (r.done ? v + r.weight * r.reps : v), 0);
}

/** Share of an exercise that's finished (0..1) for the segmented progress bar; skipped counts as finished. */
export function exerciseProgress(ex: ExerciseState | undefined): number {
  if (!ex || ex.rows.length === 0) return 0;
  if (ex.skipped) return 1;
  return ex.rows.filter((r) => r.done).length / ex.rows.length;
}

/** A stepper move: value + delta × step, never below `min`, rounded to 0.01 so 62.5 never becomes 62.499999. */
export function stepValue(value: number, delta: number, step: number, min = 0): number {
  const s = step > 0 ? step : 1;
  return Math.max(min, Math.round((value + delta * s) * 100) / 100);
}

/**
 * Rough calories for the session so far: resistance training at about 5 METs
 * (kcal = MET × body kg × hours). Body weight falls back to 70 kg. An estimate for the pill,
 * not a measurement.
 */
export function sessionKcal(elapsedMs: number, weightKg: number | null): number {
  const kg = weightKg && weightKg > 0 ? weightKg : 70;
  const hours = Math.max(0, elapsedMs) / 3_600_000;
  return Math.round(5 * kg * hours);
}

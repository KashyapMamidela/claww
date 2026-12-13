// NG PHASE 5.2 and 5.3: the plan tree. Picks a reviewed blueprint by rules, fills each slot from the exercise
// catalog, checks the result, and fits it to the session length. No model is involved; the same user and the
// same inputs always give the same plan. Dependency-free (type imports only) so Vitest, the Edge Function and
// the app's setup screen run this one file.

import type { Blueprint, BlueprintGoal, BlueprintPlace, BlueprintSlot } from './blueprints/schema.ts';
import { SPLIT_LABELS, trainsOnceAWeek, type Split } from './blueprints/splits.ts';
import { avoidsImpact, contraindicatedPatterns, isExerciseAllowed, type Injury } from './injuryRules.ts';
import { eligible, levelForMonths, userEquipmentFor, type EligibilityUser, type TrainMode } from './eligibility.ts';

// ─── Picking ──────────────────────────────────────────────────────────────

export interface PlanProfile {
  /** profiles.goal (muscle_gain, fat_loss, strength, maintenance, endurance, flexibility). */
  goal: string | null;
  /** profiles.equipment (none, home, gym). */
  equipment: string | null;
  daysPerWeek: number;
  trainingMonths: number | null;
  sessionMinutes: number | null;
  injuries: Injury[];
  /** How the week is cut up (full body, upper / lower, push / pull / legs, body part); null lets the days decide. */
  split?: Split | null;
  /** How hard the sessions are: easy has fewer sets and a bigger reserve, hard has one more set on the main lifts. */
  intensity?: Intensity | null;
}

export type Intensity = 'easy' | 'standard' | 'hard';
export const INTENSITIES: Intensity[] = ['easy', 'standard', 'hard'];

/** profiles' stored style choice -> a split. 'auto' and anything unknown mean "let the days decide". */
export function splitFromPreference(pref: unknown): Split | null {
  switch (pref) {
    case 'full_body': case 'FB': return 'FB';
    case 'upper_lower': case 'UL': return 'UL';
    case 'push_pull_legs': case 'PPL': return 'PPL';
    case 'body_part': case 'BRO': return 'BRO';
    default: return null;
  }
}

/** The style a person gets when they have not picked one: the gentlest sensible week for their days. */
export function defaultSplitFor(daysPerWeek: number): Split {
  if (daysPerWeek <= 3) return 'FB';
  if (daysPerWeek === 4) return 'UL';
  if (daysPerWeek === 5) return 'BRO';
  return 'UL';
}

export function goalToBlueprintGoal(goal: string | null | undefined): BlueprintGoal {
  switch (goal) {
    case 'muscle_gain': case 'muscle': return 'muscle';
    case 'fat_loss': return 'fat_loss';
    case 'strength': return 'strength';
    default: return 'general';
  }
}

export function equipmentToPlace(equipment: string | null | undefined): BlueprintPlace {
  return equipment === 'none' ? 'none' : equipment === 'home' ? 'home' : 'gym';
}

const PLACE_CHAIN: Record<BlueprintPlace, BlueprintPlace[]> = { gym: ['gym', 'home', 'none'], home: ['home', 'none'], none: ['none'] };

export interface PickResult {
  blueprint: Blueprint;
  /** true when goal, place and days all match exactly. */
  exact: boolean;
  /** Plain words for the setup card: what was matched and what was nearest. */
  note: string;
}

/**
 * Goal first, then where the user trains, then the number of days, then experience (minMonths).
 * Always returns one blueprint: with nothing close it falls back to the nearest general plan for the place.
 */
export function pickBlueprint(profile: PlanProfile, blueprints: Blueprint[]): PickResult {
  if (blueprints.length === 0) throw new Error('No blueprints available');
  const goal = goalToBlueprintGoal(profile.goal);
  const place = equipmentToPlace(profile.equipment);
  const chain = PLACE_CHAIN[place];
  const months = profile.trainingMonths ?? 0;
  const preferredSplit = profile.split ?? defaultSplitFor(profile.daysPerWeek);

  const score = (b: Blueprint): number => {
    const placeRank = chain.indexOf(b.place);
    if (placeRank < 0) return Number.POSITIVE_INFINITY;
    const goalCost = b.goal === goal ? 0 : b.goal === 'general' ? 100 : 200;
    // v2 plan 4 (R46): someone with a year of lifting who asks for 5 days gets 4 or 5, not 3. Days outweigh a nearby goal for them.
    const dayWeight = months >= 12 ? 150 : 10;
    const dayDiff = Math.abs(b.daysPerWeek - profile.daysPerWeek);
    const tooMany = b.daysPerWeek > profile.daysPerWeek ? 1 : 0; // on a tie, fewer days than asked beats more
    // A style the person picked themselves is honoured at any experience; the hand-written 5 and 6 day plans keep
    // their gate when nobody asked for them.
    const experiencePenalty = b.minMonths > months && !(profile.split && b.split === profile.split) ? 1000 : 0;
    const splitCost = b.split === preferredSplit ? 0 : 60;
    return experiencePenalty + goalCost + placeRank * 400 + splitCost + dayDiff * dayWeight + tooMany;
  };

  const ranked = [...blueprints].map((b) => ({ b, s: score(b) })).filter((x) => Number.isFinite(x.s)).sort((a, b) => a.s - b.s || a.b.id.localeCompare(b.b.id));
  const best = (ranked[0] ?? { b: blueprints[0] }).b;
  const exact = best.goal === goal && best.place === place && best.daysPerWeek === profile.daysPerWeek && best.minMonths <= months && (!profile.split || best.split === profile.split);
  let note = 'Matches your goal, place and days.';
  if (!exact) {
    const parts: string[] = [];
    if (best.daysPerWeek !== profile.daysPerWeek) parts.push(`${best.daysPerWeek} days (nearest to ${profile.daysPerWeek})`);
    if (best.place !== place) parts.push(`a ${best.place === 'none' ? 'no-equipment' : best.place} version`);
    if (best.goal !== goal) parts.push(`a ${best.goal.replace('_', ' ')} plan`);
    if (profile.split && best.split !== profile.split) parts.push(`${SPLIT_LABELS[best.split as Split] ?? best.split} (no ${SPLIT_LABELS[profile.split]} week for these days)`);
    note = parts.length > 0 ? `Nearest reviewed plan: ${parts.join(', ')}.` : 'Nearest reviewed plan for your experience.';
  }
  // v2 plan 4 (R46): say why the days differ, in the person's words.
  if (best.daysPerWeek !== profile.daysPerWeek) {
    const asked = profile.daysPerWeek;
    const gated = blueprints.find((b) => b.daysPerWeek === asked && b.goal === goal && chain.includes(b.place) && b.minMonths > months);
    const need = gated ? (gated.minMonths >= 24 ? `${Math.round(gated.minMonths / 12)}+ years` : `${gated.minMonths}+ months`) : '';
    const have = months >= 12 ? `${Math.round(months / 12)} ${Math.round(months / 12) === 1 ? 'year' : 'years'}` : `${months} ${months === 1 ? 'month' : 'months'}`;
    const why = gated ? `${asked} days needs ${need} of training; you have ${have}, so ${best.daysPerWeek} days.` : `${asked} days has no reviewed plan for this goal and place yet, so ${best.daysPerWeek} days.`;
    note = `Nearest reviewed plan: ${why}${best.place !== place ? ` It is a ${best.place === 'none' ? 'no-equipment' : best.place} version.` : ''}${best.goal !== goal ? ` It is a ${best.goal.replace('_', ' ')} plan.` : ''}`;
  }
  return { blueprint: best, exact, note };
}

// ─── Filling ──────────────────────────────────────────────────────────────

export interface CatalogRow {
  id?: string;
  name: string;
  modality: string;
  /** Retired rows (plan 5b) never fill a slot. */
  retired?: boolean | null;
  equipment: string;
  primary_muscle?: string | null;
  movement_pattern?: string | null;
  role?: string | null;
  stimulus_type?: string | null;
  /** True when the exercise takes added weight (a barbell, dumbbell or machine lift), false for bodyweight. */
  loadable?: boolean | null;
  /** Library v2 (plan 5). Absent on an older catalog, which then passes the eligibility check unchanged. */
  modes?: string[];
  level?: 'beginner' | 'intermediate' | 'advanced';
  equipment_list?: string[];
  dose_type?: 'reps' | 'seconds' | 'distance';
  default_dose?: { sets: number; reps?: string; seconds?: number; distance_m?: number } | null;
  joint_load?: Record<string, string>;
  inversion?: boolean;
  min_age_ok?: number | null;
}

export interface FilledSlot extends BlueprintSlot {
  exercise: CatalogRow;
}

export interface FilledDay {
  name: string;
  slots: FilledSlot[];
}

export interface DroppedSlot {
  day: string;
  pattern: string;
  reason: 'injury' | 'no_exercise' | 'time' | 'volume';
}

export interface FilledPlan {
  blueprintId: string;
  blueprintVersion: number;
  days: FilledDay[];
  dropped: DroppedSlot[];
  /** What was changed to make the plan pass the checks. */
  adjustments: string[];
  /** Times a week each big muscle is trained by design: 1 for body-part weeks and 3-day push / pull / legs, else 2. */
  weeklyFrequency?: 1 | 2;
}

export interface FillOptions {
  /** Stable per user, e.g. the user id. */
  seed: string;
  /** Equipment tiers the user can use, e.g. ['none','home']. */
  allowedEquipment: string[];
  injuries: Injury[];
  blockNumber?: number;
  /** Exercise names the user never wants. */
  dislikes?: string[];
  /** Changes the choice of accessories for "different split / exercises" regenerations. */
  variant?: number;
  /** Exercise names to choose first when a slot has several fits (calisthenics progressions). */
  prefer?: Set<string>;
  /** v2 plan 4 (R46): months of training; with 12 or more and a gym, main slots take loaded lifts. */
  trainingMonths?: number | null;
  /** Plan 5: mode, level, equipment, age and injuries of the user; every candidate must pass `eligible`. */
  eligibility?: EligibilityUser;
}

/** FNV-1a, 32 bit. Stable across runtimes, which is all this needs. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Fallback patterns when a slot has nothing to choose from, tried in order. */
const SUBSTITUTES: Record<string, string[]> = {
  squat: ['lunge'],
  lunge: ['squat'],
  hinge: ['knee_flexion'],
  vertical_pull: ['horizontal_pull'],
  vertical_push: ['horizontal_push'],
  horizontal_pull: ['vertical_pull'],
  horizontal_push: ['vertical_push'],
  knee_flexion: ['hinge'],
  knee_extension: ['lunge'],
  core_flexion: ['core_anti_extension'],
  core_anti_rotation: ['core_anti_extension'],
};

export function fillBlueprint(blueprint: Blueprint, catalog: CatalogRow[], opts: FillOptions): FilledPlan {
  const dislikes = new Set((opts.dislikes ?? []).map((d) => d.trim().toLowerCase()));
  const block = opts.blockNumber ?? 1;
  const variant = opts.variant ?? 0;
  // Task 9: a yoga or mobility week draws only yoga and mobility rows held for seconds; every other mode keeps the strength rows.
  const flow = opts.eligibility?.mode === 'yoga';
  const isFlowRow = (e: CatalogRow) => (e.modality === 'yoga' || e.modality === 'mobility') && e.dose_type === 'seconds' && !!e.default_dose?.seconds;
  const pool = (flow ? catalog.filter(isFlowRow).map((e) => (e.movement_pattern ? e : { ...e, movement_pattern: e.modality })) : catalog.filter((e) => e.modality === 'strength')).filter(
    (e) => e.retired !== true && opts.allowedEquipment.includes(e.equipment) && !!e.movement_pattern && !dislikes.has(e.name.trim().toLowerCase()) && (!opts.eligibility || eligible(e, opts.eligibility))
  );
  const banned = contraindicatedPatterns(opts.injuries);
  const loadedMains = (opts.trainingMonths ?? 0) >= 12 && opts.allowedEquipment.includes('gym');
  const dropped: DroppedSlot[] = [];
  const weekUsed = new Set<string>();
  const mainByPattern = new Map<string, CatalogRow>();

  const days: FilledDay[] = blueprint.days.map((day, di) => {
    const dayUsed = new Set<string>();
    const slots: FilledSlot[] = [];
    day.slots.forEach((slot, si) => {
      const patterns = [slot.pattern, ...(SUBSTITUTES[slot.pattern] ?? [])];
      let chosen: CatalogRow | null = null;
      let sawInjury = false;
      for (const pattern of patterns) {
        if (banned.has(pattern)) { sawInjury = true; continue; }
        let cands = pool.filter((e) => e.movement_pattern === pattern && isExerciseAllowed(e, opts.injuries) && !dayUsed.has(e.name));
        if (loadedMains && slot.role === 'main' && !flow) {
          const loaded = cands.filter((e) => e.loadable === true);
          if (loaded.length > 0) cands = loaded; // with none loaded, a bodyweight main beats an empty slot
        }
        if (cands.length === 0) continue;
        if (!flow && slot.role === 'main' && pattern === slot.pattern && mainByPattern.has(pattern) && cands.some((e) => e.name === mainByPattern.get(pattern)!.name)) {
          chosen = mainByPattern.get(pattern)!;
          break;
        }
        const wantMain = slot.role === 'main' && !flow;
        const keyBase = slot.role === 'main' && !flow ? `${opts.seed}|${pattern}|main` : `${opts.seed}|b${block}|v${variant}|${di}|${si}|${pattern}`;
        cands.sort((a, b) => {
          const ra = (a.role === 'main') === wantMain ? 0 : 1;
          const rb = (b.role === 'main') === wantMain ? 0 : 1;
          if (ra !== rb) return ra - rb;
          const pa = opts.prefer?.has(a.name) ? 0 : 1;
          const pb = opts.prefer?.has(b.name) ? 0 : 1;
          if (pa !== pb) return pa - pb;
          const ua = (flow || slot.role !== 'main') && weekUsed.has(a.name) ? 1 : 0;
          const ub = (flow || slot.role !== 'main') && weekUsed.has(b.name) ? 1 : 0;
          if (ua !== ub) return ua - ub;
          return hash(`${keyBase}|${a.name}`) - hash(`${keyBase}|${b.name}`) || a.name.localeCompare(b.name);
        });
        chosen = cands[0];
        if (!flow && slot.role === 'main' && pattern === slot.pattern) mainByPattern.set(pattern, chosen);
        break;
      }
      if (chosen) {
        dayUsed.add(chosen.name);
        weekUsed.add(chosen.name);
        slots.push({ ...slot, exercise: chosen });
      } else {
        dropped.push({ day: day.name, pattern: slot.pattern, reason: sawInjury ? 'injury' : 'no_exercise' });
      }
    });
    return { name: day.name, slots };
  });

  // A session whose every slot was ruled out (for example a pull day with a severe elbow) is removed, not shown empty.
  const kept = days.filter((d) => d.slots.length > 0);
  const adjustments = days.filter((d) => d.slots.length === 0).map((d) => `${d.name} removed: nothing in it is safe for your injuries`);
  return {
    blueprintId: blueprint.id, blueprintVersion: blueprint.version, days: kept, dropped, adjustments,
    weeklyFrequency: trainsOnceAWeek(blueprint.split, blueprint.daysPerWeek) ? 1 : 2,
  };
}

// ─── Checking ─────────────────────────────────────────────────────────────

/** Muscles credited by each pattern: the primary gets a full set, the others half a set. */
export const PATTERN_MUSCLES: Record<string, { primary: string; secondary: string[] }> = {
  squat: { primary: 'quads', secondary: ['glutes'] },
  lunge: { primary: 'quads', secondary: ['glutes'] },
  hinge: { primary: 'hamstrings', secondary: ['glutes'] },
  knee_extension: { primary: 'quads', secondary: [] },
  knee_flexion: { primary: 'hamstrings', secondary: [] },
  calf_raise: { primary: 'calves', secondary: [] },
  horizontal_push: { primary: 'chest', secondary: ['triceps', 'shoulders'] },
  vertical_push: { primary: 'shoulders', secondary: ['triceps'] },
  horizontal_pull: { primary: 'back', secondary: ['biceps'] },
  vertical_pull: { primary: 'back', secondary: ['biceps'] },
  elbow_flexion: { primary: 'biceps', secondary: [] },
  elbow_extension: { primary: 'triceps', secondary: [] },
  back_extension: { primary: 'back', secondary: ['glutes'] },
  core_anti_extension: { primary: 'core', secondary: [] },
  core_anti_lateral: { primary: 'core', secondary: [] },
  core_anti_rotation: { primary: 'core', secondary: [] },
  core_flexion: { primary: 'core', secondary: [] },
};

/** Muscles that must be trained at least twice a week (unless an injury rules out every way to train them). */
export const TWICE_A_WEEK = ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes'];

const WORK_SECONDS_PER_SET = 40;
const WARMUP_MINUTES = 5;

/** Weekly hard-set bounds per muscle for the big muscles, by blueprint goal. */
export const WEEKLY_SETS: Record<BlueprintGoal, { min: number; max: number }> = {
  muscle: { min: 6, max: 22 },
  fat_loss: { min: 5, max: 20 },
  strength: { min: 5, max: 20 },
  general: { min: 4, max: 20 },
};

/** The fewest exercises a day may keep when it is trimmed to fit the time. */
export const MIN_EXERCISES_PER_DAY = 3;

export function sessionMinutes(day: FilledDay): number {
  const seconds = day.slots.reduce((sum, s) => sum + s.sets * (WORK_SECONDS_PER_SET + s.restSec), 0);
  return Math.round(seconds / 60 + WARMUP_MINUTES);
}

/** Minutes for a blueprint day before any exercise is chosen (the same sums as sessionMinutes). */
export function blueprintDayMinutes(day: { slots: { sets: number; restSec: number }[] }): number {
  const seconds = day.slots.reduce((sum, s) => sum + s.sets * (WORK_SECONDS_PER_SET + s.restSec), 0);
  return Math.round(seconds / 60 + WARMUP_MINUTES);
}

export function weeklyMuscleSets(plan: FilledPlan): Record<string, { sets: number; days: number }> {
  const out: Record<string, { sets: number; days: number }> = {};
  for (const day of plan.days) {
    const touched = new Set<string>();
    for (const s of day.slots) {
      const m = PATTERN_MUSCLES[s.exercise.movement_pattern ?? s.pattern];
      if (!m) continue;
      out[m.primary] = out[m.primary] ?? { sets: 0, days: 0 };
      out[m.primary].sets += s.sets;
      touched.add(m.primary);
      for (const sec of m.secondary) {
        out[sec] = out[sec] ?? { sets: 0, days: 0 };
        out[sec].sets += s.sets * 0.5;
        touched.add(sec);
      }
    }
    for (const m of touched) out[m].days += 1;
  }
  return out;
}

/**
 * Muscles an injury touches: a muscle is not required by the checks when a banned pattern is one of its main
 * ways of being trained (a severe knee removes squats and lunges, so quads and glutes are excused). Back
 * extensions don't count, since the back is trained by the pulls.
 */
export function excusedMuscles(injuries: Injury[]): Set<string> {
  const excused = new Set<string>();
  for (const pattern of contraindicatedPatterns(injuries)) {
    if (pattern === 'back_extension') continue;
    const m = PATTERN_MUSCLES[pattern];
    if (!m) continue;
    if (TWICE_A_WEEK.includes(m.primary)) excused.add(m.primary);
    for (const sec of m.secondary) if (sec === 'glutes') excused.add(sec);
  }
  // A wrist that hurts takes push-ups away, which can be the only chest work with no equipment (trainer pre-review).
  if (injuries.some((i) => i.part === 'wrist' && i.severity !== 'mild')) excused.add('chest');
  // Dips are the only bodyweight shoulder work a severe elbow leaves out of reach.
  if (injuries.some((i) => i.part === 'elbow' && i.severity === 'severe')) excused.add('shoulders');
  return excused;
}

export interface CheckResult {
  ok: boolean;
  problems: string[];
}

export function checkPlan(plan: FilledPlan, profile: Pick<PlanProfile, 'sessionMinutes' | 'injuries' | 'intensity'>, goal: BlueprintGoal): CheckResult {
  const problems: string[] = [];
  if (plan.days.length === 0 || plan.days.some((d) => d.slots.length === 0)) problems.push('A session has no exercises.');
  for (const d of plan.days) {
    const firstNonMain = d.slots.findIndex((s) => s.role !== 'main');
    if (firstNonMain >= 0 && d.slots.slice(firstNonMain).some((s) => s.role === 'main')) problems.push(`${d.name}: a main lift comes after an accessory.`);
    if (profile.sessionMinutes && sessionMinutes(d) > profile.sessionMinutes) problems.push(`${d.name}: ${sessionMinutes(d)} min is over ${profile.sessionMinutes}.`);
  }
  const weekly = weeklyMuscleSets(plan);
  const excused = excusedMuscles(profile.injuries);
  const base = WEEKLY_SETS[goal];
  // An easy week is allowed to be lighter than the usual floor.
  const bounds = profile.intensity === 'easy' ? { min: Math.floor(base.min * 0.7), max: base.max } : base;
  const needed = plan.weeklyFrequency === 1 ? 1 : 2;
  for (const m of TWICE_A_WEEK) {
    if (excused.has(m)) continue;
    const w = weekly[m] ?? { sets: 0, days: 0 };
    if (plan.days.length >= 2 && w.days < needed) problems.push(`${m} is trained ${w.days} time(s) a week, needs ${needed}.`);
    // Glutes are worked as a helper (squats, lunges, hinges), so in a once-a-week plan their floor is lower.
    const floor = m === 'glutes' && needed === 1 ? Math.floor(bounds.min * 0.7) : bounds.min;
    if (w.sets < floor) problems.push(`${m} has ${w.sets} weekly sets, needs at least ${floor}.`);
    if (w.sets > bounds.max) problems.push(`${m} has ${w.sets} weekly sets, over ${bounds.max}.`);
  }
  return { ok: problems.length === 0, problems };
}

/**
 * Adjusts a filled plan by rules until it passes the checks or nothing more can change:
 * 1. over the session length: drop optional slots from the end of the session, then trim accessory and
 *    isolation sets down to 2, then drop isolation slots, trim main lifts to 3 sets, drop remaining
 *    accessories (keeping 3 exercises) and last trim main lifts to 2 sets;
 * 2. over the weekly set ceiling for a muscle: trim that muscle's accessory sets.
 * Never removes a main lift's only slot for a muscle that must be trained twice.
 */
export function fitPlan(plan: FilledPlan, profile: Pick<PlanProfile, 'sessionMinutes' | 'injuries' | 'intensity'>, goal: BlueprintGoal): { plan: FilledPlan; check: CheckResult } {
  const days = plan.days.map((d) => ({ ...d, slots: d.slots.map((s) => ({ ...s })) }));
  const dropped = [...plan.dropped];
  const adjustments = [...plan.adjustments];
  const limit = profile.sessionMinutes;

  if (limit) {
    for (const d of days) {
      const note = (m: string) => adjustments.push(`${d.name}: ${m}`);
      for (let i = d.slots.length - 1; i >= 0 && sessionMinutes(d) > limit; i--) {
        // Never fewer than 3 exercises in a day, whatever the time limit (a 2-exercise "Full body" day is not a session).
        if (d.slots[i].optional && d.slots.length > MIN_EXERCISES_PER_DAY) {
          dropped.push({ day: d.name, pattern: d.slots[i].pattern, reason: 'time' });
          note(`dropped optional ${d.slots[i].pattern}`);
          d.slots.splice(i, 1);
        }
      }
      for (let guard = 0; guard < 40 && sessionMinutes(d) > limit; guard++) {
        const trim = [...d.slots].reverse().find((s) => s.role !== 'main' && s.sets > 2);
        if (!trim) break;
        trim.sets -= 1;
        note(`trimmed ${trim.exercise.name} to ${trim.sets} sets`);
      }
      for (let guard = 0; guard < 20 && sessionMinutes(d) > limit; guard++) {
        const idx = [...d.slots].map((s, i) => ({ s, i })).reverse().find((x) => x.s.role === 'isolation');
        if (!idx || d.slots.length <= MIN_EXERCISES_PER_DAY) break;
        dropped.push({ day: d.name, pattern: idx.s.pattern, reason: 'time' });
        note(`dropped ${idx.s.exercise.name}`);
        d.slots.splice(idx.i, 1);
      }
      for (let guard = 0; guard < 20 && sessionMinutes(d) > limit; guard++) {
        const trim = d.slots.find((s) => s.role === 'main' && s.sets > 3);
        if (!trim) break;
        trim.sets -= 1;
        note(`trimmed ${trim.exercise.name} to ${trim.sets} sets`);
      }
      for (let guard = 0; guard < 20 && sessionMinutes(d) > limit; guard++) {
        const idx = [...d.slots].map((s, i) => ({ s, i })).reverse().find((x) => x.s.role !== 'main');
        if (!idx || d.slots.length <= MIN_EXERCISES_PER_DAY) break;
        dropped.push({ day: d.name, pattern: idx.s.pattern, reason: 'time' });
        note(`dropped ${idx.s.exercise.name}`);
        d.slots.splice(idx.i, 1);
      }
      for (let guard = 0; guard < 20 && sessionMinutes(d) > limit; guard++) {
        const trim = d.slots.find((s) => s.role === 'main' && s.sets > 2);
        if (!trim) break;
        trim.sets -= 1;
        note(`trimmed ${trim.exercise.name} to ${trim.sets} sets`);
      }
    }
  }

  let fitted: FilledPlan = { ...plan, days, dropped, adjustments };
  const bounds = WEEKLY_SETS[goal];
  for (let guard = 0; guard < 60; guard++) {
    const weekly = weeklyMuscleSets(fitted);
    const over = Object.entries(weekly).find(([m, w]) => TWICE_A_WEEK.includes(m) && w.sets > bounds.max);
    if (!over) break;
    const touches = (s: FilledSlot) => {
      const m = PATTERN_MUSCLES[s.exercise.movement_pattern ?? s.pattern];
      return !!m && (m.primary === over[0] || m.secondary.includes(over[0]));
    };
    const slotsBackToFront = [...fitted.days].reverse().flatMap((d) => [...d.slots].reverse());
    // Accessories give up sets first; only when none can, a main lift loses one (never below 3 sets).
    const target = slotsBackToFront.find((s) => s.role !== 'main' && s.sets > 2 && touches(s)) ?? slotsBackToFront.find((s) => s.role === 'main' && s.sets > 3 && touches(s));
    if (!target) break;
    target.sets -= 1;
    adjustments.push(`trimmed ${target.exercise.name} to ${target.sets} sets (${over[0]} volume)`);
    fitted = { ...fitted, adjustments };
  }

  return { plan: fitted, check: checkPlan(fitted, profile, goal) };
}

// ─── Intensity ────────────────────────────────────────────────────────────

/**
 * Easy, standard or hard, applied to the blueprint before any exercise is chosen. Easy takes about a fifth off the sets
 * (never below 2) and leaves one more rep in reserve; hard adds one set to each main lift (never above 5) and leaves
 * one fewer in reserve on them; standard changes nothing. Rest and rep ranges stay as the blueprint wrote them.
 */
export function applyIntensity(blueprint: Blueprint, intensity: Intensity | null | undefined): Blueprint {
  if (!intensity || intensity === 'standard') return blueprint;
  const slot = (s: BlueprintSlot): BlueprintSlot => {
    if (intensity === 'easy') return { ...s, sets: Math.max(2, Math.round(s.sets * 0.8)), rir: Math.min(4, s.rir + 1) };
    return s.role === 'main' ? { ...s, sets: Math.min(5, s.sets + 1), rir: Math.max(1, s.rir - 1) } : s;
  };
  return { ...blueprint, days: blueprint.days.map((d) => ({ ...d, slots: d.slots.map(slot) })) };
}

// ─── Blocks ───────────────────────────────────────────────────────────────

export const BLOCK_WEEKS = 6;

export interface BlockState {
  blockNumber: number;
  blockWeek: number;
}

/**
 * Where the user is in the 6-week cycle. The previous plan stores its block and week; whole weeks since it was
 * created move the week on, and week 7 starts the next block at week 1.
 */
export function nextBlockState(previous: (BlockState & { createdAtMs: number }) | null, nowMs: number): BlockState {
  if (!previous) return { blockNumber: 1, blockWeek: 1 };
  const weeks = Math.max(0, Math.floor((nowMs - previous.createdAtMs) / (7 * 24 * 60 * 60 * 1000)));
  const index = (previous.blockNumber - 1) * BLOCK_WEEKS + (previous.blockWeek - 1) + weeks;
  return { blockNumber: Math.floor(index / BLOCK_WEEKS) + 1, blockWeek: (index % BLOCK_WEEKS) + 1 };
}

/**
 * Beginners (under 6 months of training) ease in during the first block: 2 sets per exercise in weeks 1-2, 3 in weeks 3-4,
 * then the template's sets. It only ever lowers sets. Months unknown counts as experienced (the profile default is 12).
 */
export function applyBeginnerRamp(plan: FilledPlan, trainingMonths: number | null | undefined, blockNumber: number, blockWeek: number): FilledPlan {
  if (trainingMonths == null || trainingMonths >= 6 || blockNumber !== 1 || blockWeek > 4) return plan;
  const cap = blockWeek <= 2 ? 2 : 3;
  const days = plan.days.map((d) => ({ ...d, slots: d.slots.map((s) => ({ ...s, sets: Math.min(s.sets, cap) })) }));
  return { ...plan, days, adjustments: [...plan.adjustments, `Weeks ${blockWeek <= 2 ? '1-2' : '3-4'}: ${cap} sets per exercise while you ease in`] };
}

/** Week 6 is lighter: one set fewer on every slot (never below 1). */
export function applyBlockWeek(plan: FilledPlan, blockWeek: number): FilledPlan {
  if (blockWeek < BLOCK_WEEKS) return plan;
  return { ...plan, days: plan.days.map((d) => ({ ...d, slots: d.slots.map((s) => ({ ...s, sets: Math.max(1, s.sets - 1) })) })), adjustments: [...plan.adjustments, 'Week 6: one set fewer per exercise'] };
}

/** "Too hard" takes a set off each accessory (never below 2); "too easy" adds one to each main lift (up to 5). */
export function applyRegenerationReason(plan: FilledPlan, reason: string | null): FilledPlan {
  if (reason !== 'too_hard' && reason !== 'too_easy') return plan;
  const days = plan.days.map((d) => ({
    ...d,
    slots: d.slots.map((s) => {
      if (reason === 'too_hard' && s.role !== 'main') return { ...s, sets: Math.max(2, s.sets - 1) };
      if (reason === 'too_easy' && s.role === 'main') return { ...s, sets: Math.min(5, s.sets + 1) };
      return s;
    }),
  }));
  return { ...plan, days, adjustments: [...plan.adjustments, reason === 'too_hard' ? 'Accessories: one set fewer' : 'Main lifts: one set more'] };
}

// ─── Output ───────────────────────────────────────────────────────────────

export interface PlanExerciseOut {
  exerciseId?: string;
  name: string;
  sets: number;
  reps: number;
  repMin: number;
  repMax: number;
  role: string;
  restSec: number;
  rir: number;
  /** Plan 5 (R3): holds are prescribed in seconds, not reps. */
  doseType?: 'reps' | 'seconds' | 'distance';
  seconds?: number;
}

export interface PlanOut {
  days: { day: string; focus: string; exercises: PlanExerciseOut[]; /** Task 9: a mixed week marks each day; the week strip colours it. */ kind?: 'strength' | 'mobility' }[];
  notes?: string;
}

/** One filled slot as the plan JSON stores it (the same shape generate-plan returns). */
export function slotToJson(s: FilledSlot) {
  return {
    exerciseId: s.exercise.id,
    name: s.exercise.name,
    sets: s.sets,
    ...(s.exercise.dose_type === 'seconds'
      ? { reps: s.exercise.default_dose?.seconds ?? 30, repMin: s.exercise.default_dose?.seconds ?? 30, repMax: s.exercise.default_dose?.seconds ?? 30 }
      : { reps: Math.floor((s.repRange[0] + s.repRange[1]) / 2), repMin: s.repRange[0], repMax: s.repRange[1] }),
    role: s.role,
    restSec: s.restSec,
    rir: s.rir,
    ...(s.exercise.dose_type === 'seconds' ? { doseType: 'seconds' as const, seconds: s.exercise.default_dose?.seconds ?? 30 } : {}),
  };
}

/** The shape generate-plan has always returned, plus the slot details the player can use. */
export function toPlan(plan: FilledPlan, weekdayNames?: string[] | null): PlanOut {
  return {
    days: plan.days.map((d, i) => ({
      day: weekdayNames?.[i] ?? `Day ${i + 1}`,
      focus: d.name,
      exercises: d.slots.map(slotToJson),
    })),
    notes: plan.adjustments.length > 0 ? plan.adjustments.join('. ') + '.' : undefined,
  };
}

/** True when an injury rules out jumping and impact work (used by the fill and the app's card text). */
export function plansAroundImpact(injuries: Injury[]): boolean {
  return avoidsImpact(injuries);
}

// ─── Training modes (task 9) ──────────────────────────────────────────────

/** Mixed week: with 2 to 6 days, 3 strength days at most (2: 1+1, 3: 2+1, 4: 3+1, 5: 3+2, 6: 3+3), the rest mobility. */
export function mixedCounts(days: number): { strength: number; mobility: number } {
  const n = Math.max(2, Math.min(6, Math.round(days)));
  const strength = Math.min(3, n - 1);
  return { strength, mobility: n - strength };
}

/** Strength and mobility days in week order: a mobility day follows a strength day whenever one is left, so strength days are never back to back while a mobility day fits. */
export function mixedOrder(days: number): ('strength' | 'mobility')[] {
  let { strength, mobility } = mixedCounts(days);
  const out: ('strength' | 'mobility')[] = [];
  while (strength > 0 || mobility > 0) {
    if (out[out.length - 1] === 'strength' && mobility > 0) { out.push('mobility'); mobility--; }
    else if (strength > 0) { out.push('strength'); strength--; }
    else { out.push('mobility'); mobility--; }
  }
  return out;
}

export interface ModeInput {
  profile: PlanProfile;
  mode: TrainMode;
  catalog: CatalogRow[];
  blueprints: Blueprint[];
  /** The yoga and mobility weeks (blueprints/flow). */
  flowBlueprints: Blueprint[];
  seed: string;
  blockNumber: number;
  blockWeek: number;
  /** The kit the user ticked (profile personalization_profile.equipment). */
  ownedEquipment?: string[] | null;
  age?: number | null;
  dislikes?: string[];
  reason?: string | null;
  variant?: number;
  /** Exercises to choose first (calisthenics progressions). */
  prefer?: Set<string>;
}

export interface ModeResult {
  plan: PlanOut;
  /** For workouts.blueprint_id; the main strength blueprint, else the flow one. */
  blueprintId: string | null;
  summary: string;
}

const TIERS_FOR: Record<string, string[]> = { gym: ['none', 'home', 'gym'], home: ['none', 'home'], none: ['none'] };

/** A repeated list of days: a blueprint with fewer sessions than the week needs runs round again. */
const cycle = <T,>(list: T[], n: number): T[] => (list.length === 0 ? [] : Array.from({ length: n }, (_, i) => list[i % list.length]));

/**
 * Calisthenics, yoga and mixed weeks. Gym and home never come here (generate-plan keeps its own path for them).
 * Deterministic, no model: the same user and inputs give the same plan.
 */
export function buildModePlan(input: ModeInput): ModeResult {
  const { profile, mode, catalog } = input;
  const level = levelForMonths(profile.trainingMonths);
  const days = Math.max(1, Math.round(profile.daysPerWeek));
  const common = { seed: input.seed, injuries: profile.injuries, trainingMonths: profile.trainingMonths, blockNumber: input.blockNumber, dislikes: input.dislikes, variant: input.variant ?? 0 };

  const strengthDays = (kind: 'calisthenics' | 'home', count: number) => {
    const place = kind === 'calisthenics' ? 'none' : 'home';
    const p: PlanProfile = { ...profile, equipment: place, daysPerWeek: Math.max(2, count) };
    const picked = pickBlueprint(p, input.blueprints);
    const eligibility: EligibilityUser = { mode: kind, level, equipment: userEquipmentFor(place, input.ownedEquipment, kind === 'calisthenics' ? 'calisthenics' : null), age: input.age ?? null, injuries: profile.injuries };
    const filled = fillBlueprint(applyIntensity(picked.blueprint, p.intensity), catalog, { ...common, allowedEquipment: TIERS_FOR[place], eligibility, prefer: kind === 'calisthenics' ? input.prefer : undefined });
    const fitted = fitPlan(filled, p, picked.blueprint.goal);
    const adjusted = applyBlockWeek(applyRegenerationReason(fitted.plan, input.reason ?? null), input.blockWeek);
    return { blueprintId: picked.blueprint.id, days: cycle(toPlan(adjusted).days, count) };
  };

  const flowDays = (id: string, count: number) => {
    const bp = input.flowBlueprints.find((b) => b.id === id) ?? input.flowBlueprints[0];
    if (!bp) return { blueprintId: null as string | null, days: [] as PlanOut['days'] };
    const eligibility: EligibilityUser = { mode: 'yoga', level, equipment: userEquipmentFor('none', input.ownedEquipment, 'yoga'), age: input.age ?? null, injuries: profile.injuries };
    const filled = fillBlueprint({ ...bp, days: cycle(bp.days, count) }, catalog, { ...common, allowedEquipment: TIERS_FOR.home, eligibility });
    // A pose keeps its own dose (2 x 45 s, 1 x 90 s): the catalog says how many rounds, the blueprint only how long the session is.
    const timed = { ...filled, days: filled.days.map((d) => ({ ...d, slots: d.slots.map((s) => ({ ...s, sets: s.exercise.default_dose?.sets ?? s.sets })) })) };
    return { blueprintId: bp.id as string | null, days: toPlan(timed).days };
  };

  let out: PlanOut['days'] = [];
  let blueprintId: string | null = null;
  let summary = '';
  if (mode === 'calisthenics') {
    const r = strengthDays('calisthenics', days);
    out = r.days.map((d) => ({ ...d, kind: 'strength' as const }));
    blueprintId = r.blueprintId;
    summary = `${days} days calisthenics`;
  } else if (mode === 'yoga') {
    const r = flowDays('flow-yoga', days);
    out = r.days.map((d) => ({ ...d, kind: 'mobility' as const }));
    blueprintId = r.blueprintId;
    summary = `${days} days yoga and mobility`;
  } else if (mode === 'mixed') {
    const order = mixedOrder(days);
    const s = strengthDays('home', order.filter((k) => k === 'strength').length);
    const m = flowDays('flow-mobility', order.filter((k) => k === 'mobility').length);
    let si = 0;
    let mi = 0;
    for (const kind of order) {
      const d = kind === 'strength' ? s.days[si++] : m.days[mi++];
      if (d) out.push({ ...d, kind });
    }
    blueprintId = s.blueprintId;
    summary = `${s.days.length} strength + ${m.days.length} mobility days`;
  } else {
    throw new Error(`buildModePlan does not build ${mode}: gym and home keep the original path`);
  }
  out = out.map((d, i) => ({ ...d, day: `Day ${i + 1}` }));
  return { plan: { days: out, notes: out.length > 0 ? `Your week: ${summary}.` : undefined }, blueprintId, summary };
}

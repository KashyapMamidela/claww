// Task 11, the five places. Pure helpers behind Today's check-in, Something hurts, Progress's week and muscles cards
// and the Plan history screen. No network and no storage in here, so every number is tested.

import { BLOCK_WEEKS, BLUEPRINTS, SPLIT_LABELS, isExerciseAllowed, type Injury, type InjuryPart, type Severity } from './engine';
import { catalogKey, MAJOR_MUSCLES, type Catalog } from './muscleRecovery';
import { pickMainLifts, WEEKLY_SETS_TARGET, type TrainLog } from './trackerMath';
import { WEEKDAY_NAMES, computeWeekdayStates, isWeekdayPlan, weekdayIndex } from './trainingWeek';
import type { WeekFacts } from './weekReview';
import type { PlanDay, WorkoutPlan } from './data';

const DAY_MS = 86_400_000;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "a, b and c": commas, and only before the last. */
export function joinList(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** "Glutes 2 sets". Simple mode rounds half sets up to whole numbers; Detailed keeps the half. */
export function setsLabel(muscle: string, sets: number, mode: 'simple' | 'detailed'): string {
  const n = mode === 'simple' ? Math.round(sets) : sets;
  return `${cap(muscle)} ${n} ${n === 1 ? 'set' : 'sets'}`;
}

// ─── Today's check-in ───────────────────────────────────────────────────────────────────────────────────────

/** One tap per answer, mapped to the soreness scale the engine already reads (0 none, 5 severe). */
export const FEEL_OPTIONS = [
  { label: 'Fresh', soreness: 0 },
  { label: 'A bit sore', soreness: 2 },
  { label: 'Very sore', soreness: 4 },
] as const;

/** Hidden on rest days, after the session has started, and when today has no muscles to ask about. */
export function checkinVisible(i: { restDay: boolean; sessionStarted: boolean; muscleCount: number }): boolean {
  return !i.restDay && !i.sessionStarted && i.muscleCount > 0;
}

/** The answer for the folded line: the most sore answer given across today's muscles, or null when none is saved. */
export function feelAnswer(checkins: Record<string, { soreness: number | null }>, muscles: string[]): string | null {
  const values = muscles.map((m) => checkins[m]?.soreness).filter((s): s is number => typeof s === 'number');
  if (values.length === 0) return null;
  const worst = Math.max(...values);
  return [...FEEL_OPTIONS].reverse().find((o) => worst >= o.soreness)?.label ?? 'Fresh';
}

// ─── Something hurts ────────────────────────────────────────────────────────────────────────────────────────

/** The saved shape is the one workout setup writes: `{ part, severity }`. A part already listed is replaced, never doubled. */
export function withInjury(existing: Injury[], part: InjuryPart, severity: Severity): Injury[] {
  return [...existing.filter((i) => i.part !== part), { part, severity }];
}

/** Days in the order the next 7 days reach them: a weekday plan starts at today, other plans keep plan order. */
export function upcomingDays(days: PlanDay[], now: Date): { day: PlanDay; label: string }[] {
  if (!isWeekdayPlan(days.map((d) => d.day))) return days.map((d) => ({ day: d, label: d.day }));
  const today = (now.getDay() + 6) % 7;
  return days
    .map((d) => ({ day: d, label: WEEKDAY_NAMES[weekdayIndex(d.day) as number] as string, offset: ((weekdayIndex(d.day) as number) - today + 7) % 7 }))
    .sort((a, b) => a.offset - b.offset);
}

/**
 * The pen note under "Something hurts": the first exercise in the next 7 days that the new injury list excludes and the
 * old one did not, or the line saying the plan already avoids it.
 */
export function injuryNote(plan: WorkoutPlan | null, catalog: Catalog, before: Injury[], after: Injury[], now: Date): string {
  const allowed = (name: string, injuries: Injury[]) => {
    const e = catalog[catalogKey(name)];
    return isExerciseAllowed({ name, movement_pattern: e?.movementPattern ?? null, stimulus_type: e?.stimulusType ?? null }, injuries);
  };
  for (const { day, label } of upcomingDays(plan?.days ?? [], now)) {
    const hit = day.exercises.find((x) => allowed(x.name, before) && !allowed(x.name, after));
    if (hit) return `${hit.name} swapped on ${label}.`;
  }
  return 'Your plan already avoids it.';
}

// ─── Progress: the week card ────────────────────────────────────────────────────────────────────────────────

const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** Sessions, protein days and "is the week over", from raw rows. Shared by the Week review screen and Progress's card. */
export function weekFactsFrom(i: {
  plannedDays: number;
  sessionsDone: number;
  meals: { logged_at: string; protein_g: number | null; plan_status?: string | null }[];
  proteinTargetG: number;
  weekOver: boolean;
}): Omit<WeekFacts, 'climbs'> {
  const perDay = new Map<string, number>();
  for (const m of i.meals) if (m.plan_status !== 'skipped') perDay.set(localDay(m.logged_at), (perDay.get(localDay(m.logged_at)) ?? 0) + (m.protein_g ?? 0));
  return {
    sessionsDone: i.sessionsDone,
    sessionsPlanned: i.plannedDays,
    proteinDays: i.proteinTargetG > 0 ? [...perDay.values()].filter((p) => p >= i.proteinTargetG * 0.9).length : 0,
    mealDays: perDay.size,
    weekOver: i.weekOver,
  };
}

// ─── Progress: muscles this week ────────────────────────────────────────────────────────────────────────────

export interface MusclesThisWeek {
  /** 0..1 per muscle for the body map: effective sets against the weekly target. */
  intensity: { muscle: string; intensity: number }[];
  /** Most-worked first, only muscles with sets. */
  top: { muscle: string; sets: number }[];
  /** Major muscles still at 0 that a planned day left this week will work: "Quads 0 · Friday". */
  zeros: { muscle: string; day: string }[];
}

export function musclesThisWeek(sets: Record<string, number>, leftDays: { label: string; muscles: string[] }[], topCount = 4): MusclesThisWeek {
  const worked = MAJOR_MUSCLES.filter((m) => (sets[m] ?? 0) > 0);
  const zeros: { muscle: string; day: string }[] = [];
  for (const m of MAJOR_MUSCLES) {
    if ((sets[m] ?? 0) > 0) continue;
    const when = leftDays.find((d) => d.muscles.includes(m));
    if (when) zeros.push({ muscle: m, day: when.label });
  }
  return {
    intensity: worked.map((m) => ({ muscle: m, intensity: Math.min(1, sets[m] / WEEKLY_SETS_TARGET) })),
    top: worked.map((m) => ({ muscle: m, sets: sets[m] })).sort((a, b) => b.sets - a.sets).slice(0, topCount),
    zeros,
  };
}

/** The plan days still ahead this week (today counts, unless done) and the major muscles each one works. */
export function leftDaysMuscles(
  days: PlanDay[],
  eventsDesc: { dayLabel: string; status: string; createdAt: string }[],
  catalog: Catalog,
  sessionsDone: number,
  now: Date
): { label: string; muscles: string[] }[] {
  const musclesOf = (d: PlanDay) => {
    const out = new Set<string>();
    for (const x of d.exercises) {
      const e = catalog[catalogKey(x.name)];
      if (e?.primaryMuscle) out.add(e.primaryMuscle);
      for (const s of e?.secondaryMuscles ?? []) out.add(s);
    }
    return [...out];
  };
  const states = computeWeekdayStates(days.map((d) => d.day), eventsDesc as never, now);
  // A plan without weekdays has no calendar: the days not yet done this week are the ones left.
  if (!states) return days.slice(sessionsDone).map((d) => ({ label: d.day, muscles: musclesOf(d) }));
  return days
    .map((d, i) => ({ d, s: states[i] }))
    .filter(({ s }) => s.state === 'suggested' || s.state === 'upcoming')
    .sort((a, b) => a.s.date.getTime() - b.s.date.getTime())
    .map(({ d }) => ({ label: WEEKDAY_NAMES[weekdayIndex(d.day) as number] as string, muscles: musclesOf(d) }));
}

// ─── Plan history ───────────────────────────────────────────────────────────────────────────────────────────

export interface PlanVersion {
  id: string;
  plan: WorkoutPlan;
  createdAt: string;
  blueprintId?: string | null;
  blockNumber?: number | null;
}

export interface HistoryEvent {
  workoutId: string | null;
  status: string;
  createdAt: string;
}

export type HistoryItem =
  | { kind: 'block'; at: string; current: boolean; kicker: string; title: string; detail: string; result: string; lifts: string | null }
  | { kind: 'edit'; at: string; text: string }
  | { kind: 'start'; at: string; text: string };

const SHORT_DATE = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** What changed between two saved versions of the plan, in one plain sentence. Never claims more than it can see. */
export function editText(prev: WorkoutPlan, next: WorkoutPlan): string {
  const before = new Map(prev.days.map((d) => [d.focus, d.day]));
  const moved = next.days.find((d) => before.has(d.focus) && before.get(d.focus) !== d.day);
  if (moved && prev.days.length === next.days.length) return `You moved ${before.get(moved.focus)} to ${moved.day}.`;
  const names = (p: WorkoutPlan) => new Set(p.days.flatMap((d) => d.exercises.map((e) => e.name)));
  const a = names(prev);
  const b = names(next);
  // A swap adds one name and drops one, so count the larger side.
  const changed = Math.max([...b].filter((n) => !a.has(n)).length, [...a].filter((n) => !b.has(n)).length);
  if (changed > 0) return `You changed ${changed} ${changed === 1 ? 'exercise' : 'exercises'}.`;
  return 'You edited your plan.';
}

function daysText(plan: WorkoutPlan): string {
  const labels = plan.days.map((d) => d.day);
  if (!isWeekdayPlan(labels)) return '';
  return [...labels].sort((a, b) => (weekdayIndex(a) as number) - (weekdayIndex(b) as number)).map((l) => cap(l.slice(0, 3))).join(' ');
}

function titleOf(v: PlanVersion): string {
  const n = v.plan.days.length;
  const bp = v.blueprintId ? BLUEPRINTS.find((b) => b.id === v.blueprintId) : null;
  const name = bp ? (SPLIT_LABELS as Record<string, string>)[bp.split] : null;
  return name ? `${name} · ${n} days` : `${n}-day plan`;
}

/**
 * Newest first: every block with its result, every edit made inside a block, and the start. Built only from the saved
 * plans (each edit is saved as a new plan row), the day events and the logged sets. Rows saved before the block columns
 * existed carry no block number, so each of those reads as its own block and their edits can't be told apart.
 */
export function buildPlanHistory(
  versions: PlanVersion[],
  events: HistoryEvent[],
  logs: TrainLog[],
  catalog: Catalog,
  start: { goal: string | null; place: string | null; months: number | null } | null,
  now: Date
): HistoryItem[] {
  const asc = [...versions].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (asc.length === 0) return [];
  const groups: PlanVersion[][] = [];
  for (const v of asc) {
    const last = groups[groups.length - 1];
    const prev = last?.[last.length - 1];
    if (prev && v.blockNumber != null && prev.blockNumber === v.blockNumber && (prev.blueprintId ?? null) === (v.blueprintId ?? null)) last.push(v);
    else groups.push([v]);
  }
  const mainLifts = pickMainLifts(logs, catalog, 2);
  const blocks: HistoryItem[][] = [];
  groups.forEach((g, gi) => {
    const items: HistoryItem[] = [];
    blocks.push(items);
    const first = g[0];
    const last = g[g.length - 1];
    const next = groups[gi + 1];
    const startMs = new Date(first.createdAt).getTime();
    const endMs = next ? new Date(next[0].createdAt).getTime() : now.getTime();
    const weeks = Math.max(1, Math.min(BLOCK_WEEKS, Math.ceil((endMs - startMs) / (7 * DAY_MS))));
    const ids = new Set(g.map((v) => v.id));
    const done = events.filter((e) => e.status === 'completed' && e.workoutId && ids.has(e.workoutId)).length;
    const planned = last.plan.days.length * weeks;
    const liftText = mainLifts
      .map((name) => {
        const mine = logs
          .filter((l) => l.exerciseName === name && l.weight > 0 && new Date(l.completedAt).getTime() >= startMs && new Date(l.completedAt).getTime() < endMs)
          .sort((a, b) => a.completedAt.localeCompare(b.completedAt));
        if (mine.length === 0) return null;
        const byDay = new Map<string, number>();
        for (const l of mine) byDay.set(localDay(l.completedAt), Math.max(byDay.get(localDay(l.completedAt)) ?? 0, l.weight));
        const tops = [...byDay.values()];
        const short = name.replace(/ Press$/, '');
        return tops.length > 1 ? `${short} ${tops[0]} → ${tops[tops.length - 1]} kg` : `${short} ${tops[0]} kg`;
      })
      .filter((t): t is string => t !== null);
    const label = first.blockNumber != null ? `BLOCK ${first.blockNumber}` : 'PLAN';
    items.push({
      kind: 'block',
      at: first.createdAt,
      current: !next,
      kicker: !next ? `NOW · ${label}${first.blockNumber != null ? ` · WEEK ${weeks} OF ${BLOCK_WEEKS}` : ''}` : `${label} · ${weeks} ${weeks === 1 ? 'WEEK' : 'WEEKS'}`,
      title: titleOf(last),
      detail: next ? `${SHORT_DATE(first.createdAt)} – ${SHORT_DATE(next[0].createdAt)}${daysText(last.plan) ? ` · ${daysText(last.plan)}` : ''}` : `Since ${SHORT_DATE(first.createdAt)}${daysText(last.plan) ? ` · ${daysText(last.plan)}` : ''}`,
      result: `${Math.min(done, planned)} of ${planned} sessions`,
      lifts: liftText.length > 0 ? liftText.join(' · ') : null,
    });
    const edits: HistoryItem[] = [];
    for (let k = 1; k < g.length; k++) edits.push({ kind: 'edit', at: g[k].createdAt, text: editText(g[k - 1].plan, g[k].plan) });
    items.push(...edits.reverse()); // block header first, then its edits newest first
  });
  const items: HistoryItem[] = blocks.reverse().flat();
  const bits = [start?.goal, start?.place, start?.months ? `${start.months} months training` : null].filter(Boolean);
  items.push({ kind: 'start', at: asc[0].createdAt, text: bits.length > 0 ? bits.join(' · ') : 'You set up your first plan.' });
  return items;
}

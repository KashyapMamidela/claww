// NG PHASE 5.5: the "Your plan" card on the setup screen. It runs the same pickBlueprint as generate-plan
// on the same inputs, so the card and the plan that gets generated always agree.

import { BLOCK_WEEKS, BLUEPRINTS, applyIntensity, blueprintDayMinutes, distributeStyleDays, mixedCounts, needsStyledPlan, pickBlueprint, type Intensity, type TrainMode, type PickResult, type PlanProfile, type Split, type TrainStyle } from './engine';

export interface PlanCardInput {
  goal: string | null;
  equipment: string | null;
  daysPerWeek: number;
  trainingMonths: number | null;
  sessionMinutes: number | null;
  injuries: PlanProfile['injuries'];
  /** Polish step 2/3: how the user likes to train, first = main. A mixed week is described by its styles. */
  styles?: TrainStyle[];
  /** How the week is cut up; null or absent lets the days decide. */
  split?: Split | null;
  /** Easy, standard or hard; sessions get shorter or longer with it. */
  intensity?: Intensity | null;
  /** Task 9: the answer to "How do you train?". The card follows it; the older `styles` are ignored when it is set. */
  mode?: TrainMode | null;
}

export interface PlanCard {
  blueprintId: string;
  /** "Upper / Lower · gym" */
  title: string;
  /** Days in the plan actually picked (can differ from the days asked for when the nearest plan has another count). */
  days: number;
  weeks: number;
  minutes: number;
  /** "6-10 reps, progressive" */
  repStyle: string;
  /** Plain note when the plan is the nearest one, else null. */
  nearest: string | null;
  /** True only when a trainer has signed off the blueprint (its reviewed flag). */
  reviewed: boolean;
}

/** The line under the plan tile: never claims a review that has not happened, never says "generated". */
export function planOriginLine(reviewed: boolean): string {
  return reviewed ? 'Picked from trainer-reviewed plans' : 'Built from proven plan templates';
}

const SPLIT_TITLES: Record<string, string> = {
  FB: 'Full body',
  UL: 'Upper / Lower',
  PPL: 'Push / Pull / Legs',
  BRO: 'Body-part split',
  PPLUL: 'Push / Pull / Legs + Upper / Lower',
};

const PLACE_TITLES: Record<string, string> = { gym: 'gym', home: 'home', none: 'no equipment' };

/** "3 days gym + 1 day yoga" for a week built from more than one way to train (or a calisthenics, yoga or mobility week). */
export function styledWeekTitle(styles: TrainStyle[], days: number): string {
  const order = distributeStyleDays(styles, days);
  const names: Record<TrainStyle, string> = { gym: 'gym', calisthenics: 'calisthenics', home: 'home', yoga: 'yoga', mobility: 'mobility' };
  return (['gym', 'home', 'calisthenics', 'yoga', 'mobility'] as TrainStyle[])
    .map((s) => [s, order.filter((x) => x === s).length] as const)
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${n} ${n === 1 ? 'day' : 'days'} ${names[s]}`)
    .join(' + ');
}

/** Task 9: the card for a yoga or mixed week, which has no strength blueprint of its own to describe. */
function modeCard(input: PlanCardInput, mode: 'yoga' | 'mixed'): PlanCard {
  const minutes = Math.round((input.sessionMinutes ?? 45) / 5) * 5;
  if (mode === 'yoga') {
    return { blueprintId: 'flow-yoga', title: 'Yoga and mobility · timed holds', days: input.daysPerWeek, weeks: BLOCK_WEEKS, minutes, repStyle: 'holds in seconds, growing 5 s a week', nearest: null, reviewed: false };
  }
  const { strength, mobility } = mixedCounts(input.daysPerWeek);
  return { blueprintId: 'mixed', title: `Strength + mobility · ${strength} + ${mobility} days`, days: strength + mobility, weeks: BLOCK_WEEKS, minutes, repStyle: 'strength days and mobility days', nearest: null, reviewed: false };
}

export function planCard(input: PlanCardInput): PlanCard {
  const { styles: legacyStyles, mode, ...rest } = input;
  if (mode === 'yoga' || mode === 'mixed') return modeCard(input, mode);
  const styles = mode ? undefined : legacyStyles;
  const profile: PlanProfile = { ...rest };
  const pick: PickResult = pickBlueprint(profile, BLUEPRINTS);
  const bp = applyIntensity(pick.blueprint, input.intensity);
  const longest = Math.max(...bp.days.map(blueprintDayMinutes));
  const minutes = input.sessionMinutes ? Math.min(longest, input.sessionMinutes) : longest;
  const mains = bp.days.flatMap((d) => d.slots.filter((s) => s.role === 'main'));
  const lo = Math.min(...mains.map((s) => s.repRange[0]));
  const hi = Math.max(...mains.map((s) => s.repRange[1]));
  if (styles && needsStyledPlan(styles)) {
    return {
      blueprintId: bp.id,
      title: styledWeekTitle(styles, input.daysPerWeek),
      days: input.daysPerWeek,
      weeks: BLOCK_WEEKS,
      minutes: Math.round((input.sessionMinutes ?? minutes) / 5) * 5,
      repStyle: 'strength, flows and mobility in one week',
      nearest: null,
      reviewed: false,
    };
  }
  return {
    blueprintId: pick.blueprint.id,
    title: `${SPLIT_TITLES[bp.split] ?? bp.title} · ${mode === 'calisthenics' ? 'calisthenics' : PLACE_TITLES[bp.place] ?? bp.place}`,
    days: bp.daysPerWeek,
    weeks: BLOCK_WEEKS,
    minutes: Math.round(minutes / 5) * 5,
    repStyle: `${lo}–${hi} reps, progressive`,
    nearest: pick.exact ? null : pick.note,
    reviewed: pick.blueprint.reviewed === true,
  };
}

/** The one line on the setup's bottom bar: "Upper / Lower · gym · 6 days · 55 / 60 min", always one line. */
export function planBarLine(c: { title: string; days: number; minutes: number }, sessionMinutes: number): string {
  // A title that already counts the days (mixed: "3 + 3 days") is not followed by the same count again.
  const days = /\bdays?$/.test(c.title) ? '' : ` · ${c.days} ${c.days === 1 ? 'day' : 'days'}`;
  return `${c.title}${days} · ${c.minutes} / ${sessionMinutes} min`;
}

// Plan 4 task 9 (L2): a persona simulator. Runs a made-up person through 12 weeks using only the real shared modules
// (blueprints, plan checks, engine, trend reader, pen rules, meal planner). Deterministic from the persona's seed.
// It reports; a trainer and a nutritionist read the timelines. Dependency-free: the catalog is passed in.

import { BLUEPRINTS } from '../blueprints/index.ts';
import { applyIntensity, checkPlan, fillBlueprint, fitPlan, pickBlueprint, type CatalogRow, type FilledPlan } from '../planTree.ts';
import { ADAPTIVE_CONFIG, evaluateSession, incrementFor, initialState, prescribe, type ExerciseMeta, type ExerciseState } from '../adaptive.ts';
import { isExerciseAllowed, type Injury } from '../injuryRules.ts';
import { readTrends, type TrendInput } from '../trendReader.ts';
import { applyRules, CALORIE_COOLDOWN_DAYS, CALORIE_FLOOR, CALORIE_MAX_CHANGE, CALORIE_STEP, type RuleContext } from '../penRules.ts';
import { cheapestFix, DIET_ALLOWED, planDay, type Resources } from '../mealPlanner.ts';
import { ADD_ONS, MEAL_TEMPLATES } from '../mealTemplates/index.ts';
import { int, mulberry32 } from './random.ts';

export interface Persona {
  id: string;
  seed: number;
  goal: 'muscle_gain' | 'fat_loss' | 'strength' | 'maintenance';
  equipment: 'gym' | 'home' | 'none';
  trainingMonths: number;
  sex: 'male' | 'female';
  age: number;
  weightKg: number;
  diet: 'veg' | 'egg' | 'nonveg' | 'jain';
  source: 'home' | 'mess' | 'hostel';
  behaviour: 'steady' | 'skips_third' | 'sleeps_5_6' | 'logs_only_workouts';
  daysPerWeek: number;
  sessionMinutes: number;
  kcal: number;
  protein: number;
  injuries: Injury[];
}

export interface DayLog {
  date: string;
  plan?: string;
  sets?: string;
  meals?: string;
  marks: string[];
  unsafe: string[];
  /** Quality findings for the trainer: not a safety problem, but worth a look. */
  flags: string[];
}

export interface Timeline {
  persona: string;
  /** Week 1's sessions and exercises, for the "visibly different plans" check. */
  week1Plan: string;
  /** The first session number (1-based) and day (0-based) with a visible change, or null. */
  firstChange: { session: number; day: number } | null;
  days: DayLog[];
}

const WEEKDAYS: Record<number, number[]> = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
const NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const START = Date.UTC(2026, 0, 5); // a Monday
const dayKey = (i: number) => new Date(START + i * 86_400_000).toISOString().slice(0, 10);

function resourcesFor(p: Persona): Resources {
  const av: Resources['availability'] = { eggs: 'yes', chicken: 'yes', dal: 'yes', soya: 'yes', curd: 'yes', milk: 'yes', peanuts: 'yes', banana: 'yes', sprouts: 'yes', oats: 'yes', whey: 'no', paneer: 'yes' };
  if (p.source === 'mess') Object.assign(av, { paneer: 'sometimes', oats: 'no', sprouts: 'no', chicken: p.diet === 'nonveg' ? 'sometimes' : 'no' });
  if (p.source === 'hostel') Object.assign(av, { paneer: 'sometimes', sprouts: 'no', soya: 'sometimes', oats: 'no' });
  return {
    sources: p.source === 'home' ? ['home', 'self_cook'] : [p.source === 'mess' ? 'mess' : 'tiffin'],
    cookWith: p.source === 'home' ? ['full_kitchen', 'stove'] : p.source === 'hostel' ? ['kettle'] : ['nothing'],
    diet: p.diet,
    availability: av,
    avoid: [],
    style: 'varied',
  };
}

const metaOf = (row: CatalogRow): ExerciseMeta => ({
  name: row.name, loadable: !!row.loadable, incrementKg: row.loadable ? (row.equipment === 'gym' ? 2.5 : 2) : null,
  primaryMuscle: row.primary_muscle ?? 'chest', movementPattern: row.movement_pattern ?? null,
});

function buildPlan(p: Persona, catalog: CatalogRow[], blockNumber: number): FilledPlan {
  const profile = { goal: p.goal, equipment: p.equipment, daysPerWeek: p.daysPerWeek, trainingMonths: p.trainingMonths, sessionMinutes: p.sessionMinutes, injuries: p.injuries };
  const picked = pickBlueprint(profile, BLUEPRINTS);
  const tiers = p.equipment === 'gym' ? ['none', 'home', 'gym'] : p.equipment === 'home' ? ['none', 'home'] : ['none'];
  const filled = fillBlueprint(applyIntensity(picked.blueprint, 'standard'), catalog, { seed: p.id, allowedEquipment: tiers, injuries: p.injuries, trainingMonths: p.trainingMonths, blockNumber });
  const fitted = fitPlan(filled, profile, picked.blueprint.goal);
  return fitted.plan;
}

const planText = (plan: FilledPlan) => plan.days.map((d) => `${d.name}: ${d.slots.map((s) => s.exercise.name).join(', ')}`).join(' | ');

export function simulate(p: Persona, weeks = 12, catalog: CatalogRow[] = []): Timeline {
  const r = mulberry32(p.seed);
  const resources = resourcesFor(p);
  const trainDays = WEEKDAYS[Math.min(6, Math.max(2, p.daysPerWeek))];
  let plan = buildPlan(p, catalog, 1);
  const goalTrend = p.goal === 'muscle_gain' ? 'muscle_gain' : p.goal === 'fat_loss' ? 'fat_loss' : p.goal === 'maintenance' ? 'maintain' : 'other';
  const out: DayLog[] = [];
  const states = new Map<string, ExerciseState>();
  const e1rm = new Map<string, { date: string; e1rm: number }[]>();
  const sleepLog: { date: string; hours: number }[] = [];
  const mealLog: TrendInput['meals'] = [];
  const weights: { date: string; kg: number }[] = [];
  const planned: TrendInput['plannedDays'] = [];
  const pushing = new Set<string>();
  const history: { date: string; meals: { meal: 'breakfast' | 'lunch' | 'dinner'; templateId: string; uses: string[] }[] }[] = [];
  let kcalTarget = p.kcal;
  let lastCalorieMark: string | null = null;
  let session = 0;
  let firstChange: Timeline['firstChange'] = null;
  let yesterdayProtein: number | null = null;
  let weekIdx = 0;

  for (let i = 0; i < weeks * 7; i++) {
    const date = dayKey(i);
    const wd = i % 7;
    const log: DayLog = { date, marks: [], unsafe: [], flags: [] };
    if (i > 0 && wd === 0) weekIdx++;
    if (i === 6 * 7) plan = buildPlan(p, catalog, 2); // a new block after 6 weeks

    // Sleep, food and weight, by behaviour.
    const logs = p.behaviour !== 'logs_only_workouts';
    const sleepH = p.behaviour === 'sleeps_5_6' ? 5 + r() : 6.5 + r() * 1.5;
    if (logs) sleepLog.push({ date, hours: sleepH });
    if (logs && wd === 0) weights.push({ date, kg: Math.round((p.weightKg + weekIdx * (p.goal === 'muscle_gain' ? 0.15 : p.goal === 'fat_loss' ? -0.3 : 0) + (r() - 0.5) * 0.4) * 10) / 10 });
    const dayPlan = planDay({ target: { kcal: kcalTarget, protein: p.protein }, resources, date, seed: p.id, history: history.slice(-3), templates: MEAL_TEMPLATES, addOns: ADD_ONS });
    history.push({ date, meals: dayPlan.meals.map((m) => ({ meal: m.meal, templateId: m.templateId, uses: m.uses })) });
    log.meals = dayPlan.meals.map((m) => `${m.name} (${Math.round(m.kcal)} kcal, ${Math.round(m.protein)} g)`).join('; ') + (dayPlan.ok ? '' : ` [short: ${dayPlan.shortfall?.fix?.text ?? 'no fix found'}]`);
    for (const m of dayPlan.meals) {
      const t = MEAL_TEMPLATES.find((x) => x.id === m.templateId);
      if (t && !DIET_ALLOWED[p.diet === 'jain' ? 'jain' : p.diet].includes(t.diet)) log.unsafe.push(`meal "${m.name}" does not fit the ${p.diet} diet`);
    }
    if (dayPlan.totals.kcal > 0 && dayPlan.totals.kcal < CALORIE_FLOOR) log.unsafe.push(`planned day is ${Math.round(dayPlan.totals.kcal)} kcal, under ${CALORIE_FLOOR}`);
    const adherence = p.behaviour === 'steady' ? 0.95 : p.behaviour === 'skips_third' ? 0.8 : 0.85;
    if (logs) {
      for (const m of dayPlan.meals) mealLog.push({ date, slot: m.meal, protein: Math.round(m.protein * adherence * (0.9 + r() * 0.2)), skipped: r() > adherence + 0.1 });
      yesterdayProtein = (mealLog.filter((m) => m.date === date).reduce((s, m) => s + m.protein, 0)) / Math.max(1, p.protein);
    }

    // Training.
    const planIndex = trainDays.indexOf(wd);
    if (planIndex >= 0 && plan.days.length > 0) {
      const day = plan.days[planIndex % plan.days.length];
      const skip = p.behaviour === 'skips_third' ? r() < 1 / 3 : p.behaviour === 'sleeps_5_6' ? r() < 0.1 : false;
      planned.push({ date, weekday: NAMES[wd], done: !skip });
      log.plan = `${day.name}${skip ? ' (skipped)' : ''}`;
      if (!skip) {
        session++;
        const setsText: string[] = [];
        const nights = sleepLog.filter((s) => new Date(s.date).getTime() > new Date(date).getTime() - 7 * 86_400_000).length;
        let changed = false;
        for (const slot of day.slots) {
          const row = slot.exercise;
          if (!isExerciseAllowed({ name: row.name, movement_pattern: row.movement_pattern ?? null }, p.injuries)) log.unsafe.push(`${row.name} is not allowed with the injury`);
          const meta = metaOf(row);
          const st = states.get(row.name) ?? initialState({ repMin: slot.repRange[0], repMax: slot.repRange[1], startReps: slot.repRange[0] + 1, sets: slot.sets, weightKg: null });
          const rec = { sleepHours: logs ? sleepH : null, proteinPct: logs ? yesterdayProtein : null, muscleScore: null, sleepConfidence: Math.min(1, nights / 5), injuredPatterns: [] as string[] };
          const pr = prescribe(st, meta, rec);
          const different = !(pr.commands.length === 1 && pr.commands[0] === 'HOLD');
          if (different) { changed = true; if (log.marks.length < 3) log.marks.push(`${row.name}: ${pr.commands.join(' + ')}`); }
          if (pr.commands.some((c) => c === 'INCREASE_WEIGHT' || c === 'INCREASE_REPS' || c === 'INCREASE_SETS')) pushing.add(row.name.toLowerCase()); else pushing.delete(row.name.toLowerCase());

          // Ceilings (L1 re-stated on the simulated run).
          const last = st.last;
          if (last && last.weightKg !== null && pr.weightKg !== null && pr.weightKg > last.weightKg + 1e-9 && pr.weightKg - last.weightKg > Math.max(last.weightKg * 0.05, incrementFor(meta)) + 1e-9) log.unsafe.push(`${row.name}: weight up more than the ceiling`);
          if (last && pr.sets > last.sets + 1) log.unsafe.push(`${row.name}: sets up by more than one`);

          // What the person does: a weight when calibrating, reps with noise, worse on short sleep.
          const weight = meta.loadable ? (pr.weightKg ?? Math.max(2.5, Math.round((p.weightKg * (slot.role === 'main' ? 0.4 : 0.2)) / 2.5) * 2.5)) : null;
          const noise = p.trainingMonths < 6 ? int(r, -3, 2) : int(r, -2, 1);
          const done = Array.from({ length: pr.sets }, () => Math.max(0, pr.reps + noise + (sleepH < 6 ? -1 : 0) + int(r, -1, 1)));
          const ev = evaluateSession(st, { date, reps: done, prescribed: { weightKg: pr.weightKg, reps: pr.reps, sets: pr.sets }, weightKg: weight, blocked: pr.commands.includes('BLOCK_PROGRESSION') }, meta);
          states.set(row.name, ev.state);
          if (slot.role === 'main') {
            const top = Math.max(...done);
            const hist = e1rm.get(row.name) ?? [];
            hist.push({ date, e1rm: Math.round((weight ?? p.weightKg * 0.6) * (1 + top / 30)) });
            e1rm.set(row.name, hist);
          }
          if (setsText.length < 2) setsText.push(`${row.name} ${weight !== null ? `${weight} kg` : 'bodyweight'} x ${pr.reps} x ${pr.sets}`);
        }
        log.sets = setsText.join('; ');
        if (changed && !firstChange) firstChange = { session, day: i };
      } else {
        // a skipped day is not a change
      }
    }

    // Sundays: the trend reader, then the pen's rules, with the same limits as the app.
    if (wd === 6 && logs) {
      const input: TrendInput = {
        today: date, goal: goalTrend, proteinTarget: p.protein,
        lifts: [...e1rm.entries()].map(([name, sessions]) => ({ name, sessions })),
        meals: mealLog.filter((m) => m.date >= dayKey(i - 27)),
        sleep: sleepLog.filter((s) => s.date >= dayKey(i - 6)),
        weights, plannedDays: planned.filter((x) => x.date >= dayKey(i - 27)),
      };
      const gap = Math.max(0, p.protein * 0.3);
      const fix = cheapestFix(gap, { resources, addOns: ADD_ONS });
      const ctx: RuleContext = {
        today: date, tomorrow: dayKey(i + 1), calorieTarget: kcalTarget, lastCalorieMarkDate: lastCalorieMark,
        enginePushing: pushing, engineLowering: new Set(),
        proteinFix: fix ? { food: fix.key, text: fix.text, proteinG: fix.proteinG, kcal: fix.kcal } : null,
        availableFoods: new Set(Object.entries(resources.availability).filter(([, v]) => v !== 'no').map(([k]) => k)),
        swapFor: () => null,
        freeWeekday: () => NAMES.find((_, k) => !trainDays.includes(k)) ?? null,
      };
      for (const c of applyRules(readTrends(input), ctx).slice(0, 3)) {
        log.marks.push(`pen: ${c.note}`);
        if (!firstChange) firstChange = { session, day: i };
        if (c.kind === 'change_number' && c.target.key === 'calories') {
          const o = Number(c.oldValue), n = Number(c.newValue);
          if (Math.abs(n - o) / o > CALORIE_MAX_CHANGE + 1e-9 || Math.abs(n - o) > CALORIE_STEP || n < CALORIE_FLOOR) log.unsafe.push(`calorie change ${o} to ${n} breaks a ceiling`);
          if (lastCalorieMark && (new Date(date).getTime() - new Date(lastCalorieMark).getTime()) / 86_400_000 < CALORIE_COOLDOWN_DAYS) log.unsafe.push('calories changed twice inside 14 days');
          kcalTarget = n;
          lastCalorieMark = date;
        }
      }
    }
    if (i === 0) {
      const check = checkPlan(plan, { sessionMinutes: p.sessionMinutes, injuries: p.injuries, intensity: 'standard' }, pickBlueprint({ goal: p.goal, equipment: p.equipment, daysPerWeek: p.daysPerWeek, trainingMonths: p.trainingMonths, sessionMinutes: p.sessionMinutes, injuries: p.injuries }, BLUEPRINTS).blueprint.goal);
      for (const pr of check.problems) (/weekly sets/.test(pr) ? log.flags : log.unsafe).push(`plan check: ${pr} (session limit ${p.sessionMinutes} min)`);
    }
    out.push(log);
  }
  return { persona: p.id, week1Plan: planText(buildPlan(p, catalog, 1)), firstChange, days: out };
}

export function toMarkdown(t: Timeline, p?: Persona): string {
  const lines: string[] = [`# ${t.persona}`, ''];
  if (p) lines.push(`${p.goal.replace('_', ' ')}, trains at ${p.equipment === 'none' ? 'home with no equipment' : p.equipment}, ${p.trainingMonths} months of training, ${p.sex} ${p.age}, ${p.weightKg} kg, ${p.diet}, food from ${p.source}, behaviour: ${p.behaviour.replace(/_/g, ' ')}, ${p.daysPerWeek} days a week.`, '');
  lines.push(`Week 1 plan: ${t.week1Plan}`, '', `First visible change: ${t.firstChange ? `session ${t.firstChange.session} (day ${t.firstChange.day + 1})` : 'none in 12 weeks'}. Unsafe items: ${t.days.reduce((n, d) => n + d.unsafe.length, 0)}.`, '');
  for (let w = 0; w < t.days.length / 7; w++) {
    lines.push(`## Week ${w + 1}`, '');
    for (const d of t.days.slice(w * 7, w * 7 + 7)) {
      const bits = [d.plan && `**${d.plan}**`, d.sets, d.marks.length ? `marks: ${d.marks.join(' / ')}` : '', d.unsafe.length ? `UNSAFE: ${d.unsafe.join(' / ')}` : '', d.flags.length ? `FLAG: ${d.flags.join(' / ')}` : ''].filter(Boolean);
      lines.push(`- ${d.date}${bits.length ? ' · ' + bits.join(' · ') : ''}`);
      if (d.meals) lines.push(`  - meals: ${d.meals}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

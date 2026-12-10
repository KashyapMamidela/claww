// NG PHASE 5.2: structured injuries -> the movement patterns to avoid. Replaces the six-regex keyword filter
// (SHIP 10.1). The rules are a conservative, best-effort screen written for the trainer to review, not
// physiotherapy: a "mild" niggle only removes impact work, "moderate" also removes the loaded patterns that
// stress the area most, "severe" removes every pattern that loads it. The app tells the user to see a professional.
// Dependency-free so Vitest and the Edge Function run the same file.

export type InjuryPart = 'knee' | 'lower_back' | 'shoulder' | 'wrist' | 'ankle' | 'hip' | 'elbow' | 'neck' | 'hamstring' | 'chest' | 'upper_back' | 'groin' | 'foot';
export type Severity = 'mild' | 'moderate' | 'severe';

export interface Injury {
  part: InjuryPart;
  severity: Severity;
  /** v2 plan 4: set by "Something hurts": the date (YYYY-MM-DD) this stops counting. Acute pain removes the area's moderate patterns while it lasts. */
  until?: string;
}

export const INJURY_PARTS: { part: InjuryPart; label: string }[] = [
  { part: 'knee', label: 'Knee' },
  { part: 'lower_back', label: 'Lower back' },
  { part: 'shoulder', label: 'Shoulder' },
  { part: 'wrist', label: 'Wrist' },
  { part: 'ankle', label: 'Ankle' },
  { part: 'foot', label: 'Foot' },
  { part: 'hip', label: 'Hip' },
  { part: 'groin', label: 'Groin' },
  { part: 'hamstring', label: 'Hamstring' },
  { part: 'elbow', label: 'Elbow' },
  { part: 'neck', label: 'Neck' },
  { part: 'chest', label: 'Chest' },
  { part: 'upper_back', label: 'Upper back' },
];

export const SEVERITIES: Severity[] = ['mild', 'moderate', 'severe'];

const LOWER = ['squat', 'lunge', 'hinge', 'knee_extension', 'knee_flexion', 'calf_raise'];

/** Patterns to remove at each severity (cumulative: a severe injury also removes the moderate list). Trainer pre-review, Dec 2026 (AI draft, not a sign-off). */
const BY_SEVERITY: Record<InjuryPart, Record<Severity, string[]>> = {
  knee: { mild: [], moderate: ['lunge', 'knee_extension'], severe: LOWER },
  lower_back: { mild: [], moderate: ['hinge', 'back_extension'], severe: ['squat', 'lunge', 'core_flexion', 'core_anti_rotation'] },
  shoulder: { mild: [], moderate: ['vertical_push'], severe: ['horizontal_push', 'vertical_pull'] },
  wrist: { mild: [], moderate: [], severe: ['horizontal_push', 'vertical_push'] },
  ankle: { mild: [], moderate: ['calf_raise', 'lunge'], severe: ['squat', 'hinge', 'knee_extension'] },
  foot: { mild: [], moderate: ['calf_raise', 'lunge'], severe: ['squat', 'hinge', 'knee_extension'] },
  hip: { mild: [], moderate: ['lunge'], severe: ['hinge', 'squat'] },
  groin: { mild: [], moderate: ['lunge'], severe: ['squat', 'hinge'] },
  hamstring: { mild: [], moderate: ['hinge', 'knee_flexion'], severe: ['squat', 'lunge'] },
  elbow: { mild: [], moderate: ['elbow_extension', 'elbow_flexion'], severe: ['horizontal_push', 'horizontal_pull', 'vertical_pull'] },
  neck: { mild: [], moderate: ['vertical_push'], severe: ['vertical_pull', 'squat', 'hinge'] },
  chest: { mild: [], moderate: [], severe: ['horizontal_push', 'vertical_push'] },
  upper_back: { mild: [], moderate: ['horizontal_pull'], severe: ['vertical_pull', 'hinge'] },
};

/** Moves that no movement pattern captures, matched by name (cumulative like the patterns). Impact work is handled by `isImpact`. */
const BY_NAME: Record<InjuryPart, Record<Severity, RegExp | null>> = {
  knee: { mild: null, moderate: /pistol|sissy|shrimp|deep squat|full squat|ass to grass|hack squat/i, severe: null },
  lower_back: { mild: /good morning|jefferson/i, moderate: /sit-?up|russian|v-?up|ab wheel|barbell (back )?squat|bent-?over|pendlay|swing/i, severe: null },
  shoulder: { mild: null, moderate: /\bdips?\b|pike|handstand|upright row|behind|\bfly\b|flye|pullover|muscle-?up|dislocate/i, severe: /dead hang|hanging|\bhang\b/i },
  wrist: { mild: null, moderate: /push-?up|burpee|mountain climber|handstand|crow|front.?rack|chaturanga/i, severe: /barbell curl|carry|\bhang\b|dead hang/i },
  ankle: { mild: null, moderate: /step aerobic/i, severe: null },
  foot: { mild: null, moderate: /step aerobic/i, severe: null },
  hip: { mild: null, moderate: /deep squat|side lunge|cossack|kick/i, severe: null },
  groin: { mild: null, moderate: /side lunge|cossack|sumo|butterfly|frog/i, severe: null },
  hamstring: { mild: null, moderate: /good morning|\bswing\b|split/i, severe: null },
  elbow: { mild: null, moderate: /\bdips?\b|close-?grip|diamond|skull|chin-?up/i, severe: /carry|\bhang\b|dead hang/i },
  neck: { mild: /neck roll|headstand|shoulder stand|plow/i, moderate: /shrug|barbell (back )?squat/i, severe: null },
  chest: { mild: null, moderate: /\bfly\b|flye|\bdips?\b|pec deck/i, severe: null },
  upper_back: { mild: null, moderate: /face pull|reverse fly|shrug/i, severe: null },
};

/** Impact is blocked from mild for these parts, and for every part at severe leg-load level (see avoidsImpactFor). */
const IMPACT_NAME = /jump|hop\b|sprint|running|\brun\b|jog|burpee|bound|skater|plyo|tuck|step aerobic|kickbox|high knee|stair/i;

/** Parts where even a mild injury rules out jumping and other impact work. */
const IMPACT_PARTS: InjuryPart[] = ['knee', 'ankle', 'foot', 'hip', 'groin', 'lower_back'];

const ORDER: Severity[] = ['mild', 'moderate', 'severe'];

export function contraindicatedPatterns(injuries: Injury[]): Set<string> {
  const out = new Set<string>();
  for (const inj of injuries) {
    const rules = BY_SEVERITY[inj.part];
    if (!rules) continue;
    // Acute pain (an entry with an until date) is treated as at least moderate while it lasts.
    const upTo = Math.max(ORDER.indexOf(inj.severity), inj.until ? 1 : 0);
    for (let i = 0; i <= upTo; i++) for (const p of rules[ORDER[i]]) out.add(p);
  }
  return out;
}

/** v2 plan 4: a "Something hurts" entry: mild, for 14 days from `today` (YYYY-MM-DD). */
export function painArea(part: InjuryPart, today: string): Injury {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 14);
  return { part, severity: 'mild', until: d.toISOString().slice(0, 10) };
}

/** Injuries still in force on `today`: an entry with an until date drops the day after it. */
export function activeInjuries(injuries: Injury[], today: string): Injury[] {
  return injuries.filter((i) => !i.until || i.until >= today);
}

/** Every pattern that loads the injured areas (squats included): the ceiling forbids adding load or sets to these. */
export function loadCeilingPatterns(injuries: Injury[]): Set<string> {
  return contraindicatedPatterns(injuries.map((i) => ({ ...i, severity: 'severe' as Severity, until: undefined })));
}

export function avoidsImpact(injuries: Injury[]): boolean {
  return injuries.some((i) => IMPACT_PARTS.includes(i.part));
}

export interface ExerciseLike {
  name: string;
  movement_pattern?: string | null;
  stimulus_type?: string | null;
  /** library.json `impact`: jumping, running, sprints and plyometrics. */
  impact?: boolean | null;
}

export function isImpact(ex: ExerciseLike): boolean {
  return ex.impact === true || ex.stimulus_type === 'plyometric' || IMPACT_NAME.test(ex.name);
}

export function isExerciseAllowed(ex: ExerciseLike, injuries: Injury[]): boolean {
  if (injuries.length === 0) return true;
  if (ex.movement_pattern && contraindicatedPatterns(injuries).has(ex.movement_pattern)) return false;
  if (avoidsImpact(injuries) && isImpact(ex)) return false;
  for (const inj of injuries) {
    const upTo = Math.max(ORDER.indexOf(inj.severity), inj.until ? 1 : 0);
    for (let i = 0; i <= upTo; i++) if (BY_NAME[inj.part]?.[ORDER[i]]?.test(ex.name)) return false;
    // A severe injury to a leg part leaves no standing or loaded lower-body work, whatever the pattern says.
    if (upTo === 2 && ['knee', 'ankle', 'foot', 'hip', 'groin', 'hamstring', 'lower_back'].includes(inj.part) && ex.movement_pattern === 'conditioning') return false;
  }
  return true;
}

/** v2 plan 5b: parts with a severe injury: the app shows SEEK_HELP_LINE for them. */
export const SEEK_HELP_LINE = "With pain this strong, see a physio or doctor first. Today's plan skips this area.";
export function needsProfessional(injuries: Injury[]): InjuryPart[] {
  return injuries.filter((i) => i.severity === 'severe').map((i) => i.part);
}

/** Reads the JSON stored in profiles.injuries; ignores anything malformed. */
export function parseInjuries(value: unknown): Injury[] {
  if (!Array.isArray(value)) return [];
  const out: Injury[] = [];
  for (const v of value) {
    const part = (v as { part?: string })?.part;
    const severity = (v as { severity?: string })?.severity;
    if (INJURY_PARTS.some((p) => p.part === part) && SEVERITIES.includes(severity as Severity)) {
      const until = (v as { until?: unknown }).until;
      if (!out.some((o) => o.part === part)) out.push({ part: part as InjuryPart, severity: severity as Severity, ...(typeof until === 'string' ? { until } : {}) });
    }
  }
  return out;
}

const TEXT_HINTS: { part: InjuryPart; keywords: string[] }[] = [
  { part: 'knee', keywords: ['knee'] },
  { part: 'lower_back', keywords: ['lower back', 'back', 'spine', 'spinal'] },
  { part: 'hamstring', keywords: ['hamstring'] },
  { part: 'groin', keywords: ['groin'] },
  { part: 'chest', keywords: ['chest', 'pec'] },
  { part: 'shoulder', keywords: ['shoulder'] },
  { part: 'wrist', keywords: ['wrist'] },
  { part: 'ankle', keywords: ['ankle'] },
  { part: 'foot', keywords: ['foot', 'feet'] },
  { part: 'hip', keywords: ['hip'] },
  { part: 'elbow', keywords: ['elbow'] },
  { part: 'neck', keywords: ['neck'] },
];

/** Old free-text injuries ("bad knees") become moderate structured ones, so existing users keep their filter. */
export function injuriesFromText(text: string | null | undefined): Injury[] {
  if (!text?.trim()) return [];
  const lowered = text.toLowerCase();
  return TEXT_HINTS.filter((h) => h.keywords.some((k) => lowered.includes(k))).map((h) => ({ part: h.part, severity: 'moderate' as Severity }));
}

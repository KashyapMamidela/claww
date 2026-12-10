// Validates database/exercises/library.json and writes database/seed_exercises_v2.sql (Plan 5, task 2).
//   node database/exercises/build_exercises.mjs        (run from the "claww app" folder)
// Fails with the list of problems and writes nothing if a check fails. The SQL is idempotent: rows are upserted by
// name (today's rows have no slug yet), reviewed_by / reviewed_at are never touched, so a sign-off survives a re-run.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export const LEVELS = ['beginner', 'intermediate', 'advanced'];
export const CLASSES = ['squat', 'hinge', 'push', 'pull', 'core'];
export const EQUIPMENT = ['none', 'dumbbells', 'bands', 'pull_up_bar', 'kettlebell', 'bench', 'barbell', 'machine', 'cable', 'mat'];
export const MODES = ['gym', 'home', 'calisthenics', 'yoga', 'mobility'];
const REQUIRED = ['slug', 'name', 'aliases', 'modes', 'level', 'equipment_list', 'primary_muscle', 'secondary_muscles', 'movement_pattern', 'pattern_class', 'role',
  'stimulus_type', 'loadable', 'impact', 'retired', 'dose_type', 'default_dose', 'joint_load', 'inversion', 'min_age_ok', 'easier', 'harder', 'alternatives', 'contraindications',
  'form_steps', 'common_mistake', 'met_value', 'source', 'source_ref'];
const HOLD_NAME = /\b(plank|wall sit|dead hang|hollow|l-sit)\b|\bhold\b/i;
const INVERSION_NAME = /headstand|plow|shoulder stand|handstand|aerial/i;

/** Coverage cells (spec L3): every mode x level x equipment cell needs 2 exercises per core pattern. */
export const CELLS = {
  'home-none': (e) => e.modes.includes('home') && e.equipment_list.every((q) => ['none', 'mat'].includes(q)),
  'home-dumbbells': (e) => e.modes.includes('home') && e.equipment_list.includes('dumbbells') && e.equipment_list.every((q) => ['dumbbells', 'none', 'mat', 'bench'].includes(q)),
  'home-bands': (e) => e.modes.includes('home') && e.equipment_list.includes('bands') && e.equipment_list.every((q) => ['bands', 'none', 'mat'].includes(q)),
  gym: (e) => e.modes.includes('gym'),
  calisthenics: (e) => e.modes.includes('calisthenics'),
  yoga: (e) => e.modes.includes('yoga'),
  mobility: (e) => e.modes.includes('mobility'),
};

export function coverageGaps(lib, min = 2) {
  const gaps = [];
  const live = lib.filter((e) => !e.retired);
  for (const [cell, inCell] of Object.entries(CELLS)) {
    for (const level of LEVELS) {
      // Yoga and mobility moves are not strength patterns (a stretch never fills a squat, hinge, push or pull slot), so their cells need `min` per level.
      if (cell === 'yoga' || cell === 'mobility') {
        const n = live.filter((e) => inCell(e) && e.level === level).length;
        if (n < min) gaps.push({ cell, level, pattern: 'any', count: n });
        continue;
      }
      for (const cls of CLASSES) {
        const n = live.filter((e) => inCell(e) && e.level === level && e.pattern_class === cls).length;
        if (n < min) gaps.push({ cell, level, pattern: cls, count: n });
      }
    }
  }
  return gaps;
}

function hasCycle(lib, key) {
  const next = new Map(lib.map((e) => [e.slug, e[key]]));
  for (const start of next.keys()) {
    const seen = new Set();
    for (let s = start; s; s = next.get(s)) { if (seen.has(s)) return start; seen.add(s); }
  }
  return null;
}

export function validateLibrary(lib) {
  const problems = [];
  const slugs = new Set();
  const norm = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const seenNames = new Map();
  const seenSteps = new Map();
  for (const e of lib) {
    if (e.retired) continue;
    for (const n of [e.name, ...(e.aliases ?? [])].map(norm)) {
      if (seenNames.has(n) && seenNames.get(n) !== e.slug) problems.push(`${e.slug}: name or alias "${n}" is also used by ${seenNames.get(n)}`);
      seenNames.set(n, e.slug);
    }
    const key = JSON.stringify(e.form_steps);
    if (seenSteps.has(key)) problems.push(`${e.slug}: identical form_steps to ${seenSteps.get(key)}`);
    seenSteps.set(key, e.slug);
    if (e.pattern_class === 'mobility' && e.role === 'main') problems.push(`${e.slug}: a mobility move cannot be a main`);
  }
  for (const e of lib) {
    const id = e.slug ?? e.name ?? '?';
    for (const k of REQUIRED) if (!(k in e) || e[k] === undefined) problems.push(`${id}: missing ${k}`);
    if (slugs.has(e.slug)) problems.push(`${id}: duplicate slug`);
    slugs.add(e.slug);
    if (!LEVELS.includes(e.level)) problems.push(`${id}: bad level ${e.level}`);
    if (!['reps', 'seconds', 'distance'].includes(e.dose_type)) problems.push(`${id}: bad dose_type ${e.dose_type}`);
    if (!Array.isArray(e.modes) || e.modes.length === 0 || e.modes.some((m) => !MODES.includes(m))) problems.push(`${id}: bad modes`);
    if (!Array.isArray(e.equipment_list) || e.equipment_list.length === 0 || e.equipment_list.some((q) => !EQUIPMENT.includes(q))) problems.push(`${id}: bad equipment_list`);
    if (!Array.isArray(e.form_steps) || e.form_steps.length !== 3) problems.push(`${id}: form_steps must have 3 steps`);
    if (!CLASSES.concat(['cardio', 'other', 'mobility']).includes(e.pattern_class)) problems.push(`${id}: bad pattern_class`);
    if ((HOLD_NAME.test(e.name) || e.modes.includes('yoga')) && e.dose_type !== 'seconds') problems.push(`${id}: a hold must be dose_type seconds (R3)`);
    if (INVERSION_NAME.test(e.name) && !e.inversion) problems.push(`${id}: inversion must be true`);
    const d = e.default_dose ?? {};
    if (e.dose_type === 'seconds' && !(d.seconds > 0)) problems.push(`${id}: default_dose needs seconds`);
    if (e.dose_type === 'reps' && !d.reps) problems.push(`${id}: default_dose needs reps`);
    if (e.dose_type === 'distance' && !(d.distance_m > 0)) problems.push(`${id}: default_dose needs distance_m`);
  }
  const have = new Set(lib.map((e) => e.slug));
  for (const e of lib) {
    for (const k of ['easier', 'harder']) if (e[k] && !have.has(e[k])) problems.push(`${e.slug}: ${k} -> unknown slug ${e[k]}`);
    for (const a of e.alternatives ?? []) if (!have.has(a)) problems.push(`${e.slug}: alternative -> unknown slug ${a}`);
  }
  for (const k of ['easier', 'harder']) { const c = hasCycle(lib, k); if (c) problems.push(`${c}: ${k} chain has a cycle`); }
  return problems;
}

// ---- SQL ----------------------------------------------------------------------------------------------------------
const tierOf = (eq) => (eq.some((q) => ['machine', 'cable', 'barbell'].includes(q)) ? 'gym' : eq.some((q) => ['dumbbells', 'bands', 'kettlebell', 'bench'].includes(q)) ? 'home' : 'none');
const modalityOf = (e) => (e.modes.includes('yoga') ? 'yoga' : e.modes.includes('mobility') ? 'mobility' : e.stimulus_type === 'conditioning' ? 'cardio' : 'strength');

export function buildSql(lib) {
  const sorted = [...lib].sort((a, b) => a.slug.localeCompare(b.slug));
  const rows = sorted.map((e) => ({
    name: e.name, slug: e.slug, modality: modalityOf(e), muscle_group: e.primary_muscle, equipment: tierOf(e.equipment_list), met_value: e.met_value,
    aliases: e.aliases, level: e.level, modes: e.modes, equipment_list: e.equipment_list, dose_type: e.dose_type, default_dose: e.default_dose,
    joint_load: e.joint_load, inversion: e.inversion, min_age_ok: e.min_age_ok, alternatives: e.alternatives, contraindications: e.contraindications,
    primary_muscle: e.primary_muscle, secondary_muscles: e.secondary_muscles, movement_pattern: e.movement_pattern, role: e.role, loadable: e.loadable,
    stimulus_type: e.stimulus_type, impact: e.impact, retired: e.retired, form_steps: e.form_steps, common_mistake: e.common_mistake, source: e.source, source_ref: e.source_ref,
  }));
  const variations = sorted.filter((e) => e.easier || e.harder).map((e) => ({ slug: e.slug, easier: e.easier, harder: e.harder }));
  const muscles = sorted.flatMap((e) => [{ slug: e.slug, muscle: e.primary_muscle, role: 'primary' }, ...e.secondary_muscles.filter((m) => m !== e.primary_muscle).map((m) => ({ slug: e.slug, muscle: m, role: 'secondary' }))]);
  const arr = (c) => `ARRAY(SELECT jsonb_array_elements_text(r.${c}))`;
  const cols = ['slug', 'modality', 'muscle_group', 'equipment', 'met_value', 'aliases', 'level', 'modes', 'equipment_list', 'dose_type', 'default_dose', 'joint_load', 'inversion',
    'min_age_ok', 'alternatives', 'contraindications', 'primary_muscle', 'secondary_muscles', 'movement_pattern', 'role', 'loadable', 'stimulus_type', 'impact', 'retired', 'form_steps',
    'common_mistake', 'source', 'source_ref'];
  const ARR = new Set(['aliases', 'modes', 'equipment_list', 'alternatives', 'contraindications', 'secondary_muscles', 'form_steps']);
  const select = ['r.name', ...cols.map((c) => (ARR.has(c) ? arr(c) : `r.${c}`))].join(', ');
  const defs = 'name text, slug text, modality text, muscle_group text, equipment text, met_value numeric, aliases jsonb, level text, modes jsonb, equipment_list jsonb, dose_type text, default_dose jsonb, joint_load jsonb, inversion boolean, min_age_ok int, alternatives jsonb, contraindications jsonb, primary_muscle text, secondary_muscles jsonb, movement_pattern text, role text, loadable boolean, stimulus_type text, impact boolean, retired boolean, form_steps jsonb, common_mistake text, source text, source_ref text';
  const sets = cols.map((c) => `${c} = EXCLUDED.${c}`).join(',\n  ');
  const j = (v) => JSON.stringify(v);
  return `-- Exercise library v2: ${lib.length} exercises. GENERATED by database/exercises/build_exercises.mjs from database/exercises/library.json; edit the JSON, not this file.
-- NEEDS REVIEW by the trainer: level, joint_load, min_age_ok, contraindications and form text are drafted, not reviewed.
-- Run after the plan 5 schema block (docs/v2-pending-5.sql). Idempotent. reviewed_by / reviewed_at are never touched.
INSERT INTO exercises (name, ${cols.join(', ')})
SELECT ${select}
FROM jsonb_to_recordset($lib$${j(rows)}$lib$::jsonb) AS r(${defs})
ON CONFLICT (name) DO UPDATE SET
  ${sets};

UPDATE exercises e SET
  easier_variation_id = (SELECT id FROM exercises WHERE slug = v.easier),
  harder_variation_id = (SELECT id FROM exercises WHERE slug = v.harder)
FROM jsonb_to_recordset($lib$${j(variations)}$lib$::jsonb) AS v(slug text, easier text, harder text)
WHERE e.slug = v.slug;

INSERT INTO exercise_muscles (exercise_id, muscle, role)
SELECT e.id, m.muscle, m.role
FROM jsonb_to_recordset($lib$${j(muscles)}$lib$::jsonb) AS m(slug text, muscle text, role text)
JOIN exercises e ON e.slug = m.slug
ON CONFLICT (exercise_id, muscle) DO UPDATE SET role = EXCLUDED.role;
`;
}

export function loadLibrary(dir = here) {
  return JSON.parse(readFileSync(join(dir, 'library.json'), 'utf8'));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const lib = loadLibrary();
  const problems = validateLibrary(lib);
  const gaps = coverageGaps(lib);
  if (problems.length) {
    for (const p of problems) console.error('PROBLEM', p);
    for (const g of gaps) console.error(`GAP ${g.cell} ${g.level} ${g.pattern}: ${g.count}`);
    process.exit(1);
  }
  writeFileSync(join(here, '..', 'seed_exercises_v2.sql'), buildSql(lib));
  for (const g of gaps) console.warn(`GAP ${g.cell} ${g.level} ${g.pattern}: ${g.count}`);
  console.log(`${lib.length} exercises, 0 problems, ${gaps.length} gaps -> database/seed_exercises_v2.sql`);
}

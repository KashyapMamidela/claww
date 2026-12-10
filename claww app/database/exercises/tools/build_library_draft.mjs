// One-off DRAFT generator for database/exercises/library.json (Plan 5, task 2).
// Merges today's catalog rows (seeds + form guides) with the exercise NAMES from the owner's master PDF
// (raw/master_243.json), drafts every field from name and equipment by rule, and adds EXTRAS that fill coverage gaps.
// Everything drafted here is UNREVIEWED: nothing sets reviewed_by. After the first run library.json is the source of
// truth and is edited by hand; re-running this script overwrites it, so only run it to start over.
//   node database/exercises/tools/build_library_draft.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXTRAS } from './library_extras.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const db = join(here, '..', '..');
const read = (f) => readFileSync(join(db, f), 'utf8');
const slugOf = (n) => n.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const norm = (n) => n.toLowerCase().replace(/['’]/g, '').replace(/\b(pose|stretch|exercise)\b/g, '').replace(/[^a-z0-9]/g, '');

// ---- 1. today's catalog -------------------------------------------------------------------------------------------
const rows = new Map();
const rowRe = /^\s*\('((?:[^']|'')*)',\s*'(strength|cardio|mobility|yoga)',\s*'(\w+)',\s*'(\w+)',\s*([\d.]+)\)/gm;
for (const f of ['seed_exercises.sql', 'seed_calisthenics.sql']) {
  for (const m of read(f).matchAll(rowRe)) {
    const name = m[1].replace(/''/g, "'");
    rows.set(norm(name), { name, modality: m[2], group: m[3], tier: m[4], met: Number(m[5]), source: 'catalog_v1', source_ref: null });
  }
}
const meta = new Map();
const metaRe = /\('((?:[^']|'')*)',\s*'(\w+)',\s*ARRAY\[([^\]]*)\]::text\[\],\s*'(\w+)',\s*'(main|accessory)',\s*(?:(TRUE|FALSE),\s*)?'(\w+)'/g;
for (const f of ['seed_exercise_metadata.sql', 'seed_calisthenics.sql']) {
  for (const m of read(f).matchAll(metaRe)) {
    const sec = (m[3].match(/'([^']+)'/g) || []).map((s) => s.slice(1, -1));
    meta.set(norm(m[1].replace(/''/g, "'")), { primary: m[2], secondary: sec, pattern: m[4], role: m[5], loadable: m[6] === 'TRUE', stimulus: m[7] });
  }
}
const prog = new Map();
const tail = read('seed_exercise_metadata.sql').split('FROM (VALUES').pop();
for (const m of tail.matchAll(/\('([^']+)',\s*(NULL|'[^']+'),\s*(NULL|'[^']+')\)/g)) {
  prog.set(norm(m[1]), { harder: m[2] === 'NULL' ? null : m[2].slice(1, -1), easier: m[3] === 'NULL' ? null : m[3].slice(1, -1) });
}
const guides = new Map();
for (const f of ['strength', 'cardio', 'mobility', 'yoga']) {
  for (const [k, v] of Object.entries(JSON.parse(read(`form_guides/${f}.json`)))) guides.set(norm(k), v);
}
for (const m of read('seed_calisthenics.sql').matchAll(/\('((?:[^']|'')*)',\s*'\w+',\s*ARRAY\[[^\]]*\]::text\[\],\s*'\w+',\s*'\w+',\s*'\w+',\s*\n\s*ARRAY\[((?:[^\]]|\](?!::))*)\]::text\[\],\s*\n\s*'((?:[^']|'')*)'\)/g)) {
  const steps = (m[2].match(/'((?:[^']|'')*)'/g) || []).map((s) => s.slice(1, -1).replace(/''/g, "'"));
  guides.set(norm(m[1]), { steps, mistake: m[3].replace(/''/g, "'") });
}

// ---- 2. names from the master PDF ---------------------------------------------------------------------------------
const DROP = /^(Anterior deltoid|Lateral deltoid|Traps \/|Posterior deltoid|Long \/|Flexors \/|Front thigh|Back thigh|Gluteus|Inner \/|Gastrocnemius|Rectus abdominis|Obliques|Neck |Iliopsoas|Scapular protraction|Cardiovascular|Mobility \/|Entity|Muscle|MovementPattern|MediaAsset|Recommended|s Assign|search quality|resistance\)|Chin tuck$)/;
const PDF_ALIAS = {
  'flat barbell bench press': 'Bench Press', 'incline barbell bench press': 'Incline Bench Press', 'barbell back squat': 'Barbell Back Squat',
  'front squat': 'Barbell Front Squat', 'standard push-up': 'Push-Up', 'goblet squat': 'Dumbbell Goblet Squat',
  'lat pulldown (wide or medium grip)': 'Lat Pulldown', 'seated cable row': 'Cable Row', 'bent-over barbell row': 'Bent-Over Row',
  'standing barbell overhead press': 'Overhead Press', 'seated dumbbell shoulder press': 'Dumbbell Shoulder Press',
  'walking lunge': 'Bodyweight Lunge', 'single-arm dumbbell row': 'Dumbbell Bent-Over Row',
  'leg extension': 'Leg Extension Machine', 'seated leg curl': 'Leg Curl Machine', 'lying leg curl': 'Leg Curl Machine', 'standing calf raise': 'Calf Raise',
  'cat-cow': 'Cat-Cow Stretch', "child's pose": 'Child', 'downward-facing dog': 'Downward Dog Flow', 'stationary cycling': 'Stationary Bike',
  'battle ropes intervals': 'Battle Ropes', 'treadmill walking': 'Treadmill Walk', 'burpee': 'Burpee Cardio Circuit', 'jump rope basic bounce': 'Jump Rope',
  'elliptical trainer': 'Elliptical Machine', 'air bike intervals': 'Assault Bike', 'outdoor running': 'Running', 'outdoor cycling': 'Cycling',
  'swimming freestyle': 'Swimming Laps', 'pigeon pose': 'Pigeon Pose Hold', 'thoracic extension over foam roller': 'Foam Roller Thoracic Extension',
  'standing quadriceps stretch': 'Quad Stretch', 'kneeling hip flexor stretch': 'Hip Flexor Stretch', 'calf wall stretch': 'Calf Stretch',
  'hamstring supine strap stretch': 'Yoga Strap Hamstring Stretch', 'foam roll upper back': 'Foam Roller Thoracic Extension',
  'machine shoulder press': 'Seated Shoulder Press Machine', 'chest dip (forward lean)': 'Bodyweight Dip', 'assisted dip': 'Bodyweight Dip',
  'bench dip': 'Bench Dip', "farmer's carry": "Farmer's Walk", 'standing barbell curl': 'Barbell Curl', 'low-impact step aerobics': 'Step Aerobics',
  'dumbbell romanian deadlift': 'Dumbbell Romanian Deadlift', 'single-leg glute bridge': 'Single-Leg Glute Bridge', 'sprint intervals': 'Sprint Intervals',
};
const pdfNames = JSON.parse(read('exercises/raw/master_243.json')).map((r) => r.name).filter((n) => !DROP.test(n) && !/^s /.test(n) && n !== 'resistance)');

// ---- 3. drafting rules --------------------------------------------------------------------------------------------
const draftEquip = (name, tier, modality) => {
  const n = name.toLowerCase(); const e = new Set();
  if (/dumbbell|renegade|goblet|arnold|pullover|suitcase/.test(n)) e.add('dumbbells');
  if (/\bband\b|bands|banded|resistance band|pull-apart/.test(n)) e.add('bands');
  if (/kettlebell/.test(n)) e.add('kettlebell');
  if (/pull-up|chin-up|hanging|inverted row|muscle-up|toes-to-bar|negative pull|dead hang/.test(n) && !/band-assisted|assisted pull-up/.test(n)) e.add('pull_up_bar');
  if (/\bbench\b|incline|decline|preacher|step-up|box jump/.test(n) && !/push-up|machine|smith|cable|\bcurl\b.*machine/.test(n)) e.add('bench');
  if (/barbell|deadlift|overhead press|bent-over row|pendlay|ez-bar|t-bar|landmine|back squat|front squat|hip thrust|good morning/.test(n) && !/dumbbell|kettlebell|machine|smith/.test(n)) e.add('barbell');
  if (/\bmachine\b|leg press|pec deck|hack squat|smith|assisted|treadmill|elliptical|rowing|stair climber|spin bike|assault bike|stationary|ski erg|versaclimber|sled|cycling|reverse pec|leg curl|leg extension|glute-ham|roman chair/.test(n)) e.add('machine');
  if (/cable|pulldown|pushdown|face pull|pull-through|wood chop|pallof/.test(n)) e.add('cable');
  if (/foam|roller|lacrosse|massage ball|bolster|block|strap|pool|swimming|battle rope/.test(n)) e.add('mat');
  if (modality === 'yoga' || modality === 'mobility') e.add('mat');
  if (e.size === 0) e.add(tier === 'gym' ? 'machine' : 'none');
  return [...e];
};
const HOLD = /\b(plank|hold|wall sit|dead hang|l-sit|hollow|pose|stretch|child|corpse|legs-up|restorative|dolphin|sphinx|cobra|foam roll|release|rolling|deep squat hold|reclined|happy baby|tree|boat|crow|bow|fish|locust|camel|eagle|chair|triangle|half moon|reverse warrior|extended side|figure-four|butterfly|groin|piriformis|it band|couch|frog|90\/90|flow|sequence|breathing|support|assisted stretch|dislocates)\b/i;
const doseOf = (name, modality) => {
  if (modality === 'cardio') {
    if (/intervals|sprint|shuttle|jump|jacks|high knees|butt kicks|skater|broad|tuck|shadow|burpee|battle|dance|aerobics|kickbox|circuit|bounds|agility|mountain|bag rounds|sled|assault|ski|versaclimber|stair|elliptical|spin|stationary|fartlek|hill/i.test(name)) return 'seconds';
    return 'distance';
  }
  if (modality === 'yoga') return 'seconds';
  if (modality === 'mobility') return /circles|swings|rolls|inchworm|walking|spiderman|cossack|scorpion|windmill|world|cat-cow|rotation|drill|mobilization|CARs|slides|thread|open book|rock-back|dislocates/i.test(name) && !/hold|stretch$/i.test(name) ? 'reps' : 'seconds';
  if (/\b(carry|walk)\b/i.test(name)) return 'distance';
  return HOLD.test(name) && !/bird dog|reverse|squat$|lunge|raise|push-up|row|curl/i.test(name) ? 'seconds' : 'reps';
};
const classOf = (pattern, name, modality) => {
  const n = name.toLowerCase();
  if (modality === 'cardio') return 'cardio';
  if (modality === 'mobility') {
    if (/squat|hip flexor|lunge|quad|spiderman|cossack|ankle|calf|90\/90|groin|deep|adductor/.test(n)) return 'squat';
    if (/hamstring|forward fold|glute|piriformis|figure-four|windmill|seated forward|lacrosse|hip opener|it band|inchworm|butterfly/.test(n)) return 'hinge';
    if (/shoulder|chest|wrist|arm circles|dislocate|scorpion|thoracic extension|cat-cow|push/.test(n)) return 'push';
    if (/lat |neck|thoracic|rotation|reach|thread|open book|spine|band-assisted|row|pull|massage|foam|side bend|leg swings|hip circles|walking/.test(n)) return 'pull';
    return 'core';
  }
  if (modality === 'yoga') {
    if (/chair|squat|goddess|garland|horse|eagle|warrior|lunge|crescent/.test(n)) return 'squat';
    if (/fold|triangle|half moon|standing split|pyramid|bridge|pigeon|happy baby|child|legs-up|sun salutation|restorative|bolster/.test(n)) return 'hinge';
    if (/plank|dog|dolphin|cobra|sphinx|crow|handstand|aerial|chaturanga|updog|extended side|cat-cow/.test(n)) return 'push';
    if (/bow|locust|camel|fish|strap|block|wall|stand|plow|reclined|hot yoga|shoulder/.test(n)) return 'pull';
    return 'core';
  }
  if (/^(squat|lunge|knee_extension)$/.test(pattern)) return 'squat';
  if (/^(hinge|back_extension|knee_flexion)$/.test(pattern)) return 'hinge';
  if (/^(horizontal_push|vertical_push|elbow_extension|shoulder_abduction)$/.test(pattern)) return 'push';
  if (/^(horizontal_pull|vertical_pull|elbow_flexion)$/.test(pattern)) return 'pull';
  if (/^core/.test(pattern)) return 'core';
  return 'other';
};
const patternOf = (n) => {
  n = n.toLowerCase();
  if (/leg curl|nordic|hamstring curl/.test(n)) return 'knee_flexion';
  if (/leg extension|sissy/.test(n)) return 'knee_extension';
  if (/calf raise|tibialis/.test(n)) return 'calf_raise';
  if (/lunge|split squat|step-up|cossack|side lunge/.test(n)) return 'lunge';
  if (/squat|leg press|hack|wall sit|cyclist/.test(n)) return 'squat';
  if (/deadlift|hip thrust|glute bridge|pull-through|good morning|kickback|abduction|adduction|glute-ham|swing|clean|snatch/.test(n) && !/triceps/.test(n)) return 'hinge';
  if (/back extension|roman chair|cobra hold|bird dog|superman/.test(n)) return 'back_extension';
  if (/pulldown|pull-up|chin-up|pullover/.test(n)) return 'vertical_pull';
  if (/row|shrug|face pull|reverse fly|reverse pec|pull-apart|prone [yt]|meadows|y raise|t raise/.test(n)) return 'horizontal_pull';
  if (/lateral raise|front raise|scaption|external rotation/.test(n)) return 'shoulder_abduction';
  if (/shoulder press|overhead press|arnold|pike|handstand|landmine press|z press/.test(n)) return 'vertical_push';
  if (/pushdown|triceps extension|skull|tate|close-grip|tricep/.test(n)) return 'elbow_extension';
  if (/curl/.test(n)) return 'elbow_flexion';
  if (/bench|push-up|press|fly|dip|pec deck|squeeze/.test(n)) return 'horizontal_push';
  if (/side plank|pallof|suitcase|copenhagen/.test(n)) return 'core_anti_lateral';
  if (/plank|dead bug|rollout|hollow|carry|walk/.test(n)) return 'core_anti_extension';
  if (/twist|chop|rotation/.test(n)) return 'core_anti_rotation';
  return 'core_flexion';
};
const muscleOf = (n, pattern) => {
  n = n.toLowerCase();
  if (/calf|tibialis/.test(n)) return 'calves';
  if (/wrist|forearm|grip|pinch|roller|farmer|carry/.test(n)) return 'biceps';
  if (/neck|chin tuck/.test(n)) return 'shoulders';
  if (/glute|hip thrust|kickback|abduction|clamshell|donkey|bridge|pull-through|adduction/.test(n)) return 'glutes';
  if (/hamstring|leg curl|nordic|romanian|stiff-leg|good morning|glute-ham|deadlift/.test(n)) return 'hamstrings';
  if (/squat|lunge|leg press|leg extension|step-up|wall sit|hack|sissy|cyclist/.test(n)) return 'quads';
  if (/triceps|pushdown|skull|tate|close-grip|dip|diamond/.test(n)) return 'triceps';
  if (/curl|preacher|biceps/.test(n)) return 'biceps';
  if (/chest|bench|fly|push-up|pec deck|squeeze|pullover/.test(n) && !/reverse/.test(n)) return 'chest';
  if (/lateral|front raise|shoulder|overhead|arnold|reverse fly|face pull|scaption|rotation|pike|reverse pec|prone [yt]|pull-apart/.test(n)) return 'shoulders';
  if (/row|pulldown|pull-up|chin-up|shrug|back|superman|bird dog|cobra|meadows/.test(n)) return 'back';
  return 'core';
};
const levelOf = (name, equip, modality) => {
  const n = name.toLowerCase();
  if (/pistol|shrimp|archer|planche|handstand|l-sit|nordic|muscle-up|dragon|one-arm|snatch|clean|turkish|double-under|crow|plow|shoulder stand|standing split|aerial|revolved|dolphin|ab wheel|rollout|hanging leg|toes|windmill|sissy|front squat|deficit|zercher|dip|weighted/.test(n)) return 'advanced';
  if (modality === 'yoga') return /warrior|triangle|half moon|eagle|boat|bow|camel|locust|extended side|reverse warrior|high lunge|bridge|fish|hot yoga|block|strap|sun salutation|pigeon|wide-legged|standing forward/.test(n) ? 'intermediate' : 'beginner';
  if (modality === 'mobility') return /scorpion|windmill|deep squat|spiderman|world|cossack|90\/90|inchworm|dislocates|cars/.test(n) ? 'intermediate' : 'beginner';
  if (modality === 'cardio') return /sprint|hill|box jump|tuck|double|battle|versaclimber|assault|ski|sled|burpee|kickbox|fartlek|shuttle|skater|bounds|spin/.test(n) ? 'intermediate' : 'beginner';
  if (/deadlift|bench press|overhead press|bent-over row|pendlay|t-bar|hip thrust|hack|good morning|bulgarian|pull-up|chin-up|decline push|diamond|renegade|swing|stiff|walking lunge|close-grip|skull|meadows|cossack|single-leg|negative|v-up/.test(n) || equip.includes('barbell')) return 'intermediate';
  return 'beginner';
};
const jointOf = (name, pattern, equip, modality) => {
  const n = name.toLowerCase(); const j = {};
  const jump = /jump|bound|sprint|burpee|skater|tuck|plyo|hop|box|high knees|butt kicks|jacks|skipping|double-under|agility|shuttle|battle|dance|step aerobics|kickbox/.test(n);
  if (/^(squat|lunge|knee_extension)$/.test(pattern)) {
    j.knee = /pistol|shrimp|sissy|deep|bulgarian|cossack|hack|front squat|barbell|jump/.test(n) ? 'high' : 'moderate';
    j.spine = /barbell|front squat/.test(n) ? 'high' : equip.includes('dumbbells') ? 'moderate' : 'low';
    j.hip = 'moderate';
  }
  if (pattern === 'knee_flexion') j.knee = /nordic|glute-ham/.test(n) ? 'high' : 'moderate';
  if (pattern === 'hinge' || pattern === 'back_extension') {
    j.spine = /bird dog|bridge|thrust|kickback|abduction|adduction|pull-through/.test(n) ? 'low' : /barbell|deadlift|good morning|swing|stiff|clean|snatch/.test(n) && !/dumbbell/.test(n) ? 'high' : 'moderate';
    j.hip = 'moderate';
  }
  if (modality === 'strength') {
    if (/(push|press|dip|fly|pec deck|pike|handstand|planche|raise|rotation|scaption)/.test(pattern + ' ' + n)) {
      j.shoulder = /overhead|shoulder press|arnold|pike|handstand|planche|dip|archer|upright/.test(n) ? 'high' : /lateral|front raise|face pull/.test(n) ? 'low' : 'moderate';
      if (/dip|skull|tate|pushdown|triceps extension|close-grip|diamond|pike/.test(n)) j.elbow = /skull|tate|dip|diamond/.test(n) ? 'high' : 'moderate';
      if (/push-up|plank|handstand|planche|archer/.test(n)) j.wrist = /handstand|planche|archer|pseudo/.test(n) ? 'high' : 'low';
    }
    if (/(pull|row|shrug|face pull|reverse)/.test(pattern + ' ' + n)) {
      j.shoulder = /pull-up|chin-up|muscle-up|hang|negative/.test(n) ? 'moderate' : 'low';
      if (/pull-up|chin-up|negative|hang/.test(n)) j.elbow = 'moderate';
      if (pattern === 'horizontal_pull' || pattern === 'vertical_pull') j.spine = /bent-over|pendlay|t-bar|barbell/.test(n) ? 'moderate' : 'low';
    }
    if (pattern === 'elbow_flexion') j.elbow = 'low';
  }
  if (pattern.startsWith('core')) {
    j.spine = /plank|hollow|dead bug|pallof|carry|side|walk/.test(n) ? 'low' : /rollout|hanging leg|toes|v-up|russian/.test(n) ? 'high' : /crunch|sit-up|raise|twist|chop/.test(n) ? 'moderate' : 'low';
    if (/plank/.test(n)) { j.shoulder = 'low'; j.wrist = 'low'; }
  }
  if (/hanging|dead hang/.test(n)) j.shoulder = 'moderate';
  if (jump) { j.knee = 'high'; j.ankle = 'high'; j.hip = 'moderate'; }
  else if (/running|sprint|jogging|stair|hill/.test(n)) { j.knee = 'moderate'; j.ankle = 'moderate'; }
  else if (modality === 'cardio') j.knee = 'low';
  if (modality === 'yoga') {
    if (/pigeon|hero|deep|frog|garland|lotus/.test(n)) j.knee = 'high';
    else if (/camel|bow|crow|eagle|goddess|half moon|revolved|extended side|triangle|warrior|lunge|chair/.test(n)) j.knee = 'moderate';
    if (/plow|shoulder stand|headstand|aerial|wheel/.test(n)) { j.spine = 'high'; j.neck = 'high'; }
    else if (/dolphin|crow|plank|dog|cobra|sphinx|chaturanga|bow|camel|fish|locust|forward fold|split|pyramid/.test(n)) j.spine = 'moderate';
    if (/crow|dolphin|plank|dog|handstand|chaturanga|sun salutation|warrior sequence/.test(n)) { j.shoulder = /crow|handstand/.test(n) ? 'high' : 'moderate'; j.wrist = /crow|handstand|chaturanga/.test(n) ? 'high' : 'moderate'; }
  }
  if (modality === 'mobility') {
    if (/deep squat|cossack|couch|frog/.test(n)) j.knee = 'moderate';
    if (/neck/.test(n)) j.neck = 'moderate';
    if (/shoulder|dislocate|cars/.test(n)) j.shoulder = 'moderate';
    if (/wrist/.test(n)) j.wrist = 'low';
  }
  return j;
};
const FORM = {
  squat: ['Stand tall with your feet about shoulder width apart, chest up and core braced.', 'Bend your knees and hips together, keeping your knees in line with your toes and your heels down.', 'Drive through your whole foot to stand back up, squeezing your glutes at the top.'],
  hinge: ['Stand with your feet hip width apart and a soft bend in your knees, spine long.', 'Push your hips back as you lean forward, keeping your back flat and the weight close to your body.', 'Squeeze your glutes to bring your hips forward and stand tall, without leaning back.'],
  push: ['Set up with your shoulders down and back and your core braced.', 'Lower under control until you feel a good stretch, keeping your elbows at a comfortable angle.', 'Press away until your arms are straight, without shrugging your shoulders.'],
  pull: ['Set your shoulders down and back and brace your core before you start.', 'Pull by driving your elbows toward your hips, not by shrugging or leaning back.', 'Return slowly to the start with full control and repeat.'],
  core: ['Brace your stomach as if getting ready for a light tap, and keep your ribs down.', 'Move slowly with your back and hips steady and breathe out as you work.', 'Stop the set when your form slips, not when you are completely worn out.'],
  cardio: ['Start at an easy pace for the first few minutes to warm up.', 'Settle into the effort level in your plan, where you can still speak in short sentences.', 'Finish with a slow couple of minutes to bring your breathing down.'],
  hold: ['Move into the position slowly and keep your breathing steady.', 'Hold only as far as feels comfortable, without pain or forcing the range.', 'Come out of it slowly and rest before repeating.'],
  other: ['Set up with good posture and a steady, braced core.', 'Move through the full range in a slow, controlled way.', 'Reset between reps and stop before your form breaks down.'],
};
const MISTAKE = { squat: 'Letting the knees cave in or the heels lift off the floor.', hinge: 'Rounding the lower back instead of pushing the hips back.', push: 'Flaring the elbows or letting the shoulders shrug up toward the ears.', pull: 'Using momentum and a swinging body instead of the working muscles.', core: 'Holding the breath or letting the lower back sag or arch.', cardio: 'Starting too fast and not being able to keep the pace.', hold: 'Forcing the position or holding the breath.', other: 'Rushing the movement and losing control.' };

// ---- 4. assemble --------------------------------------------------------------------------------------------------
for (const name of pdfNames) {
  const target = PDF_ALIAS[name.toLowerCase()];
  if (target && rows.has(norm(target))) { (rows.get(norm(target)).aliases ??= []).push(name); continue; }
  if (rows.has(norm(name))) { const r = rows.get(norm(name)); if (r.name !== name) (r.aliases ??= []).push(name); continue; }
  const l = name.toLowerCase();
  const modality = /walking|jogging|running|sprint|cycling|bike|elliptical|rowing machine|stair climber|jump rope|swimming|battle ropes|sled|boxing|burpee|step aerobics|dance|hiking|ski erg|air bike/.test(l) ? 'cardio'
    : /foam roll|lacrosse|stretch|mobility|cat-cow|open book|thread the needle|wall slides|shoulder cars|dislocates|world's|adductor rock|ankle knee|downward-facing|breathing|recovery walk|child's pose|pigeon|couch|frog|thoracic extension/.test(l) ? 'mobility' : 'strength';
  rows.set(norm(name), { name, modality, group: '', tier: /barbell|cable|machine|smith|pulldown|leg press|pec deck|hack|t-bar|landmine|sled|assault|ski|spin|rowing machine|stair climber/.test(l) ? 'gym' : 'none', met: modality === 'strength' ? 4 : modality === 'cardio' ? 7 : 2.5, source: 'master_pdf', source_ref: 'master_243' });
}
for (const x of EXTRAS) {
  if (rows.has(norm(x.name))) continue;
  rows.set(norm(x.name), { name: x.name, modality: x.modality, group: '', tier: x.tier ?? 'none', met: x.met ?? (x.modality === 'yoga' || x.modality === 'mobility' ? 2.5 : 4), source: 'claww_draft', source_ref: null, forced: x });
}

const lib = [];
for (const r of rows.values()) {
  const m = meta.get(norm(r.name)); const x = r.forced ?? {};
  const equipment = x.equipment ?? draftEquip(r.name, r.tier, r.modality);
  const pattern = x.pattern ?? m?.pattern ?? (r.modality === 'strength' ? patternOf(r.name) : r.modality === 'cardio' ? 'conditioning' : r.modality);
  const modes = x.modes ?? (() => {
    if (r.modality === 'yoga') return ['yoga'];
    if (r.modality === 'mobility') return ['mobility'];
    if (r.modality === 'cardio') return equipment.includes('machine') ? (r.tier === 'home' ? ['home', 'gym'] : ['gym']) : ['home', 'gym'];
    if (equipment.some((e) => ['machine', 'cable', 'barbell'].includes(e))) return ['gym'];
    if (equipment.every((e) => ['none', 'mat', 'pull_up_bar'].includes(e))) return ['home', 'calisthenics', 'gym'];
    return ['home', 'gym'];
  })();
  const level = x.level ?? levelOf(r.name, equipment, r.modality);
  const dose = x.dose_type ?? doseOf(r.name, r.modality);
  const cls = x.pattern_class ?? classOf(pattern, r.name, r.modality);
  const primary = x.primary ?? m?.primary ?? (r.modality === 'strength' ? muscleOf(r.name, pattern) : r.modality === 'cardio' ? 'quads' : 'glutes');
  const loadable = x.loadable ?? (m ? m.loadable : r.modality === 'strength' && equipment.some((e) => ['dumbbells', 'barbell', 'machine', 'cable', 'kettlebell'].includes(e)));
  const joint = x.joint_load ?? jointOf(r.name, pattern, equipment, r.modality);
  const inversion = x.inversion ?? /plow|shoulder stand|headstand|handstand|aerial/i.test(r.name);
  const g = guides.get(norm(r.name));
  const formKey = r.modality === 'cardio' ? 'cardio' : dose === 'seconds' && r.modality !== 'strength' ? 'hold' : cls in FORM ? cls : 'other';
  const pr = prog.get(norm(r.name));
  const defaultDose = dose === 'reps' ? { sets: 3, reps: level === 'advanced' ? '5-8' : /curl|raise|fly|extension|pushdown/i.test(r.name) ? '10-15' : '8-12' }
    : dose === 'distance' ? { sets: 1, distance_m: /swim/i.test(r.name) ? 400 : /walk|carry/i.test(r.name) ? 2000 : 3000 }
    : { sets: r.modality === 'cardio' ? 1 : r.modality === 'strength' ? 3 : 2, seconds: r.modality === 'cardio' ? 1200 : 30 };
  lib.push({
    slug: slugOf(r.name), name: r.name, aliases: [...new Set(r.aliases ?? [])], modes, level, equipment_list: equipment,
    primary_muscle: primary, secondary_muscles: m?.secondary ?? [], movement_pattern: pattern, pattern_class: cls,
    role: m?.role ?? (r.modality === 'strength' && /barbell|deadlift|squat|press|row|pull-up|chin-up|lunge|push-up|dip/i.test(r.name) && !pattern.startsWith('core') ? 'main' : 'accessory'),
    stimulus_type: m?.stimulus ?? (r.modality === 'cardio' ? 'conditioning' : r.modality === 'strength' ? (dose === 'seconds' ? 'isometric' : /curl|raise|fly|extension|pushdown|kickback|shrug|crunch/i.test(r.name) ? 'isolation' : 'compound') : 'mobility'),
    loadable, dose_type: dose, default_dose: defaultDose, joint_load: joint, inversion,
    min_age_ok: inversion ? 18 : null, easier: pr?.easier ?? x.easier ?? null, harder: pr?.harder ?? x.harder ?? null, alternatives: [],
    contraindications: Object.entries(joint).filter(([, v]) => v === 'high').map(([k]) => k),
    form_steps: g?.steps ?? FORM[formKey], common_mistake: g?.mistake ?? MISTAKE[formKey], met_value: r.met,
    source: r.source, source_ref: r.source_ref,
  });
}
const bySlug = new Map(lib.map((e) => [e.slug, e]));
for (const e of lib) {
  for (const k of ['easier', 'harder']) { if (e[k]) { e[k] = slugOf(e[k]); if (!bySlug.has(e[k]) || e[k] === e.slug) e[k] = null; } }
}
for (const e of lib) {
  e.alternatives = lib.filter((o) => o !== e && o.primary_muscle === e.primary_muscle && o.pattern_class === e.pattern_class && o.level === e.level && o.modes.some((md) => e.modes.includes(md))).slice(0, 3).map((o) => o.slug);
}
lib.sort((a, b) => a.slug.localeCompare(b.slug));
writeFileSync(join(db, 'exercises', 'library.json'), JSON.stringify(lib, null, 1) + '\n');
console.log(lib.length, 'exercises written');

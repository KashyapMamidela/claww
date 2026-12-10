# Exercise library sources

`library.json` is the single source of truth (433 rows). Every field is a DRAFT until the trainer signs it off: nothing here sets `reviewed_by`.

| Source | What it gave | Licence / rule |
|---|---|---|
| CLAWW catalog v1 (`seed_exercises.sql`, `seed_exercise_metadata.sql`, `seed_calisthenics.sql`, `form_guides/*.json`) | 192 rows with muscles, patterns, form text | ours |
| Owner's master library PDF (`6052.pdf`, 243 records) | exercise names only (`raw/master_243.json`); the PDF's table text is column-scrambled, so equipment, level and muscles were drafted by rule | the owner's own document; the PDF itself is never stored in the repo |
| CLAWW drafts (`tools/library_extras.mjs`) | 82 rows added to fill the coverage grid (mode x level x equipment x pattern) | ours |
| `free-exercise-db` | **not used** (no download approved) | public-domain text; images are never used |

Drafted by rule, for the trainer to review: `level`, `joint_load`, `min_age_ok`, `contraindications`, `dose_type`, `default_dose`, `alternatives`, generic form text on the 241 new rows.

Regenerate: `node database/exercises/build_exercises.mjs` (validates, then writes `database/seed_exercises_v2.sql`). `tools/build_library_draft.mjs` is the one-off that created the first draft; it overwrites `library.json`, so do not re-run it after hand edits.

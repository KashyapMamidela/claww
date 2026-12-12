# GitHub scan: what CLAWW can take (2026-12-12)

Method: GitHub search API (Chrome wasn't connected), a licence check on every repo, and a fit check against open CLAWW items. In this report, "take" means copying data or code. "Learn" means reading it for ideas only.

## Take now (licence is safe for a paid app)

| # | Repo | Licence | What it gives us | CLAWW item it moves |
|---|---|---|---|---|
| 1 | PerspicaciousGuy/Open-Muscle-Map | MIT | Body art with 32 muscles, male and female | Body map. Being integrated now (Sonnet brief: `docs/process/brief-muscle-map.md`) |
| 2 | yuhonas/free-exercise-db (2.2k★) | Unlicense (public domain) | 800+ exercises in JSON with primary and secondary muscles, equipment, level, steps, and 2 photos each | Catalog grows from 183 to about 800 exercises. Fills the "Demo clip coming soon" slot with start and end photos until the Blender clips exist. Also gives more isolation moves, which were a known gap for gym blueprints (NG 5) |
| 3 | exercemus/exercises | MIT | A merged list from wger, exercises.json and exercemus | A cross-check for names and muscles when the co-founder reviews the catalog |
| 4 | Open Food Facts (openfoodfacts.org, not a single repo) | ODbL (data), Apache (SDKs) | Barcodes for packaged Indian foods (Amul, Haldiram's, protein bars, whey) | A barcode tab in the scanner. Packaged food is the one place where photos are weak and barcodes are exact. ODbL requires attribution, and shared data must stay open |

**Before taking #2:** the photos come from an older project, so check that their origin really is public domain before shipping them. The JSON alone is safe. Map its muscles onto Open Muscle Map's ids, which match closely (`quadriceps`, `lats`, `abdominals` and so on).

## Learn from, do not copy

| Repo | Licence | Why look |
|---|---|---|
| astashov/liftosaur (806★) | AGPL-3.0 | The best open progression engine ("Liftoscript"). Compare its rules with our `adaptive.ts`. AGPL means no code copying in a closed app |
| wger-project/wger (7.4k★) | AGPL-3.0 | A full open fitness and nutrition tracker: data models, the exercise-variation graph, nutrition plans |
| skulptapp/skulpt | GPL-3.0 | A local-first workout tracker with an Apple Watch app. Worth reading for its watch and offline design |

## Avoid

- **hasaneyldrm/exercises-dataset (24k★)**: popular, but has no licence, and its GIFs are ExerciseDB's commercial animations. A legal risk.
- **RepDB/exercise-dataset**: no licence stated.
- **Indian food datasets on GitHub**: tiny student projects without licences. The ICMR-NIN tables are still unconfirmed (see `docs/food-review.md`).
- **Food-recognition models (YOLO on 30 to 36 Indian dishes)**: no licence, small datasets, below what our scanner already does.

## Already in use (nothing new)

- matinzd/react-native-health-connect (MIT, 426★) is already our Health Connect layer. appeeky/expo-healthkit (113★) is worth watching as a single API for HealthKit and Health Connect once iOS ships.

## Invented mechanism (the engineering rule)

**One muscle vocabulary, three joins.** Use Open Muscle Map's 32 muscle ids as the single key across the body art, the exercise catalog (free-exercise-db's muscles mapped once by a script) and the engine's recovery. Then any exercise, any logged set and any recovery score lights the exact muscle panels automatically, with no hand mapping per screen. Today `BodyMap` collapses everything to 10 groups. With one vocabulary, the Tracker could show "upper chest vs lower", "rear delt is behind" and so on, which competitors with 10-group maps can't.

## Suggested order

1. Muscle map (now, Sonnet).
2. A script that imports free-exercise-db into the catalog seed, with the muscle mapping and a photo-provenance check. This needs the co-founder's review, like the 183 we have.
3. Open Food Facts barcode tab (needs a mockup first).
4. A read-only comparison of Liftosaur against `adaptive.ts` (Opus research, one page).

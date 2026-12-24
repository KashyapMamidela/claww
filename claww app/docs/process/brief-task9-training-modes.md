# Brief: Task 9, training modes (for Sonnet)

Approved mockup: `docs/mockups/training-modes.html` (owner: "Approved, go", 2026-12-12). Read it first.
Plan entry: `docs/superpowers/plans/2026-12-11-v2-plan-6-core-screens.md`, Task 9.
Branch: `v2/plan-6-core-screens`. Commit nothing, push nothing: Opus reviews and the owner says when.

## What to build

1. **One setup question.** In `app/app/workout-setup.tsx`, "Where you train" (`PLACES`: gym / home / none) becomes
   "How do you train?" with five tiles: Gym, Home (kit chips stay under it, as now), Calisthenics, Yoga and mobility,
   Mixed. No new step. Store the answer as `workoutDefaults.mode` (`gym | home | calisthenics | yoga | mixed`) in
   `personalization_profile` (JSON, no schema change). Keep `equipment` written for old readers: gym→gym, home→home,
   calisthenics/yoga→none, mixed→home. Old profiles with no mode: gym→gym, home→home, none→calisthenics.
   The plan card (`lib/planCard.ts`) follows the mode.
2. **Mode picks the pool** (`supabase/functions/_shared/planTree.ts`, `eligibility.ts`). `modeForPlace` today maps
   only gym/home; extend it so each mode filters by the library's `modes` (`database/exercises/library.json`:
   gym 311, home 229, calisthenics 101, yoga 49, mobility 73). `fillBlueprint` today keeps only `modality === 'strength'`;
   yoga/mobility sessions must draw from yoga/mobility rows instead.
   - Calisthenics: never machine, cable or barbell; bodyweight plus pull-up bar if the user has one.
   - Yoga and mobility: only yoga/mobility rows, doses in seconds (`dose_type: 'seconds'`, `default_dose`), runs in the
     player's existing timed block (`components/player/TimedBlock.tsx`), no set rows, no weight. Inversions follow the
     injury rules already there.
   - Mixed: strength days alternate with mobility days, never two strength days in a row when a mobility day fits
     (4 days: 3 strength + 1 mobility; 5: 3+2; 6: 3+3). Strength days use the user's kit.
   - Gym and Home: output unchanged (existing tests must still pass untouched).
   Add the blueprints these modes need in `_shared/blueprints/` (`"reviewed": false`, regenerate `index.ts` with
   `build_index.mjs`).
3. **The ladder (calisthenics progression).** Library rows carry `easier` / `harder` slugs (7 full chains, e.g.
   Incline Push-Up > Push-Up > Decline Push-Up > Bodyweight Dip; Inverted Row > Chin-Up > Pull-Up). In the engine
   (`_shared/adaptive.ts`), for an unloaded calisthenics exercise with a `harder` link: top of the rep range in 2
   sessions in a row → next session uses the harder move at the bottom of its range; under the bottom of the range
   twice → step down to `easier`. Same streak counters as weight progression, thresholds in `ADAPTIVE_CONFIG`.
   A climb is recorded as a pen mark (the existing `recordEngineMarks` path) so Home shows it.
4. **Yoga hold progression.** A timed pose done at its full time in 2 sessions → +5 s next time, capped per pose
   (`default_dose.seconds` × 2, max 120 s).
5. **UI from the mockup.** Train list: a move in a ladder shows "Rung n of N" and the short rung bar; tapping it opens
   the ladder (done / now / next steps and the pen note "12 clean reps twice and you climb", wording from the numbers).
   Mixed: week strip colours strength days blue, mobility days teal (`AREA_COLORS` teal), with the small legend.

## Tests (write first)

- Calisthenics plans never contain a machine, cable or barbell exercise, for every goal × days × injury combination.
- Yoga-and-mobility plans contain only yoga/mobility rows, every dose in seconds.
- Mixed: alternation rule for 4, 5 and 6 days.
- Ladder: climbs after 2 top sessions, steps down after 2 misses, nothing happens at the end of a chain.
- Hold: +5 s after 2 full sessions, cap respected.
- Old profile mapping (gym, home, none, missing).
- Gym and Home output identical to before (snapshot or existing tests).

## Rules

No new dependencies. No server deploy, no SQL. No "AI" wording. Haptics only where they already are.
Screen-reader labels on the new tiles and the ladder. Respect Reduce motion. Keep to the files above; ask before
touching others.

## Done means

Typecheck clean, all tests pass, `npx expo export --platform android` succeeds. Report: files changed, the tests,
anything you could not do. Then **stop**: the phone check happens only after the owner's yes for that session,
which Opus will pass on in its own words.

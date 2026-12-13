# Brief for Sonnet: craft fixes (3 parallel sessions)

Owner: Opus (plan and review). Builders: three Sonnet sessions working in parallel in the same checkout, on the branch `v2/plan-6-core-screens`. The source of every item is `docs/reviews/apple-lens-whole-app-2026-12-12.md` (the "Size S" rows) and `docs/reviews/apple-lens-body-map-2026-12-12.md`. The owner approved the craft batch on 2026-12-12.

## Rules for all three sessions

- **Touch only the files in your own area.** If you need a file from another area, stop and report it instead of editing it. Don't commit, don't switch branches, don't run `git stash` or `git checkout`.
- The other sessions edit the same checkout at the same time. If typecheck or the tests fail in a file that isn't yours, re-run once after a minute. If it still fails, report it and don't fix it.
- No phone. Opus runs one combined phone check after all three finish.
- No "AI" wording. Use sentence case, never ALL CAPS. Keep accessibility labels on everything you change.
- Done means: typecheck is clean, tests pass, and you report a short list of the files you changed and what changed in each.

## Session A: app-wide, Home, Progress, Week review, + sheet

Your files: the shared header and label components (find where the pencil and avatar header and the all-caps section labels come from, e.g. `components/ui/SectionLabel.tsx` and the tab header component), `app/(tabs)/index.tsx` and its Home components, `app/(tabs)/tracker.tsx` and `components/tracker/*` **except** `BodyMap.tsx`, `app/week-review.tsx`, and the + quick-log sheet.

1. Remove the pencil button from every tab header. The avatar stays and opens the profile. The + in the tab bar is the single way to log.
2. Make the labels sentence case: change the shared label component, so "TODAY · LEGS" style labels become small sentence-case labels. Don't hand-edit every screen; if some screens build their own all-caps labels outside the component, list them in your report.
3. Home has one header: the greeting, with the date small above it. Remove the separate "Today · Friday 11 Dec" header line.
4. Home rings with no data show a line saying what fills each ring ("Fills when you log breakfast", "Fills when you train"), never "0 %" or "— / 420 kcal".
5. Progress never shows an empty void: add a skeleton while it loads and a one-sentence empty state when there's no data.
6. Week review: one main button, "Start week n". Move Watch and Share behind a share icon at the top and drop the footnote. An empty week shows one sentence and no "0 kept · 0 undone" chips.
7. The + sheet shows 4 tiles: Food (opens the existing scan/camera flow), Water (+250 ml straight away, as it does today), Sleep, Activity. Search and Barcode stay reachable from inside the Food flow. Check that they are before removing their tiles.

## Session B: Train, player, Food tab, meal editor

Your files: `app/(tabs)/workouts.tsx` and `components/workouts/*`, `components/player/*`, `app/(tabs)/nutrition.tsx` and `components/nutrition/*`, and the meal editor screen and its components.

1. Train names the day once: "Legs" big, with "Week 1 of 6" small above it. Remove the duplicate "WEDNESDAY · WEEK 1 OF 6" and "TODAY · LEGS" lines.
2. Train hero: remove the "Exercises ›" link. The hero's main button is Start.
3. Train rows never show an empty grey pill. Show the sets × reps, or nothing.
4. While a session runs, add bottom space to the Train list so the live session bar doesn't cover the last rows.
5. Player: only the bottom sheet has a grabber handle. Remove the second one.
6. Food tab: in the morning before anything is logged, lead with the plan ("Breakfast at 8:30 · poha") and put the empty calorie ring below it or smaller. The ring fills as you eat.
7. Meal editor: replace the four meal-type chips with the guess shown as text ("Snack · 11:33 pm ▾"), which opens a picker when tapped. Under the total, show kcal and protein. Carbs, fat and micronutrients open on a tap.

## Session C: body map polish

Your files: `components/BodyMap.tsx`, `lib/fatigueIntensity.ts` and its test. Nothing else.

1. Eased rest-glow curve: a muscle at 90 shows about 40% intensity, and 70 or lower is full. For example, use `1 - (score - 70) / 30` clamped to 0..1, then `Math.pow(x, 0.6)`. Pick a curve that hits those two points and update the tests.
2. The head, hands and feet use the silhouette colour, not a darker blob that draws the eye. If those panels aren't separable in `shapes.ts`, say so and skip this item.
3. Below 120 px height, make the sculpt gradient stronger so lit muscles still look shaded.
4. Lit muscles fade in over 300 ms when their intensity changes, using Reanimated if it's already used for SVG elsewhere. If it isn't, skip this item and say so, since it isn't worth a new dependency. Respect Reduce motion.
5. Keep the props unchanged for all 7 callers.

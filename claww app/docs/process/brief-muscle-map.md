# Brief for Sonnet: Open Muscle Map in BodyMap

Owner: Opus (plan and review). Builder: Sonnet. Approved by the owner on 2026-12-12 ("integrate the Open Muscle Map").

## Goal

Replace the placeholder ovals in `app/components/BodyMap.tsx` with the Open Muscle Map artwork (MIT, github.com/PerspicaciousGuy/Open-Muscle-Map). The 7 callers keep working without changes. A rendered, realistic body (the Blender trial) replaces this later, so keep the props stable.

## What already exists (an uncommitted draft by Opus, typecheck passes)

- `app/scripts/muscle-map/`: the upstream `male-map-data.json`, `female-map-data.json`, `muscle-map.d.ts`, `LICENSE`, and `build.mjs`. Run it from `app/` with `node scripts/muscle-map/build.mjs`.
- `app/components/muscle-map/shapes.ts` (generated, about 200 KB) and `LICENSE`.
- `app/components/BodyMap.tsx` is rewritten. Same props, plus an optional `sex`. `MUSCLE_IDS` maps our 10 muscles to upstream muscle ids. The viewBox is front `0 0 627 1254`, back `627 0 627 1254`, both `0 0 1254 1254`.

Treat the draft as a starting point, not as finished work. Check every item below.

## Must do

1. **Width.** The old figure was 60×124 per view and the new one is 627×1254 (the same 1:2 ratio), so `width = height/2` per view. The `both` view is square. Check every caller's layout: `ExerciseRow` (34 px), `FormStrip` (58/84), `workouts.tsx` (84), `SessionIntro` (170), `TrackerBody` (150), `TrackerChartScreen` and `ExerciseGuideSheet` (260).
2. **Small sizes.** At 34 px the 114 paths turn to mush. Below about 60 px height, draw only the lit muscles plus the silhouette, or keep a simple fallback. Pick one and screenshot it.
3. **Colours on our dark theme.** Silhouette `#24252D`, unlit `#3A3C47`, non-muscle panels `#31333C`. Lit muscles use the caller's colour at an alpha of 0.35 + 0.65 × intensity. Tune these against `bg`, `card` and the Surface gradient until muscles read as separate shapes with visible grooves.
4. **Sculpted look (the owner wants "cuts", not flat).** Add a subtle vertical light-to-dark `LinearGradient` per lit muscle, or one shared gradient overlay masked to the body. Keep it cheap: one `Defs` per instance, ids made unique with `useId`.
5. **Performance.** Memoise the filtered shape list per `sex` and `views`. `BodyMap` appears in list rows (`ExerciseRow`), so wrap it in `React.memo` and check that scrolling Workouts stays smooth on device B.
6. **`viewsFor`.** Keep it as it is. Front and back mapping are unchanged.
7. **Accessibility.** Keep `accessibilityRole="image"` and add an `accessibilityLabel` naming the lit muscles.
8. **Licence.** Keep `components/muscle-map/LICENSE`, and add an "Open Muscle Map, MIT" line to the About screen's credits if one exists. If none exists, note it in the PR.
9. **Tests.** One small test: every `Muscle` in `MUSCLE_IDS` maps to at least one shape id present in `SHAPES.male` and `SHAPES.female`.
10. **Bundle.** `shapes.ts` adds about 200 KB of JS. Check the Android bundle size before and after (`npx expo export --platform android`) and report the change.

## Don't

- Don't use the upstream `MuscleMap.tsx` (it isn't tested on devices and uses the light theme). Don't add a WebView.
- Don't add tap-to-select yet. Tapping a muscle comes with task 8 v2 (build your own plan), so leave room for an `onMusclePress` prop later, but don't build it.
- No "AI" wording anywhere, including the upstream README's "AI-generated reference" provenance. The licence file stays as it is.

## Done means

Typecheck, all tests passing, and the Android bundle builds. Phone screenshots (dev client on device B) of: a Workouts row, the player form strip, the session intro, the Tracker recovery map, and the exercise guide's Muscles tab. Opus reviews those screenshots with the Apple lens before any commit. Commit only when the owner says.

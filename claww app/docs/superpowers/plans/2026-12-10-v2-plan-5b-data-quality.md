# v2 Plan 5b: data fixes from the pre-review Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Fix, across the whole database, the problems a pre-review found, so the trainer and nutritionist review better data on clean sheets.

**Architecture:** Inputs are two pre-review workbooks (Claude, not expert sign-off) in `C:\College\claww\review\ai-pre-review\` (outside the repo, never commit them): `trainer-pre-review.xlsx` (tabs Injury rules, Plan templates, Exercises, Road to 10) and `nutritionist-pre-review.xlsx` (tabs Pre-review notes, Top dishes, Breakdowns, Ingredients, All dishes). Each row has Verdict and "What to change". Apply them through the existing source files and builders (`database/exercises/library.json`, `database/foods/*.csv`, `build_*.mjs`), never by editing seed SQL. Rules that apply to many rows go in code with tests, not row by row.

**Tech Stack:** Node builders, TypeScript `_shared`, Python + openpyxl (read the workbooks only), Vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-coachman-adaptive-and-data-design.md` sections 8 (safety ceilings), 9, 10, 12 (L3).

**Branch:** `v2/plan-5b-data-quality` from `main`. PR base `main`.

## Global Constraints

- Never set `reviewed_by`. Every changed row stays unreviewed; the pre-review is not a sign-off.
- Never delete an exercise or food row that users may have logged: add `retired BOOLEAN DEFAULT false` (exercises and foods, in `schema.sql` and `docs/v2-pending-5b.sql`) and retire instead. Retired rows are hidden from search, plans and swaps.
- Where a pre-review note is an opinion rather than a data error (scores, "Road to 10" features), do not build it in this plan: list it in the report.
- A note you disagree with or cannot verify: do not apply it; list it with one line why.
- No SQL on the live database, no deploys. `npx tsc --noEmit` and `npm test -- --run` before each commit. Never force-push.

## Review Focus

- Knee moderate: no jumps, running, sprints, pistol or deep squats anywhere (plan, swap, activity suggestions).
- A severe injury shows the "see a physio or doctor" line and gives upper body or seated work only for that area.
- A stretch or mobility move never fills a squat, hinge, push or pull slot.
- Steamed rice, dal, idli: per-100 g values are for the cooked food; a 150 g katori of dal is not raw-dal calories.
- Egg biryani is never heavier than mutton biryani; every dish in one family uses the same base ratios.

---

### Task 1: Injury rules v2

**Files:** `supabase/functions/_shared/injuryRules.ts` (+ test), `database/exercises/library.json` (new field `impact: boolean`), `app/components/player/*` "What hurts?" sheet, `app/lib/answers.ts` if parts are listed there

- [ ] **Step 1: Write the failing tests**, one per row of the pre-review tab "1 Injury rules" that you apply (for example: knee moderate excludes every exercise with `impact: true`, running, pistol and sissy squats; lower back moderate excludes loaded spinal flexion and kettlebell swings; severe on any part leaves only exercises that do not load that part).
- [ ] **Step 2:** Tag `impact: true` on every jumping, running, sprint and plyometric exercise. Implement the rules; add the parts hamstring, chest, upper back, groin and foot. A severe injury returns a flag the app shows as one line: "With pain this strong, see a physio or doctor first. Today's plan skips this area." The "What hurts?" sheet lists the new parts. **Commit** `fix(safety): injury rules block impact and cover more body parts`.

### Task 2: Exercise data from the pre-review

**Files:** `database/exercises/library.json`, `database/exercises/build_exercises.mjs` (+ test), schema `retired`

- [ ] **Step 1:** Read tab "3 Exercises". Apply data fixes: movement tag (stretches and mobility moves get `mobility`, never squat/hinge/push/pull), equipment, main and secondary muscles, contraindications ("spine" becomes "lower back"), level, unsafe doses (no 20-minute straight holds or continuous blocks for beginners). Retire the 30 Remove rows (duplicates point users to the kept row through its aliases).
- [ ] **Step 2:** Rewrite the form steps and common mistake for every exercise the pre-review says uses the shared template (about 70): three cues specific to that movement, plain words, under 140 characters each.
- [ ] **Step 3: Validator tests:** no two non-retired exercises share a normalised name or alias; every `mobility` pattern row has `role` other than main; no two exercises have identical `form_steps`. **Commit** `fix(data): exercise tags, muscles, doses and real form cues`.

### Task 3: Plan templates

**Files:** `supabase/functions/_shared/blueprints/*.json`, `planTree.ts` (+ test)

- [ ] **Step 1:** Apply the tab "2 Plan templates" fixes that are data: rep ranges 10-20 for bodyweight slots, a `rir` target on every slot, pull slots in no-equipment plans fall back to band or table rows when there is no bar.
- [ ] **Step 2:** Beginner ramp in `fillBlueprint` (0-6 months training): weeks 1-2 at 2 sets per exercise, weeks 3-4 at 3, then the template's sets. Test. **Commit** `fix(plan): beginner ramp, effort targets and realistic bodyweight reps`.

### Task 4: Cooked weight, oil absorbed, syrup absorbed

**Files:** `supabase/functions/_shared/recipeMath.ts` (+ test), `database/foods/breakdowns.csv` (new optional column `method`: boiled, steamed, fried, syrup, none), `database/foods/build_foods.mjs`

**Interfaces:** `cookedYield(method: string, rawGrams: number, hint?: number): number` and `absorbedFat(method, oilGrams, itemGrams)`: boiled/steamed grains, dals and batters gain water (rice about 2.8x, dal about 3x, idli batter steamed about 1.1x, from a table in the file), fried items count oil absorbed at 8-15 % of the item's weight (not the oil in the pan), syrup sweets count 40-50 % of the syrup. Per-100 g values come from cooked weight.
- [ ] **Step 1: Write the failing tests** with the pre-review's examples (dal amti, oats idli, gulab jamun, bonda) before and after.
- [ ] **Step 2:** Implement; tag methods on the families that need them; rebuild. Print the 20 dishes whose kcal changed most. **Commit** `fix(food): cooked weight, absorbed oil and syrup`.

### Task 5: Food clean-up

**Files:** `database/foods/master_list.csv`, `breakdowns.csv`, `units.csv`, `top200.txt`, builder tests

- [ ] **Step 1:** From "Pre-review notes" and tab "5 All dishes": merge duplicate categories; one base template per dish family (all biryanis, noodles, paneer curries share ratios; test that egg biryani kcal is not above mutton biryani); retire auto-generated combos nobody eats (the "X Manchurian with Roti" family, seafood variants of every Indo-Chinese dish, "Vegetable Kadhi Style", "Coconut/Jaggery Roti Roll"); merge duplicates (Chicken noodles / hakka noodles, Almonds / Almonds handful, Chai / Chai with sugar, Buttermilk / Masala buttermilk, Rice white cooked / Rice cooked, ...), keeping one row with the others as aliases.
- [ ] **Step 2:** Household units instead of 100 g defaults (nuts handful, chocolate piece, biscuits piece, ice cream scoop, juice glass); thepla 40-45 g; milk defaults to toned, buttermilk to chaas.
- [ ] **Step 3:** Add the missing dishes listed in the notes (steamed rice plain, dal-rice / pappu annam, chicken 65, Kerala parotta, kadhi chawal, aloo sabzi dry, papad, pickle 1 tsp, ragi malt, gongura pachadi, poriyal/thoran, dal baati churma, gatte ki sabzi, ker sangri, bajre ki roti, laal maas, pyaaz kachori, mirchi vada, and the rest of that list) and the 21 from `search_gaps.txt`; update `top200.txt` (drop the US frozen mixed vegetables). Search score stays at 95 %+.
- [ ] **Step 4:** Apply the per-row Fix notes in tabs Top dishes, Breakdowns and Ingredients where they are data. **Commit** `fix(food): one template per family, duplicates merged, real units, missing dishes`.

### Task 6: Report and hand-off

- [ ] Push, open the PR. REPORT FOR OPUS: commits, tests, tsc, counts before/after (exercises active/retired, foods active/retired, dishes added), the 20 biggest kcal changes, every pre-review note **not** applied with one line why, and the "Road to 10" items left for later plans.
- [ ] Opus rebuilds clean review sheets afterwards (empty verdicts, plus a "Things we already suspect" tab from the pre-review notes); not part of this plan.

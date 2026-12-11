# v2 Plan 6: core screens (one meal editor, faster logging, build your own, the five places) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native). Steps use checkbox (`- [ ]`) syntax. **Part A (tasks 1-6) and Part B (tasks 7-11) each end with a stop for Opus review.**

**Goal:** Every meal lands in one editor where anything wrong is a two-tap fix, logging is fast from the first search, and Train lets people build their own scored plan, with the app arranged as the spec's five places.

**Architecture:** Part A builds `MealEditor` (one screen used by scan, search, describe, planned meals, diary and Home) on a pure `mealDraft` model, then routes every logging path into it. Part B adds a pure `planScore` over the existing `checkPlan`, a "Build your own" screen on the body map, training modes in the plan picker, Simple/Detailed display, and moves screens to their place (Today, Train, Eat, Progress, +).

**Tech Stack:** Expo React Native, TypeScript, Supabase, Vitest; existing `JourneyList`, `FoodSearchSheet` unit picker, `BodyMap`, `planTree`, `scanMath`.

**Spec:** `docs/superpowers/specs/2026-11-30-coachman-adaptive-and-data-design.md` sections 4 (information architecture), 5 (journeys and tap budgets), 9 (build your own, body map, modes), 10 (one meal editor, today's meals, scanner). Owner's case 8 "Edit your meal" (`C:\Users\kashy\Downloads\CLAWw_Meal_Scanning_Issues_8_Cases.pdf`). Findings: R58, R23, R24, R25, R26, R27, R42, R44, D2, D3, D5, D7, D8, D9, D10, D11, D12 (`C:\College\claww\audit2\handoff\data\findings_master.csv`, outside the repo). R17 and R38 are already fixed (Plans 4b, 5).

**Branch:** `v2/plan-6-core-screens` from `main`. PR base `main`.

## Global Constraints

- Tap budgets (spec 5): meal 1 to 4 taps, set 1 tap, evening close under 6 taps. Every changed screen keeps them.
- Every number comes from the food database or rules; the model only names foods (CLAUDE.md principle 1). Estimated values say "estimated".
- No "AI" anywhere in the UI, including dev labels in preview builds (D12).
- Pure logic in modules with no React Native imports; `npx tsc --noEmit` and `npm test -- --run` before each commit; never force-push.
- Screenshots of every new or changed screen (normal, plus empty/offline where it applies) in `C:\College\claww\shots\plan-6\<screen>-<state>.png`.
- No live SQL and no deploys in this plan without the owner's yes in chat. Schema changes go in `schema.sql` and `docs/v2-pending-6.sql`.

## Review Focus

- A scan with one unmatched item: the total says "incomplete" and the log button explains what is missing, never a silent lower total (D3).
- Editing a logged meal's grams changes its totals, the day's totals and the diary in the same second.
- "Ate as planned" never logs a portion the user did not see first (R58).
- A vegetarian's scan never returns chicken or mutton without asking (R26).
- Build your own: removing all leg work drops the score and says why, with a one-tap fix.

---

## Part A: eat and log

### Task 1: The food list is ready before the first search

**Files:** `app/lib/foodDb.ts`, `app/app/_layout.tsx` (or `lib/appState.tsx`), `components/nutrition/FoodSearchSheet.tsx`, test `app/lib/foodDb.test.ts`

**Interfaces:** `preloadFoods(): Promise<void>` (starts `loadFoods` once, never twice); `foodsStatus(): 'idle' | 'loading' | 'ready' | 'error'`. The full list is saved to AsyncStorage (`claww.foodList.v2`, with its time) and used at once on the next cold start while a fresh copy loads in the background.
- [ ] **Step 1: Write the failing tests:** two calls to `preloadFoods` start one load; a saved copy is returned immediately and replaced when the fresh load finishes; a failed load keeps the saved copy.
- [ ] **Step 2:** Call `preloadFoods()` after sign-in on app open. The search sheet shows "Loading foods…" with a spinner (not grey placeholders) only when nothing is saved yet. Phone: first search after a cold start shows results in under 2 s on the second launch. **Commit** `perf(food): food list ready before the first search`.

### Task 2: The meal draft model

**Files:** create `app/lib/mealDraft.ts` (+ test)

**Interfaces:**
```ts
export interface DraftItem { key: string; foodId: number | null; name: string; quantity: number; unit: string; grams: number; per100: Nutrients | null; estimated: boolean }
export interface MealDraft { id?: string; name: string; mealType: MealType; at: string /* ISO local */; servings: number; photoUri?: string | null; items: DraftItem[]; source: 'scan' | 'search' | 'describe' | 'planned' | 'usual' | 'edit'; style?: 'home' | 'restaurant'; oil?: 'less' | 'normal' | 'more' }
export function draftTotals(d: MealDraft): { totals: Nutrients; incomplete: boolean; missing: string[] }
export function setItemQuantity(d, key, quantity, unit?): MealDraft; export function nudgeGrams(d, key, delta /* ±10 */): MealDraft
export function addItem(d, item): MealDraft; export function removeItem(d, key): MealDraft
export function applyStyle(d, style, oil): MealDraft   // restaurant: +25 % fat on curries and biryani, oil less/normal/more = 1/2/3 tsp per small bowl of sabzi or curry, as their own "Oil" line
export function toMealLog(d): MealLogInsert            // what saveMeal stores: items with grams, totals, nutrients, meal type, time
```
- [ ] **Step 1: Write the failing tests:** totals sum per-item grams × per-100 g; an item with `per100: null` makes `incomplete: true` and is listed in `missing` (D3); `nudgeGrams(+10)` adds 10 g; servings 2 doubles totals; restaurant style adds the fat line; changing the meal type never changes on its own (D9); `toMealLog` keeps the chosen meal type and time.
- [ ] **Step 2:** Implement. **Commit** `feat(food): one meal draft model for every logging path`.

### Task 3: The meal editor screen (owner's case 8)

**Files:** create `app/app/meal-editor.tsx`, `app/components/nutrition/MealEditorRow.tsx`; reuse `FoodSearchSheet` (pick mode, unit picker), `MealTypePicker`, `ReportWrong`

- [ ] **Step 1:** Screen, top to bottom: photo (if any), name (editable), meal type, date and time, servings stepper; totals card with kcal, protein, carbs, fat and the micronutrients, "estimated" where any value is; one row per food: name, quantity + unit (opens the unit picker with grams per unit), −10 g / +10 g, delete; "Add food"; for curries, sabzi and biryani a "Home / Restaurant" toggle and an "Oil: less / normal / more" chip; "This looks wrong"; Save. Bottom padding equals the button height so nothing is covered (D11); chip rows wrap (D10).
- [ ] **Step 2:** An unmatched item shows "Pick the food" with the search pre-filled with its key word and the 5 closest foods plus "Herb or spice, skip it" (D2, R24); while any item is unmatched the total reads "Incomplete" and Save says "Save without <name>" (D3).
- [ ] **Step 3:** Editing a saved meal updates the row (`updateMealLog`), the cache invalidates and Home, Eat and the diary show the new totals. Screenshots: from a scan, from search, editing a saved meal, an incomplete meal. **Commit** `feat(food): one meal editor for every meal`.

### Task 4: Every path lands in the editor

**Files:** `app/app/scan-check.tsx`, `app/app/meal-log.tsx`, `components/nutrition/FoodSearchSheet.tsx`, `components/home/TodayLine.tsx`, `app/(tabs)/nutrition.tsx`, `app/app/diary.tsx`, `components/MealDetailModal.tsx`, `lib/mealPlanData.ts`

- [ ] **Step 1:** Scan → editor (the quick answers sheet loads saved answers before it shows and keeps fixed row heights, R25); search "Check and log" → editor; describe → editor; tapping any logged meal (Home, Eat, diary) → editor; `MealDetailModal` is removed in favour of it.
- [ ] **Step 2: "Ate as planned" (R58):** one tap logs only when the planned portion is within the normal range for each item (the food's default portion × 0.5 to 2); otherwise it opens the editor with the portions shown. A skipped meal is stamped with the meal's planned time, not now.
- [ ] **Step 3:** Usuals store their items (D5). The same meal type logged twice within 5 minutes asks "Log it again?" (D7). Tap budgets checked on the phone: as planned 1, search 3, scan 3-4. **Commit** `feat(food): scan, search, describe and planned meals all open the editor`.

### Task 5: Scanner fixes

**Files:** `supabase/functions/scan-plate/index.ts`, `supabase/functions/_shared/scanMath.ts` (+ test), `app/app/scan.tsx`, `app/app/scan-check.tsx`

- [ ] **Step 1: Write the failing tests:** with diet `vegetarian`, a model item "chicken pieces" with candidates ["soya chunks", "paneer"] maps to the first allowed candidate and is marked "check this" (R26, R23); "potato curry" in a bowl maps to a curry dish before plain boiled potato (D8); a match below the threshold is unmatched, not a loose wrong food (D4).
- [ ] **Step 2:** Send `dietaryRestrictions` and `foodProfile.avoid` with the scan; the prompt asks for up to 3 candidates per item when unsure; look-alikes show as choice chips in the editor. Hide "Read by …" in every build (D12). Every suggestion chip on the describe screen resolves to a food (R27). Not deployed: the owner deploys `scan-plate`. **Commit** `fix(scan): diet-aware, look-alike choices, stricter matches`.

### Task 6: Diet asked once, saved right (R44, R42)

**Files:** `app/app/screens/onboarding/*` (one new step after goal), `app/lib/answers.ts`, `app/lib/profile.ts`, tests

- [ ] **Step 1: Write the failing tests:** the onboarding diet answer is saved to `dietaryRestrictions` and `isKnown('diet')` is then true, so meal setup shows it pre-filled; onboarding's goal choice maps to the profile's `goal` and the confirmed days are what is saved (R42).
- [ ] **Step 2:** Onboarding step "How do you eat?" (Vegetarian, Eggetarian, Non-veg, Vegan, Jain) as one tap. **Commit** `feat(onboarding): ask diet once, save goal and days as chosen`.

**STOP after Task 6: REPORT FOR OPUS (commits, tests, tsc, each task done/skipped + one line, tap counts measured on the phone, screenshots list, not checked).**

## Part B: train and the five places

### Task 7: Plan score

**Files:** create `supabase/functions/_shared/planScore.ts` (+ test)

**Interfaces:** `planScore(plan: FilledPlan, profile, goal): { score: number /* 0-100 */; parts: { name: 'sets per muscle' | 'twice a week' | 'balance' | 'big lifts first' | 'rest between days' | 'session length' | 'equipment' | 'injuries'; points: number; max: number; problem?: string; fix?: PlanFix }[] }` with `type PlanFix = { kind: 'add_exercise' | 'remove_exercise' | 'move_day' | 'swap'; label: string; apply: (p: FilledPlan) => FilledPlan }`. Weights: sets per muscle 25, twice a week 15, balance (push:pull, quads:hams) 15, big lifts first 10, rest 10, length 10, equipment 10, injuries 5. Built on `checkPlan`'s rules, not a second copy.
- [ ] **Step 1: Write the failing tests:** a reviewed template scores 85+; removing every leg exercise drops the score under 60 with the problem "Legs get no work" and a fix that adds a squat; a plan with a blocked exercise for the user's injury loses the injury points; each fix applied raises the score.
- [ ] **Step 2:** Implement. **Commit** `feat(plan): a 0-100 plan score with one-tap fixes`.

### Task 8: Build your own

**Files:** create `app/app/build-plan.tsx`, `app/lib/customPlan.ts` (+ test); `components/BodyMap.tsx` (tap to pick a muscle); Train's `...` menu entry "Build your own"

- [ ] **Step 1:** Beginners start from their current template; others may start empty. Days as a `JourneyList`; add an exercise by tapping a muscle on the body map or by search (equipment and injury filters from `eligible`); the live score sits in a sticky bar ("Score 78 · 2 things to fix") and opens the parts list with one-tap fixes.
- [ ] **Step 2:** Save writes a plan the session player runs like any other (same `FilledPlan` shape; `workouts.plan` with `blueprint_id = 'custom'`). Test that a saved custom plan round-trips. **Commit** `feat(train): build your own plan, scored live`.

### Task 9: Training modes

**Files:** `app/workout-setup.tsx` (journey step "How do you train?": Gym, Home, Calisthenics, Yoga and mobility, Mixed), `supabase/functions/_shared/planTree.ts` (`mode` input picks the exercise pool and templates), tests

- [ ] **Step 1: Write the failing tests:** Calisthenics never gets machines or barbells and uses easier/harder chains; Yoga and mobility builds sessions only from `yoga`/`mobility` modes with time-based doses; Mixed alternates strength and mobility days.
- [ ] **Step 2:** Implement with the library's `modes`. Screenshot each mode's first week. **Commit** `feat(train): gym, home, calisthenics, yoga and mixed modes`.

### Task 10: Simple and Detailed

**Files:** `app/lib/displayMode.ts` (+ test), Settings switch, the player, Home and Progress number blocks

- [ ] **Step 1:** Default from experience (under 12 months: Simple). Simple shows one number and one cue per card (no reps in reserve, volume or estimated max); Detailed shows them. Test the default and that the switch persists. **Commit** `feat(ui): simple and detailed views`.

### Task 11: The five places

**Files:** `app/(tabs)/_layout.tsx`, `app/(tabs)/index.tsx`, `app/(tabs)/tracker.tsx`, `components/tracker/AdaptiveCard.tsx`, `app/week-review.tsx`, the + sheet, `app/profile.tsx`

- [ ] **Step 1:** The Adaptive card leaves Progress and becomes Today's optional check-in at the top of the Today line. Progress gains the weekly letter (week review) and Plan history, and the week's body map. The + sheet offers: Photo, Search, Water, Sleep, Weight, Activity, Something hurts (voice is a later plan). Profile (avatar) holds "What your coach knows", settings, units and language, privacy.
- [ ] **Step 2:** Tab labels Today, Train, Eat, Progress. Screenshots of each tab and the + sheet. Tap budgets re-checked. **Commit** `feat(ui): the five places`.

**STOP: REPORT FOR OPUS for tasks 7-11, then push, open the PR, and stop for review.**

**Later plans (not here):** voice logging, meal combos ("dosa + sambar + chutney"), saving "my version" of a dish, the pen animation that writes the plan at first run, 3D body.

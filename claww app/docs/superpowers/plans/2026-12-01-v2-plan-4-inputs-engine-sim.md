# v2 Plan 4: inputs, engine and the persona simulator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native, one review at the end). Steps use checkbox (`- [ ]`) syntax.

**Goal:** The engine trusts each input by its quality, changes the plan only on enough evidence, never crosses a safety ceiling, and a simulator proves this over 12 weeks for 20 kinds of user.

**Architecture:** One pure input layer (`_shared/inputs.ts`: every fact with source, age, history and confidence) feeds the existing rules (`adaptive.ts`, `recovery.ts`, `planTree.ts`, `penRules.ts`, `mealPlanner.ts`). The app asks for missing inputs one at a time from a pure ask queue. A deterministic simulator runs personas through the real shared modules and writes a readable timeline per persona. Property tests guard the ceilings.

**Tech Stack:** TypeScript (dependency-free `_shared` modules run by Vitest under Node), Expo React Native, Supabase.

**Spec:** `docs/superpowers/specs/2026-11-30-coachman-adaptive-and-data-design.md` sections 7, 8 and 12 (L1, L2). Findings: R51, R14, R46 (`C:\College\claww\audit2\handoff\data\findings_master.csv`, outside the repo).

**Branch:** `v2/plan-4-engine` from `main` (after Plan 3b merges, or from `main` now if 3b is still open; they don't share files except `lib/coachLine.ts`, so rebase if needed). PR base `main`.

## Global Constraints

- CLAUDE.md principle 1: rules decide, a model never computes numbers or decides changes.
- No "AI" in the UI. Plain words.
- `_shared` modules have no imports outside `_shared` and no Deno or React Native APIs.
- Every schema change in `database/schema.sql`, idempotent; the owner applies it. This plan needs none: new state lives in `profiles.personalization_profile` JSON.
- Safety ceilings (spec section 8): an injured area is never loaded more; weekly load change on one exercise at most +5 % weight or +1 set; calories change at most 5 % and 100 kcal, never under 1,200 kcal, once in 14 days.
- Two signals before any recovery- or device-driven change. Missing data is never held against the user.
- Run from `claww app/app`: `npx tsc --noEmit` and `npm test -- --run` before each commit.
- Out of scope (later plans): Health Connect reads (needs the Play declaration and a new build), cycle tracking, the ink/pencil draft UI.

## Review Focus

- A user with one sleep log and nothing else: no recovery score anywhere, no change made from it (R51).
- 6.5 h of sleep reads the same word on every screen (R14).
- An experienced gym lifter asking for 5 days gets a split with loaded lifts, or a plain sentence saying why fewer days (R46).
- "Something hurts: knee" mid-session: the current exercise swaps to one that spares the knee, and no later session raises load on knee-dominant lifts for 14 days.
- Two personas with different goals, places and levels get visibly different week 1 plans.

---

### Task 1: The input layer

**Files:** Create `supabase/functions/_shared/inputs.ts`, `inputs.test.ts`

**Interfaces (produces):**
```ts
export type Source = 'logged' | 'user' | 'device' | 'estimate';
export interface Fact<T = number | string | boolean> { key: string; value: T | null; source: Source; observedAt: string; daysOfHistory: number; confidence: number /* 0..1 */ }
export const SOURCE_RANK: Record<Source, number> = { logged: 3, user: 2, device: 1, estimate: 0 };
export function pickFact<T>(facts: Fact<T>[]): Fact<T> | null;            // highest source rank, then newest
export function sleepConfidence(nightsLoggedOfLast7: number): number;    // 5 or more of 7 -> 1, else n/5
export function gate(fact: Fact | null, minConfidence: number): boolean; // null or below -> false
export function weightTrend(points: { at: string; kg: number }[]): Fact<number> | null; // 7-day mean, outliers > 3 kg from the median ignored; null under 3 points
export type Signal = { name: 'short_sleep' | 'soreness' | 'hard_effort' | 'missed_sessions'; low: boolean; confidence: number };
export function twoSignals(signals: Signal[], minConfidence = 0.6): boolean; // at least 2 distinct names with low && confidence >= min
```
- [ ] **Step 1: Write the failing tests** for each function, including: `sleepConfidence(5) === 1`, `sleepConfidence(1) === 0.2`; `twoSignals` false for one signal twice, true for two names; `weightTrend` ignores a 5 kg typo; `pickFact` prefers a logged value over a newer estimate.
- [ ] **Step 2:** Implement. Tests and typecheck pass. **Commit** `feat(engine): one input layer with source, age and confidence`.

### Task 2: Recovery needs enough data and two signals (R51)

**Files:** `supabase/functions/_shared/recovery.ts`, `recovery.test.ts`; `app/lib/dailyGoal.ts` (`recoveryKnown` now calls the shared rule); `app/lib/data.ts` (`getRecoveryScore`)

**Interfaces:** `recoveryAvailable(i: { nightsLoggedOfLast7: number; sessionsLogged: number; proteinKnown: boolean }): boolean`: true only when `gate(sleep, 0.6)` (3 of 7 nights) and at least one other input is known. Before that the ring shows "Learning · 1 of 3 nights" (text from `learningLine(nights)` in the same file).
- [ ] **Step 1: Write the failing tests:** one night + nothing else: false; 3 nights + 1 session: true; 5 nights, no session, no protein: false.
- [ ] **Step 2:** Implement; `recoveryKnown` in the app delegates to it so app and server can't differ. Home ring and Progress show `learningLine` when false. Daily goal leaves recovery out while false (already the rule).
- [ ] **Step 3:** Readiness trim in `adaptive.ts prescribe`: a HOLD or reduce for recovery happens only when `twoSignals([...])` is true. Short sleep alone, or soreness alone, changes nothing. Add tests with one signal (no change) and two (hold).
- [ ] **Step 4:** Tests, typecheck. **Commit** `fix(engine): recovery waits for 3 nights and two signals (R51)`.

### Task 3: One sleep word (R14)

**Files:** `app/lib/sleepTarget.ts` (`sleepQuality` stays the one rule: 7 h+ Good, 6 to under 7 Fair, under 6 Short), `app/components/SleepLogModal.tsx:24-25` (own thresholds: remove), `app/lib/coachLine.ts:59` ("a normal night": use the word), tests for both.
- [ ] **Step 1: Write the failing test:** `coachLine` with 6.5 h contains "Fair" and not "normal night"; the modal's label helper for 6.5 h returns `sleepQuality(6.5)`.
- [ ] **Step 2:** Fix. `grep -rn "hours < 6.5\|normal night" app components lib` returns nothing. **Commit** `fix(ui): one sleep word everywhere (R14)`.

### Task 4: Effort taps and "Something hurts"

**Files:** `app/components/player/FullPlayer.tsx` (the "Reps left" chip row), `app/lib/sessionPlan.ts`, `supabase/functions/_shared/injuryRules.ts`, `app/lib/workoutSession.tsx` (`swapExercise` exists), tests in `sessionPlan.test.ts` and `injuryRules.test.ts`

**Interfaces:** `effortToRir(e: 'easy' | 'good' | 'hard'): 0 | 2 | 3` (easy 3, good 2, hard 0), stored in the set's existing `rir`. `painArea(part: InjuryPart): { severity: 'mild'; until: string /* +14 days */ }` added to `profiles.injuries` with an `until` date; `activeInjuries(injuries, today)` drops expired ones.
- [ ] **Step 1: Write the failing tests:** mapping; `activeInjuries` drops an entry after `until`; `excludeInjuredExercises` with a mild knee removes knee-dominant patterns.
- [ ] **Step 2:** Replace the 0/1/2/3+ chips with Easy / Good / Hard (one tap, optional, same storage). Add "Something hurts" to the exercise `...` menu: pick the area (the 8 body parts), it saves the mild injury and opens Swap with candidates that spare that area; if none, offers Skip exercise.
- [ ] **Step 3: Ceiling:** in `prescribe`, an exercise whose pattern is banned by an active injury never gets a higher weight or more sets than last time (test).
- [ ] **Step 4:** Tests, typecheck. **Commit** `feat(player): effort taps and something hurts, with a 14-day ceiling`.

### Task 5: Plans fit experienced lifters (R46)

**Files:** `supabase/functions/_shared/planTree.ts` (`pickBlueprint`, `fillBlueprint`), `planTree.test.ts`, `app/lib/planCard.ts`, `app/workout-setup.tsx` plan card text

- [ ] **Step 1: Write the failing tests:** gym, 5 days, 24 months: a blueprint with 4 or 5 days (never 3) and no bodyweight squat in a main slot; when the requested days can't be met, `pickBlueprint` returns a `note` naming the days given and the reason ("5 days needs 2+ years; you have 1, so 4 days"); the setup card, the weekday step and the built plan all use the same day count.
- [ ] **Step 2:** In `fillBlueprint`, main slots for `place === 'gym'` and `training_months >= 12` require `loadable`. Fix the day count mismatch at its source (the setup card and generation must call the same `pickBlueprint`).
- [ ] **Step 3:** Tests, typecheck. **Commit** `fix(plan): experienced lifters get loaded mains and the days they asked for (R46)`.

### Task 6: Ask one thing at a time

**Files:** Create `app/lib/askQueue.ts` (+ test), `app/components/home/AskCard.tsx`; Home places it under the coach line.

**Interfaces:** `type Ask = 'where_food' | 'sleep_or_connect' | 'week1_checkin' | 'favourite_foods' | 'budget' | 'fasting_days'`; `nextAsk(i: { daysSinceStart: number; firstLunchLogged: boolean; answered: Ask[]; dismissedToday: boolean; sessionsDone: number }): Ask | null`. Order and timing from spec section 7: `where_food` after the first lunch log, `sleep_or_connect` on day 3, `week1_checkin` from day 7 (feel Easy/Right/Hard, weight, do the days still fit), then one of the rest per later day. At most one a day; "Not now" waits a day; three "Not now" stop that ask.
- [ ] **Step 1: Write the failing tests** for the order, the one-a-day rule and the three-strikes rule.
- [ ] **Step 2:** `AskCard` shows the question with answers as chips and Not now; answers save into `personalization_profile.asks` and the matching field (weight into `weight_logs`, feel into the next block's `too_hard`/`too_easy` reason, budget into `user_resources`).
- [ ] **Step 3:** Tests, typecheck. **Commit** `feat(inputs): ask one missing thing at a time`.

### Task 7: "What Coach's Pen knows about you"

**Files:** Create `app/app/pen-knows.tsx`, `app/lib/knownFacts.ts` (+ test); link from Profile and from the weekly review.

**Interfaces:** `knownFacts(profile, logs): { label: string; value: string; source: Source; age: string; editable: boolean; route?: string }[]` and `learningMeter(daysWithLogs: number): { days: number; of: 14; line: string }` ("Learning you: 4 of 14 days").
- [ ] **Step 1: Write the failing tests:** each fact has a source word and an age ("2 days ago"); missing facts read "Not yet" with where to add them; the meter caps at 14.
- [ ] **Step 2:** Screen: the meter on top, then the list grouped Body / Training / Food / Sleep; tapping an editable row opens its existing editor.
- [ ] **Step 3:** **Commit** `feat(inputs): show what the coach knows and how sure it is`.

### Task 8: L1 safety property tests

**Files:** Create `supabase/functions/_shared/safety.property.test.ts`, `supabase/functions/_shared/sim/random.ts` (seeded PRNG: `mulberry32(seed)`)

- [ ] **Step 1:** 2,000 random histories (seeded, so a failure prints its seed) through `prescribe`, `evaluateSession`, `applyRules` and the calorie step. Assert, every run: no load increase on an active-injury pattern; per-exercise weekly change within the ceiling; calorie change within 5 % and 100 kcal, never under 1,200, at most once in 14 days; no recovery-driven change without two signals.
- [ ] **Step 2:** Run; fix any rule that fails (that's a real bug: name it in the commit). **Commit** `test(engine): L1 safety ceilings hold over 2,000 random histories`.

### Task 9: L2 persona simulator

**Files:** Create `supabase/functions/_shared/sim/personas.json` (20 personas), `sim/run.ts`, `sim/run.test.ts`; script `"sim": "vitest run ../supabase/functions/_shared/sim"` and a writer that saves `docs/sim/<persona-id>.md`

**Personas (20):** cover goal (muscle, fat loss, strength, general) × place (gym, home, none) × level (new, 1 year, 3 years) × sex and age (including a woman 30+ and a person 45+) × diet (veg, eggetarian, non-veg, Jain) × food source (home, mess, hostel) × behaviour (steady, skips 1 in 3, sleeps 5-6 h, logs only workouts). Each persona fixes its seed.

**Interfaces:** `simulate(p: Persona, weeks = 12): Timeline` where `Timeline = { persona: string; days: { date: string; plan?: string; sets?: string; meals?: string; marks: string[]; unsafe: string[] }[] }`, built only from the real shared modules (`pickBlueprint`, `fillBlueprint`, `checkPlan`, `prescribe`, `evaluateSession`, `planDay`, `readTrends`, `applyRules`). Behaviour is deterministic from the seed. `toMarkdown(t: Timeline): string`: a readable week-by-week timeline for the trainer and nutritionist.
- [ ] **Step 1: Write the failing tests (the L2 pass rules):** every persona has 0 `unsafe` items; the first visible change (a mark or a prescription different from the plan) comes by session 2 or day 3; week 1 plans of any two personas that differ in goal, place or level are not identical.
- [ ] **Step 2:** Implement; write the 20 timelines to `docs/sim/`.
- [ ] **Step 3:** **Commit** `feat(eval): L2 persona simulator, 20 personas over 12 weeks`.

### Task 10: Review and hand-off

- [ ] Push, open the PR (base `main`). Phone: Review Focus lines 1 to 4 (line 5 is the simulator's test). Results in `C:\College\claww\SESSION-HANDOFF.md` as a new section.
- [ ] Owner step (not code): send `docs/sim/*.md` to the trainer and nutritionist for sign-off (spec 12, L2 pass rule).

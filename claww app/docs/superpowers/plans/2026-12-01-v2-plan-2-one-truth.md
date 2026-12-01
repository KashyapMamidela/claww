# Plan 2: one source of truth and the request storm Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every number reads the same on every screen and refreshes right after it changes, and a cold start or a finished workout stops firing dozens of duplicate requests.

**Architecture:** A tiny shared read cache (`lib/requestCache.ts`: in-flight dedupe, short time-to-live, invalidate by key prefix, a change signal screens subscribe to) sits under the hottest loaders in `lib/data.ts`; every write invalidates its keys; day-scoped keys carry the local day so midnight turns them over. Then each disputed number gets **one** pure function that every screen calls. No new dependency (the app has no query library; the existing `lib/profileStore.ts` pattern is generalised).

**Tech Stack:** Expo React Native, TypeScript, Supabase JS, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-coachman-adaptive-and-data-design.md` (section 3 principle 4 "one truth", section 11 "one truth" and performance budgets). Roadmap row 2. Findings: cluster 1 (B1, B2, B3, B4, B5, C3, R2, R9, R13, R15, R16, R31, R32, R35, R36, R51, R52, R62) and cluster 2 (R1, R7, R10, R11, R12). **R5 (player jank) moves to plan 9**: it needs on-device profiling without screen recording.

## Global Constraints

- Branch `v2/plan-2-one-truth` from `v2/plan-1-safety` (plan 1 is not merged yet); its PR targets `v2/plan-1-safety` until that merges, then `main`.
- No new dependencies. No schema changes (none are needed).
- Never show "AI"; numbers are computed by code, never by a model.
- Before every commit, in `claww app/app`: `npx tsc --noEmit` clean, `npx vitest run` all pass (baseline 1,067).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Spec budgets this plan works toward (measured on the phone in Task 9): cold start under 2.5 s to a usable Home; one request per table per screen focus.

## Review Focus

1. **Signing out and in as another account** must never show the previous account's cached rows. Test in Task 1 (`clearRequestCache`) and wired in Task 2 (teardown).
2. **A write that fails** (offline, RLS) must not leave the cache claiming the new value: invalidate, never write the cache optimistically. Test in Task 2.
3. **Midnight while the app is open**: day-scoped numbers (water, meals, Done card) switch to the new day within a minute. Test in Task 3.
4. **Two screens loading the same thing at once** (Home and the tab bar widget) share one request. Test in Task 1.
5. **A loader that throws** must not poison the cache: the next call fetches again. Test in Task 1.

---

### Task 1: The shared request cache

**Files:**
- Create: `app/lib/requestCache.ts`
- Test: `app/lib/requestCache.test.ts`

**Interfaces:**
- Produces:
  - `export function cachedRead<T>(key: string, ttlMs: number, load: () => Promise<T>, now?: number): Promise<T>` — returns the cached value while fresh; shares one in-flight promise between callers; a rejected load is not cached.
  - `export function invalidate(prefix: string): void` — marks every key starting with `prefix` stale and notifies subscribers.
  - `export function clearRequestCache(): void` — drops everything (sign-out) and notifies.
  - `export function subscribeRequestCache(listener: (prefix: string) => void): () => void`
  - `export const TTL = { profile: 5 * 60_000, day: 30_000, plan: 60_000 } as const`

- [ ] **Step 1: Write the failing tests**: two concurrent `cachedRead('a', 1000, load)` call `load` once; a second call within the TTL calls it zero more times; after `now + ttl + 1` it loads again; `invalidate('profile:')` makes `profile:u1` reload but not `day:u1:2026-12-01:water`; a rejected load rethrows and the next call loads again; `clearRequestCache()` makes every key reload; subscribers receive the invalidated prefix.
- [ ] **Step 2: Run** `npx vitest run lib/requestCache.test.ts` — expected FAIL (module missing).
- [ ] **Step 3: Implement** with a `Map<string, { value?: unknown; at: number; inflight?: Promise<unknown> }>`; no imports (so `lib/data.ts` and `lib/auth.ts` can both use it without cycles).
- [ ] **Step 4: Run** — expected PASS.
- [ ] **Step 5: Commit** `feat(data): shared request cache with dedupe, TTL and invalidation`.

### Task 2: Route the hottest reads through it (R12, R7, R10)

**Files:**
- Modify: `app/lib/data.ts` (readers and their writers), `app/lib/profileStore.ts`, `app/lib/auth.ts` (`forgetThisAccount`)
- Test: `app/lib/dataCache.test.ts` (mocks `./supabase` and counts calls)

**Interfaces:**
- Consumes: Task 1.
- Produces: keys `profile:<userId>`, `plan:<userId>` (latest workout), `day:<userId>:<YYYY-MM-DD>:<what>` for `meals`, `water`, `sleep`, `events`, `sets96h`. The local day comes from the existing `lib/dayKey.ts`.

- [ ] **Step 1: Write the failing tests** in `dataCache.test.ts` with a mocked supabase that counts `.from(table)` calls: calling `getProfile('u1')` three times concurrently and twice more in sequence makes **one** `profiles` call; after `invalidate('profile:')` the next call makes one more; a failed write (`saveWorkoutIntake` with the mock returning an error) still invalidates, so the next read reloads.
- [ ] **Step 2: Run** — expected FAIL.
- [ ] **Step 3: Wrap** `getProfile` (46 callers today, 21 fetches per cold start in the audit) and the day readers the Home, Train and Nutrition tabs call on focus (`getTodaysMealLogs`, `getTodaysWaterMl`, `getTodaysWaterLogs`, today's sleep, today's day events, the last-96-h sets, `getLatestWorkout`) in `cachedRead` with the keys above and `TTL.profile` / `TTL.day` / `TTL.plan`. Keep each function's signature and error handling. The offline write queue's merge (meals, water) stays in front of the cache: cache the server rows, merge the queue after.
- [ ] **Step 4: Invalidate after every write**: each `profiles` update calls `invalidate('profile:')` (replacing or alongside `invalidateProfile()`); meal, water, sleep, set, day-event and plan writes call `invalidate(\`day:${userId}:\`)` or `invalidate('plan:')`. Invalidate in a `finally` so failures invalidate too (Review Focus 2). `profileStore` keeps its API but reads through `getProfile`.
- [ ] **Step 5: Sign-out**: add `clearRequestCache` to `forgetThisAccount` in `lib/auth.ts` (Review Focus 1).
- [ ] **Step 6: Run** the new test and the full suite — expected PASS.
- [ ] **Step 7: Commit** `perf(data): dedupe and cache hot reads; invalidate on every write (R12, R7)`.

### Task 3: Screens refresh when their data changes, including at midnight (R13, R2, R9, R15)

**Files:**
- Create: `app/lib/useDataVersion.ts`, `app/lib/midnight.ts`
- Test: `app/lib/midnight.test.ts`
- Modify: `app/app/(tabs)/index.tsx`, `app/app/(tabs)/workouts.tsx`, `app/app/(tabs)/nutrition.tsx`, `app/app/(tabs)/tracker.tsx`, `app/app/_layout.tsx`

**Interfaces:**
- Produces:
  - `export function useDataVersion(prefixes: string[]): number` — a counter that bumps when any matching prefix is invalidated; screens add it to their load effect's dependencies.
  - `export function msUntilNextLocalMidnight(now: Date): number`
  - `export function startMidnightRollover(onMidnight: () => void, now?: () => Date): () => void` — schedules a timeout to the next local midnight (+1 s), calls back, reschedules; also checks on app foreground (`AppState`) whether the day changed.

- [ ] **Step 1: Write the failing tests**: `msUntilNextLocalMidnight(new Date(2026, 11, 1, 23, 59, 30))` is `30_000`; with fake timers, `startMidnightRollover` calls back once after crossing midnight and again after the next one; the returned stop function prevents further calls.
- [ ] **Step 2: Run** — expected FAIL.
- [ ] **Step 3: Implement** both files.
- [ ] **Step 4: Root layout** starts the rollover with `() => invalidate('day:')`.
- [ ] **Step 5: Screens**: Home, Train, Nutrition and Progress add `useDataVersion(['day:', 'plan:', 'profile:'])` (Nutrition: `'day:'`, `'profile:'`) to the dependencies of the loaders that today run only on focus, so a quick-logged water (R13), a finished session (R2, R9) or midnight (R15) refreshes the screen that is already open. Keep the focus reloads.
- [ ] **Step 6: Run** tests and typecheck — expected PASS, clean.
- [ ] **Step 7: Commit** `fix(state): open screens refresh after writes and at midnight (R13, R2, R9, R15)`.

### Task 4: One count of this week's sessions (B1, C3, R32)

**Files:**
- Modify: `app/lib/weekReview.ts` (owner of `sessionsDoneThisWeek`), `app/lib/recapStory.ts` / `app/app/recap.tsx`, `app/components/tracker/TrackerBody.tsx` (`weekSessions`, line 127), `app/lib/letter.ts`
- Test: `app/lib/weekReview.test.ts`

**Interfaces:**
- Produces: `sessionsDoneThisWeek(events, start, planned): number` stays the single definition: a session counts once per local day with a `completed` day event, capped at `planned`.

- [ ] **Step 1: Write the failing test** reproducing R32: events for one completed day plus sets logged on a second day without a completed event → `sessionsDoneThisWeek` is 1, and a new `weekSessionsForTracker(...)` adapter used by Progress returns the same 1 (today Progress counts training days with any set: 2).
- [ ] **Step 2: Run** — expected FAIL.
- [ ] **Step 3: Route** Progress's "THIS WEEK" number, the recap and the weekly letter through `sessionsDoneThisWeek` (Progress keeps its 7-day dot strip, but the big number and its line come from the shared count). Grep `weekDays.filter(Boolean)` and `sessionsDone` to find every place; each must call the shared function.
- [ ] **Step 4: Run** tests — expected PASS. **Step 5: Commit** `fix(numbers): one count of this week's sessions (B1, C3, R32)`.

### Task 5: One session summary: minutes and planned sets (B2, R35, R36)

**Files:**
- Modify: `app/lib/sessionRecap.ts` (owner), `app/lib/workoutDayState.ts`, `app/components/PastDayCards.tsx`, `app/components/moments/MomentHost.tsx`, `app/app/(tabs)/index.tsx`, `app/app/(tabs)/workouts.tsx`, `app/lib/dailyGoal.ts`
- Test: `app/lib/sessionRecap.test.ts`

**Interfaces:**
- Produces: `export function sessionSummary(input: { sets: { completedAt: string; done: boolean }[]; plannedSetsAtStart: number; startedAt: string; endedAt: string | null }): { minutes: number; setsDone: number; setsPlanned: number }` — minutes = start to end (or to the last set when the end is missing), rounded; planned = the count **frozen when the session started**, so adding an exercise later never rewrites a finished session (R36).

- [ ] **Step 1: Write the failing tests** from the audit: one session shown as 42 / 35 / 37 minutes gives one value on every path; a finished "2 of 10" stays "2 of 10" after an exercise is added to the plan.
- [ ] **Step 2: Run** — expected FAIL.
- [ ] **Step 3: Implement** `sessionSummary`; store `plannedSetsAtStart` where the session's start is already recorded (the `workout_day_events` row or the live-session snapshot; reuse the field if one exists, else keep it in the snapshot and the `completed` event's existing JSON). Every screen that prints minutes or "x of y sets" for a session calls `sessionSummary` (grep `durationMinutes`, `plannedSets`, `setsPlanned`, `totalSets`).
- [ ] **Step 4: Run** — expected PASS. **Step 5: Commit** `fix(numbers): one session summary for minutes and planned sets (B2, R35, R36)`.

### Task 6: One daily calorie target (B4, R52, R16)

**Files:**
- Create or modify: `app/lib/nutritionLogic.ts` (owner)
- Modify: `app/app/(tabs)/index.tsx`, `app/app/(tabs)/nutrition.tsx`, `app/lib/dailyGoal.ts`, `app/lib/widgetSnapshot.ts`, `app/app/diary.tsx`, `app/app/scan-check.tsx`, `app/lib/penData.ts`
- Test: `app/lib/nutritionLogic.test.ts`

**Interfaces:**
- Produces: `export function dailyCalorieTarget(profile: Profile | null): { kcal: number; protein: number; source: 'saved' | 'none' }` — the saved nutrition target when present, else `source: 'none'` and **no invented 2,000 kcal**; every screen shows "Set your target" for `'none'` (R52). The plan's day total is the sum of the planned meals and is labelled as the plan, never as the target (R16).

- [ ] **Step 1: Write the failing tests**: a profile with a saved 2,758 kcal target → 2,758 everywhere; a profile with none → `source: 'none'` (today Home says "no target" while Food invents 2,000); the plan total after logging a 92 kcal chai does not change the target.
- [ ] **Step 2: Run** — expected FAIL.
- [ ] **Step 3: Route** all 37 reads found by grepping `calorieTarget|kcalTarget|targetKcal|daily_calories` through `dailyCalorieTarget`.
- [ ] **Step 4: Run** — expected PASS. **Step 5: Commit** `fix(numbers): one daily calorie target, no invented default (B4, R52, R16)`.

### Task 7: One burned number and one sleep/recovery reading (R62, R31, R51)

**Files:**
- Modify: `app/lib/dayStats.ts` (owner of `burnedKcal`), `app/app/workout-complete.tsx`, `app/app/recap.tsx`, `app/lib/sessionRecap.ts`, `app/components/tracker/TrackerToday.tsx`, `app/lib/sleepTarget.ts`, `app/lib/dailyGoal.ts`, `supabase/functions/_shared/recovery.ts`
- Test: `app/lib/dayStats.test.ts`, `app/lib/dailyGoal.test.ts`, `supabase/functions/_shared/recovery.test.ts`

**Interfaces:**
- Produces: `export function sessionKcal(i: { weightKg: number | null; minutes: number; met: number }): number` in `dayStats.ts`, used by the Done card, the recap and Home's Burned, so a session adds the same number everywhere (R62: 10 / 126 / ~50 today).

- [ ] **Step 1: Write the failing tests**: one 6-minute session at 70 kg gives the same kcal from the Done card path, the recap path and the Home path; Progress and Home read last night's sleep from the same loader key (`day:<user>:<date>:sleep`) so "not logged" and "6.5 h" can't coexist (R31); one sleep log with nothing else logged does not lift Recovery to 100 or the daily goal from 18 % to 46 % (R51): recovery needs two inputs before it shows a score, otherwise "Learning".
- [ ] **Step 2: Run** — expected FAIL.
- [ ] **Step 3: Implement** `sessionKcal`; route the three burned paths through it; point Progress's sleep at the shared loader; in `computeRecoveryScore` return no score (and the UI "Learning") when only one input exists, and leave Recovery out of the Daily Goal average until it has a score (the existing "left out until there is a score" rule).
- [ ] **Step 4: Run** — expected PASS. **Step 5: Commit** `fix(numbers): one burned number; sleep and recovery agree (R62, R31, R51)`.

### Task 8: Home and Train paint once, in place (R11, B3, R1, B5)

**Files:**
- Modify: `app/app/(tabs)/index.tsx`, `app/app/(tabs)/workouts.tsx`, `app/app/(tabs)/nutrition.tsx`, `app/lib/format.ts`
- Test: `app/lib/format.test.ts`

- [ ] **Step 1: Write the failing test** for B5: the meal status line for a skipped breakfast reads `Breakfast · skipped`, with no time and no repeated words (today `Breakfast · 11:27 pm · skipped`); add `mealStatusLine(meal)` to `lib/format.ts`.
- [ ] **Step 2: Run** — expected FAIL; **Step 3: Implement** and use it in Nutrition.
- [ ] **Step 4: Home**: render the skeleton for the whole page until the first batch of cached reads resolves (Task 2 makes that one round), then the full content at once; reserve fixed heights for the hero and rings so nothing below jumps (R11, B3).
- [ ] **Step 5: Train**: show the skeleton on the first frame instead of a blank black page (R1); the cached plan (Task 2) makes later opens instant.
- [ ] **Step 6: Run** typecheck and tests. **Step 7: Commit** `fix(ui): Home and Train paint once without jumps; skipped meal line (R11, B3, R1, B5)`.

### Task 9: Prove it on the phone and hand over

- [ ] **Step 1: Run** `npx tsc --noEmit` and `npx vitest run` — clean, count above 1,067.
- [ ] **Step 2: Phone check** with the dev client (Metro + `adb reverse`): with Supabase's API log open, cold-start the app and count requests (audit: 86; target: one per table, about 15); finish a workout and count again (audit: 80); quick-log water on Home and see it change at once; leave the app open across midnight (or set the phone clock) and see Home turn over; compare sessions this week on Progress, the recap and the weekly review; compare minutes and sets of one session on Home, Train and the Done card; compare calories on Home and Food.
- [ ] **Step 3: Re-run** the round-2 use cases that found these bugs (UC19, UC26-UC29, UC38, UC39, UC42) with `audit2/a2.py` if the phone is connected; note results in `docs/open-items.md` and `SESSION-HANDOFF.md`.
- [ ] **Step 4: Push and open the PR** (base `v2/plan-1-safety`) when the owner says.

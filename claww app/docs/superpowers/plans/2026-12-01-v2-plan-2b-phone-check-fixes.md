# v2 Plan 2b: phone-check fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (Native: one session does every task, one review at the end). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the four gaps the Plan 2 phone check found, on the same branch as PR #46, so Plan 2 can merge.

**Architecture:** No new systems. Extend Plan 2's request cache (`lib/requestCache.ts`, `cachedQuery`, `invalidate`) to the loaders that still skip it, and fix two display rules in pure modules that already have tests.

**Tech Stack:** Expo React Native, TypeScript, Supabase JS, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-coachman-adaptive-and-data-design.md` sections 3 (one truth) and 11 (performance). Phone-check evidence: `C:\College\claww\SESSION-HANDOFF.md` section 11 (outside the repo, never copy it in).

**Branch:** `v2/plan-2-one-truth` (PR #46). Every commit is pushed there.

## Global Constraints

- Public repo: never commit keys, `.env`, personal data, audit files or the handoff file.
- Never show "AI" in the UI. Plain words in every message.
- Pure logic goes in modules with no React Native imports, so Vitest can load them (`data.ts`, `dataVersion.ts`, `dayKey` cannot be imported in tests).
- Cache keys are table-first: `<table>:<userId>:<scope>`, so `invalidate('<table>:')` clears them.
- TTLs: use `TTL.day` (30 s) for today's rows, `TTL.plan` (60 s) for plan rows, `TTL.profile` (5 min) for the exercise catalog.
- Run from `claww app/app`: `npx tsc --noEmit` and `npm test -- --run` must both pass before each commit.
- Do not touch code the task doesn't need.

## Review Focus

- A write while a cached read is in flight: the stale result must not overwrite the invalidation (the generation check in `cachedRead` already covers this; new keys must go through it, never a side map).
- A session finished on a day that has no planned session: every screen says Done, not Rest.
- No sleep logged: no screen shows a whole-body recovery band.
- Two fast taps on water +: exactly two rows; one tap: exactly one row, even if a flush runs at the same moment.
- Midnight turnover: day-scoped keys include the local day, so a new day never reads yesterday's cache.

---

### Task 1: Cache the loaders that still repeat

Phone check counts (cold start): workout_logs 9, meal_logs 6, pen_marks 6, exercises 4, workouts 3, sleep_logs 3, workout_day_events 3. Target: one read per table per screen load.

**Files:**
- Modify: `lib/data.ts`, `lib/penData.ts`, `lib/adaptiveData.ts`, `lib/trackerData.ts`, `app/recap.tsx` (only the reads on the cold-start and finish-workout paths)
- Modify: the matching write paths so each table you cache is invalidated (`invalidate('<table>:')`), the way Plan 2 did for meal_logs
- Test: `lib/requestCache.test.ts`

**Interfaces:**
- Consumes: `cachedQuery(key, ttlMs, load)`, `invalidate(prefix)`, `TTL` from `lib/requestCache.ts`.
- Produces: nothing new; same function signatures, now cached.

- [ ] **Step 1:** List every uncached `.from('workout_logs' | 'meal_logs' | 'pen_marks' | 'exercises' | 'workout_day_events' | 'workouts' | 'sleep_logs')` read in the files above (`grep -n "from('"`). Mark which run on cold start (Home, Train, Food, Progress, appState) and after Finish (workout-complete, recap, penData). Leave the rest.
- [ ] **Step 2: Write the failing test** `it('two callers with the same key in the same tick share one load')` and `it('invalidate(table) makes the next read load again')` in `requestCache.test.ts`, if not already covered. Run: `npm test -- --run lib/requestCache.test.ts`.
- [ ] **Step 3:** Wrap each marked read in `cachedQuery` with a table-first key that includes everything the query filters on (user id, day or range, ids). Two readers of the same rows must build the same key, so put the key builder next to the reader and reuse it.
- [ ] **Step 4:** For each table now cached, check every write to it calls `invalidate('<table>:')` after success (also in `writeQueueRuntime` and `setQueueRuntime`, already done for queued tables).
- [ ] **Step 5:** `npx tsc --noEmit` and `npm test -- --run`: all pass.
- [ ] **Step 6: Commit** `fix(perf): cache the remaining cold-start loaders (phone check)`.

### Task 2: A session done today always reads Done

Bug: Home's TODAY tile said Rest while the card below said Legs done (session finished on a day with nothing planned).

**Files:**
- Modify: `lib/todayLine.ts` (`sessionTile`), `lib/dailyGoal.ts` (`workoutRow`)
- Test: `lib/todayLine.test.ts`, `lib/dailyGoal.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
expect(sessionTile({ planned: false, done: true, usualMinutes: null, name: 'Legs' })).toEqual({ value: 'Done', sub: 'Legs' });
expect(workoutRow({ planned: false, completed: true, setsDone: 3, setsPlanned: 19 } as WorkoutToday, 'Legs').value).toBe('Done');
```

- [ ] **Step 2:** Run, see both fail.
- [ ] **Step 3:** In both functions check done/completed before planned. Also check the Workout ring's fill uses the same order (Home passes `pct` in `app/(tabs)/index.tsx` near line 790: Rest and Done are both 100, so only the label changes).
- [ ] **Step 4:** Tests and typecheck pass.
- [ ] **Step 5: Commit** `fix(ui): a session done today reads Done, never Rest`.

### Task 3: One recovery rule on every screen

Bug: Train said "recovery is moderate today" while Home showed "-" and Progress "no data" (no sleep logged). Plan 2 rule: no whole-body score without two inputs (`recoveryKnown` in `lib/dailyGoal.ts`).

**Files:**
- Find: `grep -rn "moderate\|recovery" app/(tabs)/workouts.tsx components/workouts lib/coachLine.ts lib/planMarks.ts lib/muscleRecovery.ts` and the Train screenshot text "recovery is moderate today"
- Modify: the pure function that builds that sentence
- Test: that function's test file

- [ ] **Step 1:** Find where the sentence is built. If it is a per-muscle score (a different measure), it must name the muscle ("Legs are still recovering"), never "recovery is X today". If it is a whole-body band, it must use `useAppState().recovery` (the same value Home shows) and say nothing when that is null.
- [ ] **Step 2: Write the failing test**: with no whole-body score, the sentence contains no "recovery is"; with a score of 55 it matches Home's band word.
- [ ] **Step 3:** Fix, run tests and typecheck.
- [ ] **Step 4: Commit** `fix(numbers): Train follows the same recovery rule as Home`.

### Task 4: Water quick-log sends one write per tap

Phone check: two POSTs one second apart after one tap on Home's water +, and 2 water rows on the account from the first cold start.

**Files:**
- Investigate: `components/WaterRow.tsx` (`add`, lines ~60-70 and ~113), `lib/data.ts` (`logWaterEntry`), `lib/writeQueueRuntime.ts` (`flushPendingWrites`), `lib/writeQueue.ts` / `lib/setQueue.ts` (`flush`)
- Test: `lib/setQueue.test.ts` (or `lib/writeQueue.test.ts`)

- [ ] **Step 1:** Use superpowers:systematic-debugging. Decide which it is: (a) one tap fires `add` twice (PressScale plus long-press), (b) the enqueue sends at once and a NetInfo/AppState flush sends the same item again at the same moment (same client id: the second is ignored by `ignoreDuplicates`, so one row), or (c) two different client ids for one tap (two rows, a real bug).
- [ ] **Step 2: Write the failing test** for the cause found. For (b): `it('flush called twice at once sends each item once')`: start two `flush()` calls without awaiting, then assert the sender ran once per item. For (a) or (c): a test on the pure part that hands out the client id.
- [ ] **Step 3:** Fix at the root. For (b): make `flush` single-flight (a second call while one runs returns the running promise).
- [ ] **Step 4:** Tests and typecheck pass.
- [ ] **Step 5: Commit** `fix(data): one write per water tap`.

### Task 5: Re-check on the phone and hand off

- [ ] **Step 1:** Push the branch: `git push`. Metro + `adb reverse tcp:8081 tcp:8081`, reload the dev client.
- [ ] **Step 2:** Count Supabase requests (edge logs, same account) on a cold start and after Finish. Expected: below 49 and 56, and no table read more than twice on a cold start.
- [ ] **Step 3:** Check: finish a session on a rest day: Home tile says Done; no sleep logged: no screen shows a recovery band; one tap on water +: one row.
- [ ] **Step 4:** Add the results to `C:\College\claww\SESSION-HANDOFF.md` as section 12 (outside the repo, not committed).

# v2 Plan 3b: follow-ups from plans 2 and 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Close the small gaps the Plan 2 and 3 checks left, so every number agrees and no screen hangs after the network returns.

**Architecture:** Fixes in existing modules; each rule in a pure, tested function. No new systems, no schema change.

**Tech Stack:** Expo React Native, TypeScript, Supabase JS, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-coachman-adaptive-and-data-design.md` sections 3 and 11. Evidence: `C:\College\claww\PLAN3-VERIFY-REPORT.md` and handoff sections 12-14 (outside the repo, never copy them in).

**Branch:** `v2/plan-3b-followups` from `main`. PR base `main`.

## Global Constraints

- Public repo: never commit keys, `.env`, personal data, audit or handoff files.
- No "AI" in the UI; plain words.
- Pure logic in modules with no React Native imports. Run from `claww app/app`: `npx tsc --noEmit` and `npm test -- --run` before each commit.
- Only touch the files a task names, plus their tests.

## Review Focus

- Network returns while Home is loading: Home shows saved numbers at once and fresh ones within about 15 s, never a 25 s blank.
- A scan-plate check or photo upload is never cut off by the new read timeout.
- A set whose first send hung and later succeeded still earns its XP exactly once.
- The same session shows the same minutes on Home, Train, the session intro and the Done card.
- Quick log > Barcode opens the camera or the permission screen, never a blank grey screen.

---

### Task 1: Every read has a timeout

**Files:** `lib/offlineFetch.ts`, `lib/offlineFetch.test.ts`

**Interfaces:** `offlineFetch(realFetch, isOffline, timeoutMs = 15000)`; requests whose URL contains `/functions/v1/` or `/storage/v1/` are not timed (they have their own limits).

- [ ] **Step 1: Write the failing tests:** a fetch that never resolves rejects with `name === 'AbortError'` after `timeoutMs` (fake timers); a `/functions/v1/scan-plate` URL is not timed; a caller's own `signal` still aborts the request.
- [ ] **Step 2:** Implement with `AbortController`, chaining the caller's `signal`. Keep the instant offline rejection.
- [ ] **Step 3:** Tests and typecheck pass. **Commit** `fix(offline): every database read gives up after 15 s and falls back to the saved copy`.

### Task 2: XP for a send that answered late

**Files:** `lib/setQueue.ts` (`sendWithTimeout`), `lib/setQueue.test.ts`

- [ ] **Step 1: Write the failing test:** the send resolves `'inserted'` after the timeout fired; `onInserted` is called once for that item, and a later retry that returns `'duplicate'` does not call it again.
- [ ] **Step 2:** When the timer has fired and the abandoned send later resolves `'inserted'`, call `onInserted(item)` and remove the item from the queue.
- [ ] **Step 3:** Tests pass. **Commit** `fix(offline): a set that saved late still earns its XP once`.

### Task 3: One session-minutes formula

Train's card uses `sets * 130 s + 5 min` (`app/(tabs)/workouts.tsx:396` and `:713`), the session intro uses its own `stats.minutes` (`components/player/SessionIntro.tsx`), and `lib/planStory.ts dayMinutes` is a third. Phone: Train "~48 min" vs intro "~43 min" for the same Legs day.

**Files:** `lib/planStory.ts` (keep `dayMinutes(day: PlanDay): number` as the one formula: per set 40 s work + that exercise's rest from `restSecondsFor`, plus 5 min warm-up, the same as `checkPlan` in `_shared/planTree.ts`), `app/(tabs)/workouts.tsx`, `components/player/SessionIntro.tsx`, `components/home/SessionCard.tsx` (whichever computes its own), `lib/planStory.test.ts`

- [ ] **Step 1: Write the failing test:** `dayMinutes` of a 20-set day with known rests equals the planTree estimate for the same day.
- [ ] **Step 2:** Every screen calls `dayMinutes`. `grep -rn "130) / 60" app components` returns nothing.
- [ ] **Step 3:** Tests and typecheck pass. **Commit** `fix(numbers): one formula for a session's minutes`.

### Task 4: Burned on Home vs the Done card

Rule (decided): Home is the day: Burned, sets and minutes are today's totals, including every session. The Done card (`app/workout-complete.tsx`) is that one session and its kcal label says "this session".

**Files:** `app/workout-complete.tsx`, the Home Done card in `components/home/SessionCard.tsx`, their pure helpers' tests

- [ ] **Step 1:** Check what each shows after two sessions in a day (phone report: Home Burned 69 vs card numbers of the latest session). The Home card's kcal, if shown, uses the same day total as the Burned tile (`lib/dayStats.ts`).
- [ ] **Step 2: Write the failing test** for whichever helper decides it, then fix. Add the "this session" label on the Done card.
- [ ] **Step 3:** **Commit** `fix(numbers): Home shows the day, the Done card shows the session`.

### Task 5: Grey screen after Quick log > Barcode

**Files:** investigate `app/barcode.tsx` (camera permission branch), the Quick log sheet that opens it

- [ ] **Step 1:** superpowers:systematic-debugging. Reproduce on the phone: + > Barcode. Likely the screen renders nothing while `useCameraPermissions()` is still `null` (first frame) or the camera fails to start.
- [ ] **Step 2:** Show a dark screen with a spinner and the Back tile while permission is unknown; if the camera reports a mount error, show "Camera didn't start" with Try again, Type the number and Search by name.
- [ ] **Step 3:** Put the state choice in a pure helper with a test. **Commit** `fix(barcode): never a blank screen while the camera starts`.

### Task 6: Phone check and hand-off

- [ ] Push, open the PR (base `main`). Check each Review Focus line on the phone. Results go in `C:\College\claww\SESSION-HANDOFF.md` as section 15 (outside the repo).

**Deferred to Plan 9 (performance budgets):** merging the repeated per-table reads into one load per screen (cold start 39 requests).

# v2 Plan 3: offline and dead ends Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (Native: one session does every task, one review at the end). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The app works with no signal and never leaves the user on a screen with no next step.

**Architecture:** Keep the last good profile on the phone so start-up and Food work offline; make every network lookup (barcode, plate scan) answer with a clear status within a timeout; give every empty or failed screen a way forward. Pure rules in import-free modules with tests; screens only wire them.

**Tech Stack:** Expo React Native, TypeScript, Supabase JS, AsyncStorage, NetInfo, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-coachman-adaptive-and-data-design.md` sections 3 (never a dead end) and 11 (states). Findings: R79, R80, R81, R82, R83, R84, R49, R21, R55, X1, BC1, BC2, BC3 (details in `C:\College\claww\audit2\handoff\data\findings_master.csv`, outside the repo, never copy it in).

**Branch:** `v2/plan-3-offline`, cut from the tip of `v2/plan-2-one-truth` after Plan 2b is done. PR base: `v2/plan-2-one-truth`.

## Global Constraints

- Public repo: never commit keys, `.env`, personal data, audit files or the handoff file.
- Never show "AI" in the UI. Messages in plain words, say what happened and what to do next.
- No schema change in this plan. If one becomes necessary, it goes in `database/schema.sql`, idempotent, and the owner applies it.
- Pure logic in modules with no React Native imports (Vitest cannot load `data.ts`, `dataVersion.ts`, `dayKey`).
- Network timeouts: 8 s for a barcode lookup, 20 s for a plate check.
- Every screen this plan touches has a visible back or next action, at least 44 px tall.
- Run from `claww app/app`: `npx tsc --noEmit` and `npm test -- --run` pass before each commit.

## Review Focus

- Signed in, airplane mode, app force-stopped and opened: Home with the last known numbers, never onboarding (R79).
- Brand-new account, offline, no cached profile: a "No connection" screen with Retry, never onboarding and never a blank screen.
- A queued set during a live session reaches the database within seconds of the network returning, not only at Finish (R83).
- A barcode with a bad check digit held in frame: the screen says so within about 3 s and offers Enter the number (R21).
- Online after an app restart, search for "sambar" and "chai": both found (R55).

---

### Task 1: Start-up decides from the last known state, not from a failed fetch (R79)

**Files:**
- Create: `lib/startRoute.ts`, `lib/startRoute.test.ts`
- Modify: `lib/auth.ts` or wherever `isOnboardingComplete` lives (return `boolean | null`, null = could not reach the server), `app/_layout.tsx` (`resolveSession`, `AuthState` gets `'offline'`), a new `app/offline.tsx` screen

**Interfaces:**
- Produces: `startRoute(i: { fetched: boolean | null; cachedComplete: boolean | null }): 'app' | 'onboarding' | 'offline'`; AsyncStorage key `claww.onboarded.<userId>` = `'1'` once onboarding is known complete.

- [ ] **Step 1: Write the failing tests**

```ts
expect(startRoute({ fetched: true, cachedComplete: null })).toBe('app');
expect(startRoute({ fetched: false, cachedComplete: true })).toBe('onboarding'); // the server is the truth when it answers
expect(startRoute({ fetched: null, cachedComplete: true })).toBe('app');
expect(startRoute({ fetched: null, cachedComplete: null })).toBe('offline');
expect(startRoute({ fetched: null, cachedComplete: false })).toBe('offline');
```

- [ ] **Step 2:** Run, see them fail. Implement. Make `isOnboardingComplete` return null on a network or fetch error (not false). In `resolveSession`, read the cached flag, call `startRoute`, write the flag when the answer is `true`. `ensureProfileRow` must not block or throw offline.
- [ ] **Step 3:** `app/offline.tsx`: "No connection. CLAWW needs the internet the first time you open it." with Retry (re-runs `resolveSession`) and Sign out. Route `'offline'` there.
- [ ] **Step 4:** Tests and typecheck pass. **Commit** `fix(offline): start from the last known state, never onboarding (R79)`.

### Task 2: Profile, targets and meal plan offline (R80)

**Files:**
- Modify: `lib/profileStore.ts` (add a persisted layer), `lib/profile.ts` (`useProfile`), Food tab header (`app/(tabs)/nutrition.tsx`)
- Test: `lib/profileStore.test.ts`

**Interfaces:**
- Produces: `persistProfile(userId: string, value: unknown): Promise<void>`, `loadPersistedProfile<T>(userId: string): Promise<T | null>` in `profileStore.ts` (AsyncStorage key `claww.profile.<userId>`; pass storage in as a parameter or keep the AsyncStorage call in a thin runtime file so the pure part stays testable). `clearProfileCache()` also removes it.

- [ ] **Step 1: Write the failing tests**: a persisted profile is returned when the fetch fails; a successful fetch overwrites it; sign-out clears it.
- [ ] **Step 2:** Implement. `getProfile` writes the persisted copy after each good fetch and falls back to it on error. Targets (`dailyTargets`) and the meal plan are built from the profile, so they follow.
- [ ] **Step 3:** Food shows a small "Offline · last saved targets" tag when `useOfflineStatus().offline` is true, never "Set up your meals" or 2,000 kcal for a user who has a saved setup.
- [ ] **Step 4:** Tests and typecheck pass. **Commit** `fix(offline): keep the last profile and targets on the phone (R80)`.

### Task 3: Queued sets send as soon as the network returns (R83)

**Files:**
- Investigate: `lib/setQueueRuntime.ts` (`useSetQueueFlusher`, mounted in `lib/workoutSession.tsx:172`), `lib/setQueue.ts` (`flush`), `lib/writeQueueRuntime.ts` (`useOfflineStatus`, banner text), `components/OfflineBanner.tsx`
- Test: `lib/setQueue.test.ts`

- [ ] **Step 1:** Use superpowers:systematic-debugging. Phone evidence: network back at 21:21, banner "Sending 5 saved items" for 3+ minutes, 0 rows until Finish. Find what holds the flush (a NetInfo event that never fires `isConnected` true, a flush that stops after one error, a lock held by the session).
- [ ] **Step 2: Write the failing test** for the cause, plus `it('a failed send does not stop the next flush')`.
- [ ] **Step 3:** Fix at the root. Also flush on a 30 s interval while items are waiting and the app is active (backstop for a missed NetInfo event).
- [ ] **Step 4:** After a successful send, call `invalidate` for the table (already in place) so screens refetch. Banner: "Sent" for 2 s when the count reaches 0.
- [ ] **Step 5:** Tests and typecheck pass. **Commit** `fix(offline): queued sets send when the network returns (R83)`.

### Task 4: Barcode lookup answers with a status (BC1, BC3, R82)

**Files:**
- Modify: `lib/barcode.ts`
- Test: `lib/barcode.test.ts`

**Interfaces:**
- Produces:
  - `type BarcodeResult = { status: 'found'; product: BarcodeProduct } | { status: 'no_nutrition'; name: string } | { status: 'not_found' } | { status: 'offline' } | { status: 'invalid' }`
  - `lookupBarcode(code: string, fetchImpl = fetch, timeoutMs = 8000): Promise<BarcodeResult>` (replaces the `BarcodeProduct | null` return; update every caller)
  - `ean13Valid(code: string): boolean` (also accepts EAN-8 and UPC-A by their own check digit)
  - `classifyOff(code: string, json: any): BarcodeResult` (pure: product with name but no kcal is `no_nutrition`)

- [ ] **Step 1: Write the failing tests**: `ean13Valid('8941966191542')` is false and `ean13Valid('8941966191543')` is true; KitKat-style JSON with a name and no energy gives `no_nutrition` with the name; status 0 gives `not_found`; a fetch that rejects gives `offline`; a fetch that never resolves gives `offline` after the timeout (fake timers); an invalid check digit gives `invalid` without calling fetch.
- [ ] **Step 2:** Implement with `AbortController` for the timeout. Tests and typecheck pass.
- [ ] **Step 3: Commit** `fix(barcode): lookup returns found, no nutrition, not found, offline or invalid (BC1, BC3, R82)`.

### Task 5: The barcode screen always answers (R84, R21, BC2)

**Files:**
- Modify: `app/barcode.tsx`
- Create: `lib/customBarcodes.ts` (+ test) for labels the user typed

**Interfaces:**
- Consumes: `lookupBarcode`, `ean13Valid` (Task 4).
- Produces: `saveCustomBarcode(code: string, label: { name: string; kcal: number; protein: number; carbs: number; fat: number }): Promise<void>` and `getCustomBarcode(code)`, per 100 g, AsyncStorage key `claww.customBarcodes.v1`; `lookupBarcode` callers check it first.

- [ ] **Step 1: Write the failing tests** for `customBarcodes`: save then get returns the label; values below 0 or kcal above 900 per 100 g are refused.
- [ ] **Step 2:** Screen, one answer per status:
  - `found`: as today.
  - `no_nutrition`: "Found <name>, but it has no nutrition info." Buttons: Enter the label, Search by name.
  - `not_found`: "Not in our database yet." Buttons: Enter the label (kcal, protein, carbs, fat per 100 g, saved for the next scan), Search by name, Describe it.
  - `offline`: "No connection. Barcode lookup needs the internet." Buttons: Search by name (works offline), Try again.
  - `invalid`: "This code looks damaged. Try again or type the number." Buttons: Type the number, Search by name.
  - Nothing read after 8 s with the camera open: a hint row "Having trouble?" with Type the number and Search by name. Back is always visible.
- [ ] **Step 3:** Tests and typecheck pass. **Commit** `fix(barcode): every scan gets an answer and a next step (R84, R21, BC2)`.

### Task 6: The plate check works or says why (R81)

**Files:**
- Modify: `app/scan.tsx`, `app/scan-check.tsx` (and `lib/scanner.ts` if the request lives there)

- [ ] **Step 1:** Offline (`useOfflineStatus().offline`): "Check my plate" is disabled with the note "No connection. Log it by name, or take the photo again when you're back online." and a Log by name button that opens food search.
- [ ] **Step 2:** Online: a spinner while waiting; after 20 s or an error, "That took too long. Try again or log it by name." with both buttons. A second tap while a check runs does nothing.
- [ ] **Step 3:** Put the timeout rule in a pure helper (`scanOutcome(elapsedMs, result)`) with a test.
- [ ] **Step 4:** Tests and typecheck pass. **Commit** `fix(scan): the plate check answers offline and on timeout (R81)`.

### Task 7: Search sees every food when online (R55)

**Files:**
- Modify: `lib/foodDb.ts` (`loadFoods`, lines ~83-105)
- Test: `lib/foodLookup.test.ts` or new `lib/foodDb.logic.test.ts` (pure part)

**Interfaces:**
- Produces: `chooseFoodList(i: { online: Food[] | null; cached: Food[] | null }): Food[]`: the full online list when the fetch worked, else the cached 200, else `[]`.

- [ ] **Step 1: Write the failing test**: with an online list of 362 and a cache of 200, the result has 362; with online null, it is the 200.
- [ ] **Step 2:** `loadFoods`: fetch all foods online every time it runs with no fresh full list in memory (the table is about 362 rows); keep the 200 most-used in AsyncStorage only as the offline fallback; the 24 h age applies to that fallback only.
- [ ] **Step 3:** Tests and typecheck pass. **Commit** `fix(food): search uses every food online, the 200 only offline (R55)`.

### Task 8: No more dead ends (X1, R49)

**Files:**
- Modify: `app/workout-setup.tsx` (loading guard near lines 90-145), food pick "Nothing found" state (`components/nutrition/FoodSearchSheet.tsx` or `app/scan-check.tsx`, wherever the text is), `app/workout-complete.tsx`

- [ ] **Step 1:** Workout setup (R49): while `useProfile` loads, show `Skeleton`; if loading fails or there is no profile after 10 s, show `ErrorCard` "Couldn't load your details." with Retry and a visible Back button. Never a blank screen. Reproduce first: Train > ... > Change days or goal on a fresh account.
- [ ] **Step 2:** "Nothing found" in food pick: add Describe it and Add it yourself buttons (the same ones search already offers elsewhere; reuse them).
- [ ] **Step 3:** Workout complete with no session data: "Nothing to show for this session." with Back to Train.
- [ ] **Step 4:** Typecheck and tests pass. **Commit** `fix(ux): every empty or failed screen offers a next step (X1, R49)`.

### Task 9: Phone check offline and hand off

- [ ] **Step 1:** Push `v2/plan-3-offline`, open the PR with base `v2/plan-2-one-truth`. Metro + `adb reverse tcp:8081 tcp:8081`.
- [ ] **Step 2:** Check each Review Focus line on the phone, plus: Food offline shows the saved target; barcode on a real packet with no OFF entry offers Enter the label, and the next scan of it uses the saved label; plate check offline says No connection.
- [ ] **Step 3:** Results go in `C:\College\claww\SESSION-HANDOFF.md` as a new section (outside the repo, not committed).

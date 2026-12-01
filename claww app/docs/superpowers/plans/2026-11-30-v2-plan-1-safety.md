# Plan 1: Phase 0 re-baseline and Phase 1a safety Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Know which audit findings still exist, then close the safety, privacy and account-hygiene findings: impossible body stats, under-18 sign-ups, missing health-data consent, a deleted account's session and reminders leaking into the next account, users editing their own usage limits, and two repo hygiene alerts.

**Architecture:** Pure, tested helpers in `app/lib/` (`bodyStats.ts`, `accountTeardown.ts`) used by the existing screens and `lib/auth.ts`; database protection added as idempotent blocks in `database/schema.sql`, copied into a pending-SQL file the owner applies; no new dependencies.

**Tech Stack:** Expo React Native (expo-router, TypeScript), Supabase (Postgres, RLS, Deno Edge Functions), Vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-coachman-adaptive-and-data-design.md` (sections 3, 7, 11, 13 phases 0-1). Roadmap: `docs/superpowers/plans/2026-11-30-v2-roadmap.md`.

## Global Constraints

- Work on branch `v2/plan-1-safety` from `main`; merge only when the owner says.
- Schema changes only in `database/schema.sql`, idempotent (`IF NOT EXISTS`, `DROP ... IF EXISTS` then `CREATE`), and copied into `docs/v2-pending-1.sql`; never run SQL on the live project.
- Public repo: never commit keys, `.env`, or anything from `C:\College\claww\audit2\`.
- Never show "AI" in the UI. Copy is short, sentence case, no "please", no "!".
- Before every commit, from `claww app/app`: `npx tsc --noEmit` clean and `npx vitest run` all passing (baseline 2026-11-30: 96 files, 1,034 tests).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- 18+ at launch (spec 11). Body-stat limits: height 120-230 cm, weight 30-250 kg, age 18-80 (Claude's values, the trainer may change them in `BODY_LIMITS` only).

## Review Focus

1. **A decimal comma** ("70,5" typed on an Indian keyboard) must read as 70.5, not fail or become 705. Test in Task 2.
2. **The age boundary:** 18 is allowed, 17 is not, and the picker cannot go below 18. Test in Task 2 and Task 3.
3. **Deleting an account while offline** must leave the user signed in with a clear error, and must not clear reminders or the session first. Test in Task 4.
4. **Switching accounts while the lock-screen workout notification is showing:** the notification must disappear with the old session. Test in Task 4.
5. **Old rows outside the new limits** (the owner's test data has 720 kg) must not stop the schema from applying, while new bad rows are refused. Covered by `NOT VALID` constraints in Task 2.

---

### Task 1: Re-baseline the findings against the owner's current app (Phase 0)

The owner said they changed the app after the audits, but `main`'s last commit is 2026-11-16 and the working tree only shows Gradle cache and docs changes. Their changes are elsewhere.

**Files:**
- Create: `C:\College\claww\audit2\handoff\rebaseline.py` (outside the repo, never committed)
- Create: `C:\College\claww\audit2\handoff\data\findings_status.csv` (output)

**Interfaces:**
- Produces: `findings_status.csv` with columns `id, severity, code_anchor, likely_files, file_exists, anchor_text_found, status` where `status` is one of `still_there`, `moved`, `needs_phone_check`. Later plans read it to skip fixed findings.

- [ ] **Step 1: Ask the owner where their changes are** (another branch, another folder, unpushed commits, or only on the phone build) and wait for the answer. If they are on a branch, merge or rebase `v2/plan-1-safety` onto it only with the owner's yes.
- [ ] **Step 2: Write `rebaseline.py`**: read `data/findings_master.csv`; for each row, check whether each path in `code_anchor` and `likely_files` exists under `C:\College\claww\claww\claww app\app` and whether the quoted code in `code_anchor` (when present) is still found by a plain text search; set `status` to `still_there` (file and text found), `moved` (file or text missing), or `needs_phone_check` (no code anchor). Run it with `python -I rebaseline.py`.
- [ ] **Step 3: Verify**: the script prints a count per status that sums to 171, and every High finding appears in the CSV.
- [ ] **Step 4: Tell the owner** the counts and the High findings marked `moved`. Nothing is committed (the files are outside the repo).

### Task 2: Body-stat limits in the app and the database (R53, C7)

**Files:**
- Create: `app/lib/bodyStats.ts`
- Test: `app/lib/bodyStats.test.ts`
- Modify: `app/app/workout-setup.tsx` (the `basicsOk` check near line 146 and the height and weight inputs)
- Modify: `app/app/screens/nutrition-setup/where.tsx` (the `basicsOk` check near line 55)
- Modify: `database/schema.sql` (new block after the `profiles` table)
- Create: `docs/v2-pending-1.sql`

**Interfaces:**
- Produces:
  - `export const BODY_LIMITS: { heightCm: readonly [number, number]; weightKg: readonly [number, number]; age: readonly [number, number] }` = `{ heightCm: [120, 230], weightKg: [30, 250], age: [18, 80] }`
  - `export function parseBodyNumber(text: string): number | null` — trims, accepts one decimal separator (`.` or `,`), returns `null` for empty or non-numeric text.
  - `export type BodyField = 'heightCm' | 'weightKg' | 'age'`
  - `export function checkBodyStat(field: BodyField, value: number | null): string | null` — `null` when valid, else the message.

- [ ] **Step 1: Write the failing tests** in `bodyStats.test.ts`:

```ts
expect(parseBodyNumber('70,5')).toBe(70.5);
expect(parseBodyNumber(' 175 ')).toBe(175);
expect(parseBodyNumber('')).toBeNull();
expect(parseBodyNumber('7o')).toBeNull();
expect(checkBodyStat('weightKg', 720)).toBe('Weight must be between 30 and 250 kg');
expect(checkBodyStat('heightCm', 1780)).toBe('Height must be between 120 and 230 cm');
expect(checkBodyStat('age', 17)).toBe('CLAWW is for 18 and over');
expect(checkBodyStat('age', 18)).toBeNull();
expect(checkBodyStat('weightKg', null)).toBe('Enter your weight');
expect(checkBodyStat('heightCm', 230)).toBeNull();
```

- [ ] **Step 2: Run** `npx vitest run lib/bodyStats.test.ts` — expected FAIL (module not found).
- [ ] **Step 3: Implement** `lib/bodyStats.ts` with the interfaces above. Messages exactly as in the tests; the empty message per field is `Enter your height` / `Enter your weight` / `Enter your age`.
- [ ] **Step 4: Run** the test — expected PASS.
- [ ] **Step 5: Use it in both setup screens**: replace `Number(height) > 0 && Number(weight) > 0` (and `Number(age) > 0` in `where.tsx`) with checks through `parseBodyNumber` and `checkBodyStat`; save the parsed values (not `Number(text)`); show the first message under its input in 13 px text coloured `COLORS.danger` from `lib/theme.ts`, and keep the Continue button enabled so tapping it reveals the message (spec principle 3, never a dead end).
- [ ] **Step 6: Add the database limits** to `schema.sql`, idempotent, `NOT VALID` so existing rows don't block it:

```sql
-- v2 plan 1: body-stat limits (R53, C7). NOT VALID: checks new writes only.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_height_range') THEN
    ALTER TABLE profiles ADD CONSTRAINT profiles_height_range CHECK (height IS NULL OR height BETWEEN 120 AND 230) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_weight_range') THEN
    ALTER TABLE profiles ADD CONSTRAINT profiles_weight_range CHECK (weight IS NULL OR weight BETWEEN 30 AND 250) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_age_range') THEN
    ALTER TABLE profiles ADD CONSTRAINT profiles_age_range CHECK (age IS NULL OR age BETWEEN 18 AND 80) NOT VALID;
  END IF;
END $$;
```

  Create `docs/v2-pending-1.sql` with a header line ("Apply in the Supabase SQL editor; idempotent") and this block.
- [ ] **Step 7: Run** `npx tsc --noEmit` and `npx vitest run` — expected clean, all pass.
- [ ] **Step 8: Commit** `feat(safety): body-stat limits in setup and database (R53, C7)`.

### Task 3: 18+ gate and health-data consent (R45, spec 11)

**Files:**
- Modify: `app/app/screens/onboarding/age.tsx` (`MIN_AGE` line 14)
- Create: `app/app/screens/onboarding/under-18.tsx`
- Modify: `app/app/screens/onboarding/reveal.tsx` (the acknowledgement near line 74)
- Create: `app/lib/consent.ts`
- Test: `app/lib/consent.test.ts`
- Modify: `database/schema.sql`, `docs/v2-pending-1.sql`
- Modify: `docs/legal/privacy-policy.md` (age line and the consent paragraph)

**Interfaces:**
- Consumes: `BODY_LIMITS.age` from Task 2.
- Produces:
  - `export const HEALTH_CONSENT_LABEL: string` = `I agree that CLAWW uses my body, workout, food and sleep data to build and adapt my plan. I can withdraw this in Settings.`
  - `export function canEnter(input: { disclaimerChecked: boolean; consentChecked: boolean }): boolean`
  - column `profiles.health_data_consent_at TIMESTAMPTZ`

- [ ] **Step 1: Write the failing test** in `consent.test.ts`: `canEnter` is true only when both are checked (4 cases), and `HEALTH_CONSENT_LABEL` contains `withdraw`.
- [ ] **Step 2: Run** `npx vitest run lib/consent.test.ts` — expected FAIL.
- [ ] **Step 3: Implement** `lib/consent.ts`.
- [ ] **Step 4: Run** — expected PASS.
- [ ] **Step 5: Age screen**: `MIN_AGE` becomes `BODY_LIMITS.age[0]` (18) and `MAX_AGE` `BODY_LIMITS.age[1]`; add a text link under the picker, `I'm under 18`, that routes to `/screens/onboarding/under-18`.
- [ ] **Step 6: `under-18.tsx`**: heading `CLAWW is for 18 and over`, body `We'd love to have you when you turn 18. Your account will be removed so none of your data is kept.`, one primary button `Remove my account` calling `deleteAccount()` from `lib/auth.ts` (Task 4 makes it clean up the phone), and a secondary `Go back`.
- [ ] **Step 7: Reveal screen**: add a second checkbox with `HEALTH_CONSENT_LABEL` under the medical disclaimer; the Enter button's enabled state uses `canEnter`; on enter, save `health_data_consent_at: new Date().toISOString()` in the same update as `medical_disclaimer_acknowledged_at`.
- [ ] **Step 8: Schema**: `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS health_data_consent_at TIMESTAMPTZ;` in `schema.sql` and the pending file. Add the column to the data export only if `exportUserData` selects explicit columns (it reads whole rows today; check, and leave it if `*`).
- [ ] **Step 9: Privacy policy**: state the 18+ minimum and that health-data consent can be withdrawn by deleting the account (Settings withdrawal comes in a later plan); keep the DRAFT banner.
- [ ] **Step 10: Run** typecheck and all tests — expected clean.
- [ ] **Step 11: Commit** `feat(safety): 18+ gate and health-data consent (R45)`.

### Task 4: Clean account switch: session, notification and reminders (R71, R68)

**Files:**
- Create: `app/lib/accountTeardown.ts`
- Test: `app/lib/accountTeardown.test.ts`
- Modify: `app/lib/auth.ts` (`signOut` near line 161, `deleteAccount` near line 181)
- Modify: `app/lib/workoutSession.tsx` (inside `WorkoutSessionProvider`, line 169 onward)
- Modify: `app/app/profile.tsx` (the Sign out row)

**Interfaces:**
- Produces:
  - `export interface TeardownDeps { cancelAllReminders(): Promise<void>; clearLiveSession(): Promise<void>; hideSessionNotification(): void }`
  - `export async function teardownLocalAccount(deps: TeardownDeps): Promise<void>` — runs all three; a failure in one never stops the others.
  - `export function shouldResetSession(prevUserId: string | null, nextUserId: string | null): boolean` — true when `prevUserId` is set and differs from `nextUserId` (including `null`).

- [ ] **Step 1: Write the failing tests**:

```ts
it('runs every step even when one throws', async () => {
  const calls: string[] = [];
  await teardownLocalAccount({
    cancelAllReminders: async () => { calls.push('r'); throw new Error('x'); },
    clearLiveSession: async () => { calls.push('s'); },
    hideSessionNotification: () => { calls.push('n'); },
  });
  expect(calls.sort()).toEqual(['n', 'r', 's']);
});
expect(shouldResetSession('a', 'b')).toBe(true);
expect(shouldResetSession('a', null)).toBe(true);
expect(shouldResetSession(null, 'a')).toBe(false);
expect(shouldResetSession('a', 'a')).toBe(false);
```

- [ ] **Step 2: Run** `npx vitest run lib/accountTeardown.test.ts` — expected FAIL.
- [ ] **Step 3: Implement** `lib/accountTeardown.ts` (use `Promise.allSettled` for the async steps, `try` around the sync one).
- [ ] **Step 4: Run** — expected PASS.
- [ ] **Step 5: Wire `auth.ts`**: `signOut` calls `teardownLocalAccount` (replacing its lone `cancelAllReminders` call) before `supabase.auth.signOut()`; `deleteAccount` calls it only **after** the `delete-account` function succeeds and before `supabase.auth.signOut()`, so an offline failure returns the error and leaves everything in place (Review Focus 3). Real deps: `cancelAllReminders` from `lib/notifications.ts`, `clearLiveSession` from `lib/liveSessionStore.ts`, `hideSessionNotification` from `modules/claww-session-notification`.
- [ ] **Step 6: Wire the provider**: keep the previous `userId` in a ref; in an effect on `userId`, when `shouldResetSession(prev, userId)` is true, reset every piece of session state declared at lines 172-183 to its initial value, clear the session clock and rest timers, and call `hideSessionNotification()` (Review Focus 4). Do not save or evaluate the old session.
- [ ] **Step 7: Sign-out confirmation (R37, spec principle 7)**: the Sign out row on `app/app/profile.tsx` opens the app's existing bottom-sheet confirm with `Sign out of CLAWW?`, body `Your logged data stays in your account.`, buttons `Sign out` and `Cancel`; only `Sign out` calls `signOut()`.
- [ ] **Step 8: Run** typecheck and all tests — expected clean.
- [ ] **Step 9: Commit** `fix(account): clear session, notification and reminders on sign-out and delete; confirm sign-out (R71, R68, R37)`.

### Task 5: Usage and XP rows can no longer be edited by their owner (S1, C2, S6 partly)

**Files:**
- Modify: `database/schema.sql` (policies near lines 494-505 and the function near line 364)
- Modify: `docs/v2-pending-1.sql`

**Interfaces:**
- Consumes: nothing in the app changes; Edge Functions keep calling `check_and_increment_generation_usage(p_kind, p_cap)` through `_shared/usageCap.ts` (caps: plan 20, meal 50).

- [ ] **Step 1: Usage rows read-only to their owner**: replace the `generation_usage_own` policy (no command, so it allows every command) with `FOR SELECT USING (auth.uid() = user_id)`; writes stay inside the `SECURITY DEFINER` function.
- [ ] **Step 2: Cap can't be raised by the caller**: inside `check_and_increment_generation_usage`, clamp the cap: `p_cap := LEAST(p_cap, CASE p_kind WHEN 'plan' THEN 20 WHEN 'meal' THEN 50 ELSE 0 END);` before it is used (keep the signature, grants and `REVOKE` lines).
- [ ] **Step 3: XP rows**: replace `xp_events_own` with two policies, `FOR SELECT USING (auth.uid() = user_id)` and `FOR INSERT WITH CHECK (auth.uid() = user_id)`, so users can no longer update or delete XP. Note in the commit message that inserting XP from the client remains (moving XP awards server-side is a later plan).
- [ ] **Step 4: Copy all three blocks** into `docs/v2-pending-1.sql`.
- [ ] **Step 5: Verify the app still works without them**: grep the app for `.from('generation_usage')` and `.from('xp_events')` writes other than inserts — expected: none (`npx tsc --noEmit` and `npx vitest run` clean).
- [ ] **Step 6: Commit** `fix(security): usage rows read-only, cap clamped, XP rows not editable (S1, C2, S6)`.

### Task 6: Repo hygiene alerts (code scanning, C11)

**Files:**
- Modify: `../.github/workflows/ci.yml` (repo root `C:\College\claww\claww\.github\workflows\ci.yml`)
- Modify: `app/.gitignore`

- [ ] **Step 1: CI token permissions**: add at the top level of `ci.yml`, after `on:`:

```yaml
permissions:
  contents: read
```

- [ ] **Step 2: Gradle caches**: add `modules/*/android/.gradle/` to `app/.gitignore`, then `git rm -r --cached "app/modules/claww-session-notification/android/.gradle"` (keeps the files on disk, stops tracking them).
- [ ] **Step 3: Verify**: `git status` shows the cache files as deleted from the index and no longer modified; `git check-ignore -v "app/modules/claww-haptics/android/.gradle"` prints the new rule.
- [ ] **Step 4: Commit** `chore(repo): limit CI token permissions; stop tracking Gradle caches (C11)`.

### Task 8: Google sign-in as an in-app account picker, showing "CLAWW" (owner request 2026-12-01)

Today `signInWithGoogle` in `lib/auth.ts` opens a full browser (`WebBrowser.openAuthSessionAsync`) and Google names the Supabase domain instead of CLAWW. On Android and iOS it becomes Google's native account chooser (a pop-up listing the phone's accounts) and hands the ID token to Supabase; the web build keeps the browser flow. Google cannot tell the app a user's age in India (Play Age Signals only returns data where a law requires it), so the 18+ gate stays the onboarding age question (Task 3), which Google sign-ups also pass through.

**Files:**
- Create: `app/lib/googleSignIn.ts`
- Test: `app/lib/googleSignIn.test.ts`
- Modify: `app/lib/auth.ts` (`signInWithGoogle`, near line 93)
- Modify: `app/app.json` (plugins), `app/package.json` (via `npx expo install @react-native-google-signin/google-signin`), `app/.env.example`

**Interfaces:**
- Produces:
  - `export type GoogleFlow = 'native' | 'browser'`
  - `export function chooseGoogleFlow(platform: string, hasNativeModule: boolean, webClientId: string | undefined): GoogleFlow` — `'native'` only for `android` or `ios` with the module present and a client id set.
  - `export async function getGoogleIdToken(): Promise<{ idToken: string | null; cancelled: boolean; error: Error | null }>` — configures `GoogleSignin` with `webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, calls `hasPlayServices()` then `signIn()`; a user cancel returns `cancelled: true` and no error.

- [ ] **Step 1: Write the failing tests**: `chooseGoogleFlow('android', true, 'id')` is `'native'`; `('ios', true, 'id')` `'native'`; `('web', true, 'id')` `'browser'`; `('android', false, 'id')` `'browser'` (an older build without the module); `('android', true, undefined)` `'browser'`.
- [ ] **Step 2: Run** `npx vitest run lib/googleSignIn.test.ts` — expected FAIL.
- [ ] **Step 3: Install** `npx expo install @react-native-google-signin/google-signin` and add `"@react-native-google-signin/google-signin"` to `app.json` plugins. Load the module lazily (`requireOptionalNativeModule`-style try/require) so web and old builds never crash.
- [ ] **Step 4: Implement** `lib/googleSignIn.ts`; run the test — expected PASS.
- [ ] **Step 5: `signInWithGoogle`**: when `chooseGoogleFlow(...)` is `'native'`, get the token and call `supabase.auth.signInWithIdToken({ provider: 'google', token: idToken })`, returning the same `AuthResult` shape (cancel → `{ user: null, error: null }`); otherwise keep the current browser code unchanged.
- [ ] **Step 6: `.env.example`**: add `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=` with a one-line comment (the Web OAuth client id from Google Cloud, not a secret).
- [ ] **Step 7: Run** `npx tsc --noEmit` and `npx vitest run` — expected clean.
- [ ] **Step 8: Commit** `feat(auth): native Google account picker instead of a browser`.
- [ ] **Step 9: Owner steps, added to Task 7's list** (no code can do these):
  1. Google Cloud → Google Auth Platform → Branding: app name `CLAWW`, logo, support email; publish the consent screen.
  2. Google Cloud → Clients: create an **Android** OAuth client for package `com.claww.app` with the SHA-1 of the EAS signing key (`eas credentials`) and one for the dev-client key.
  3. Supabase → Auth → Google: add the Android client id to the allowed client ids, keep the Web client id.
  4. Put the Web client id in `.env` and `eas.json` as `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
  5. A new dev build is needed (new native module); build only with the owner's yes.

### Task 7: Prove it on the phone and hand over

- [ ] **Step 1: Run** `npx tsc --noEmit` and `npx vitest run` — expected clean; test count above 1,034.
- [ ] **Step 2: Dev-client phone check** (Metro and `adb reverse`, per the project memory): in workout setup, type 720 kg → the message shows and the plan is not built; type `70,5` → accepted as 70.5; in onboarding the age picker stops at 18 and `I'm under 18` opens the new screen; Enter stays disabled until both boxes are ticked; start a workout, lock the phone (notification shows), sign out → the notification disappears, and signing in to another account shows no live session.
- [ ] **Step 3: Owner steps list** in the PR description (they can't be done from code):
  1. Apply `docs/v2-pending-1.sql` in the Supabase SQL editor.
  2. Revoke and replace the Google API key that secret scanning found (closed as "won't fix", still in git history).
  3. Supabase Auth: turn on leaked-password protection.
  4. Play Console: target audience 18+.
  5. The five Google sign-in steps from Task 8, step 9.
- [ ] **Step 4: Update** `docs/open-items.md` and `C:\College\claww\SESSION-HANDOFF.md` with what closed (R53, C7, R45, R71, R68, S1, C2, S6 partly, CI alert, C11) and what waits on the owner.
- [ ] **Step 5: Push the branch and open a PR to `main`** only when the owner says; never merge it yourself.

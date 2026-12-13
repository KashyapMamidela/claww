# Brief: task 11, the five places (Sonnet build)

Approved mockup: `docs/mockups/five-places.html`. Read it first; it is the spec. The plan text is in `docs/superpowers/plans/2026-12-11-v2-plan-6-core-screens.md`, Task 11.
Owner defaults: the avatar place is called **You**, and Weight sits in the quiet row of the + sheet.

Rules: ponytail (smallest complete change, reuse what exists). No "AI" wording in the UI. No commit, no deploy, no live SQL. Use the phone only if the owner approves it in your own session. The working tree already holds uncommitted fixes (`lib/simpleText.ts`, `FullPlayer.tsx`, `workouts.tsx`). Keep them as they are.

## 1. Tab labels
In `components/ui/TabBar.tsx`, Home becomes **Today** and Food becomes **Eat**. Train and Progress stay. Route names don't change. Check accessibility labels and any copy that says "Home tab" or "Food tab".

## 2. Today: the check-in moves here
- `components/tracker/AdaptiveCard.tsx` leaves Progress and goes to the top of Today (`app/(tabs)/index.tsx`), above the coach line.
- Show only today's primary muscles. One tap answers (Fresh / A bit sore / Very sore), mapped to the existing soreness values. Once answered or skipped, it folds to one line. Hide it on rest days and after the session has started.
- Start session never waits for it. Reuse the existing AsyncStorage day answers.

## 3. + sheet (`components/QuickLog.tsx`)
- Keep the 4 big tiles. Add a quieter row of two: **Weight** and **Something hurts**.
- **Weight** opens the existing weight log sheet (Tracker's weight card).
- **Something hurts** opens a new small sheet:
  - Body-part chips and a Mild / Moderate / Severe segmented control, with Moderate preselected.
  - Save writes to `profiles.injuries`, in the same shape workout setup uses.
  - Reuse the injury rules in `_shared/injuryRules.ts`, so later sessions avoid banned patterns.
  - Show a pen note naming the first planned exercise in the next 7 days that is now excluded, e.g. "Lunges swapped on Thursday". With none, show "Your plan already avoids it."
  - Add the line "Sharp pain, swelling or numbness: see a doctor or physio."
  - Never diagnose.
- Removing an injury goes through You → What your coach knows. Check that it can already be removed there. If not, add a remove action there.

## 4. Progress (`app/(tabs)/tracker.tsx`)
The new order at the top: Your week card, then Muscles this week, then a Plan history row, then the existing cards.
- **Your week card:** reuse week-review data. Show sessions done of those planned so far, protein-hit days so far, and coach marks kept and undone this week. Mid-week it must never be empty. Its link "Read the full week" goes to `/week-review`.
- **Muscles this week:** use `BodyMap`, with intensity from this week's effective sets per muscle (`trackerMath` already counts these). Next to it, list the top muscles with set counts. Add a plain "Legs 0" style line for any major muscle still at 0 that has a planned day left.
- **Plan history row:** opens a new `app/plan-history.tsx`. It's a read-only timeline, newest first:
  - each block: blueprint name, days, dates, sessions done of planned, and the first and last top weight on the main lifts where available;
  - plan edits from task 8, wherever they are stored;
  - the start, with goal, place and experience.
  Use only stored data, with no new table. If edits aren't stored anywhere, leave them out and say so in your report.

## 5. You (`app/profile.tsx`)
- Title it **You**. Remove the Week review row, since it now lives in Progress.
- Order: What your coach knows, Settings, Numbers (shows Simple / Detailed and opens Settings), Food preferences, Progress photos, Privacy and data, Help, Rate, About.
- Add no Units or Language rows.

## 6. Grey screen after closing a workout
The earlier finding:
- `LiveWorkoutPlayer` returns null the moment status goes idle.
- That unmounts `FullPlayer`'s Modal while the nested End-workout BottomSheet Modal is still animating (420 ms).
- After a deep link to Settings, the whole screen then stays grey.

The fix: let the End-workout sheet close first, then close the player and call `closeSession` (or keep the player mounted until its Modal has dismissed). Make the smallest change, and mark it in the report as unconfirmed until it's checked on the phone.

## Done means
- `npx tsc --noEmit` is clean and `npx vitest run` passes. Add tests for any new pure logic: the week card numbers, muscles-this-week, the plan history list, and the injury note.
- Your report lists each section, any deviation, and what is unchecked on the phone.
- Tap budgets:
  - water: 2 taps;
  - check-in: 1 tap;
  - Something hurts: 4 taps;
  - Plan history and the weekly letter: 2 taps each.

# Brief for Sonnet: task 8, edit your plan in place

Owner: Opus (plan and review). Builder: one Sonnet session on `v2/plan-6-core-screens`. The owner approved the mockup `docs/mockups/build-your-own-v2.html` on 2026-12-12. Open it in a browser and read all five phones, the captions, "Rules for the build" and "Open points". That page is the spec. The Apple-lens rules are in `docs/process/apple-lens.md`.

## The idea in one line

Hold the week on Train, and the plan becomes editable right there. The body map is the verdict. Tapping an amber muscle gives you one ready-made fix. Edits save as you make them, with Undo. Done replaces the plan, and the old plan goes to history. There is no builder screen, no Save button, and no score on the main view.

## Build it in two parts. Stop after Part 1 and report back.

### Part 1: edit mode, the body verdict, tap-to-fix, reorder, remove, Undo, Done

1. **Entering and leaving edit mode:**
   - A long press on the Train week strip enters edit mode.
   - The day pills wiggle. Turn the wiggle off with Reduce motion.
   - The header reads "Your week · Editing · changes save as you go", with a blue Done.
   - Done leaves edit mode.
2. **The body verdict (new pure logic in `supabase/functions/_shared/`, with tests):**
   - `weeklySetsByMuscle(plan, catalog)` counts each catalog muscle: the primary muscle counts 1 per set, and each secondary muscle counts 0.5. Reuse the Tracker's effective-sets rule if it fits.
   - A muscle under its weekly target (take the targets planScore already uses for "sets per muscle", and the twice-a-week check) is a **gap**.
   - The body map lights covered muscles blue and gaps amber with a glow. BodyMap currently takes one `color`, so add an optional per-muscle colour, for example a `color` field on `MuscleIntensity`, and keep all 7 callers working.
   - Next to the body, a headline in words: "Legs are light", or "Balanced" when there are no gaps. Below it, a small line such as "Everything else is covered".
   - Add a "Back ⇄" switch that flips the body to the back view. Tapping the figure also flips it.
3. **Tap a muscle to get its fix:**
   - Add `onMusclePress?(muscle)` to BodyMap. Pick the hit target from the muscle shapes, and make the tap area generous on small muscles.
   - Add `fixesForMuscle(plan, muscle, profile, goal, catalog)` next to `planScore.ts`. It returns up to 4 ranked fixes, built from planScore's existing fix logic. Each fix says which exercise, which day, which position and what changes. Example: "3 sets of 6–8 takes the quads to 6 sets and adds 9 min".
   - Tapping an amber muscle opens a small sheet anchored to it, as in phone 2: the muscle and its numbers, the top fix as a title, one line of detail, then **Add it** and **Other options**. Other options shows the next 3 fixes.
   - Tapping a blue (covered) muscle shows one line, such as "Quads · 10 of 10 sets · covered", with no fix.
4. **Applying a fix:**
   - The sheet closes and the muscle turns blue, with a light haptic.
   - The new row slides in with a brief blue wash.
   - A toast appears: "Added Back Squat to Wednesday · Undo".
   - The headline updates.
5. **Changing a day's list:**
   - **Reorder** with a grip handle and a drag within the selected day. The row must follow the finger exactly and settle with no bounce.
   - **Swipe left** to show Remove, which also gets an Undo toast.
   - Each day's ⋯ menu has **Clear this day**.
   - A Coach's Pen note sits on the day when a change drops a muscle below once a week, for example "Remove quads 3 of 10 sets · tap the body". Use the existing PenMark or SlotPenMark style. It never blocks the change.
6. **Saving and Undo:**
   - Keep the edited plan in state and save each change at once. Use a local draft (AsyncStorage) plus the queue pattern, so nothing is lost offline.
   - Undo goes back one step at a time, with at least 10 steps.
   - **Done** writes the edited plan as a new `workouts` row (the latest row becomes the current plan, as it does today). The previous row stays as history, so nothing is deleted.
   - Done shows one confirmation: "Plan updated · old one kept in Plan history".
   - If nothing changed, Done just leaves edit mode.
   - The saved JSON keeps the same shape that `generate-plan` returns, including `repMin`, `repMax`, `role`, `restSec` and `rir`. That way the player, the engine, the pen marks and the week strip all keep working.
7. **The score lives one level deeper:**
   - Tapping the headline opens a "Plan balance" sheet, as in phone 5: the 0–100 score, the change since entering edit mode ("up from 78"), and each planScore part with its line.
   - This is the only place the number appears.
8. **Haptics on exactly three moments:** pick up, drop, and fix applied. No other haptics in edit mode.

### Part 2 (after Opus reviews Part 1): drag a row to another day

As in phone 4, a long press lifts a row, which then follows the finger exactly and leaves a gap where it was. The day under the finger grows and lights up. While the row hovers over a day, its own line shows the result, for example "→ Friday · quads twice a week". When you let go, it settles into place with no bounce. Dropping on a rest day makes it a training day; keep the plan's weekday labels consistent with `trainingWeek.ts`. Use react-native-gesture-handler and Reanimated, which are both already installed.

## Rules

- **Don't:**
  - add a builder screen, a sticky score bar, or a Save button
  - show a score on the main view
  - use "AI" wording anywhere
  - add a new dependency
  - make any server or SQL change (the `workouts` row insert goes through the existing client path)
- **Beginners can edit too.** Never block an edit. The Pen only notes it.
- Keep accessibility labels:
  - Each muscle is a button named like "Quads, 3 of 10 sets, light".
  - Reorder must also work without dragging: give each row "Move up" and "Move down" accessibility actions.
- Typecheck must be clean, and the full tests must pass. Add tests for `weeklySetsByMuscle`, `fixesForMuscle` and the Undo stack.
- Don't commit. No phone: Opus runs the phone check. Report back the files you changed, what changed in each, the test results, and anything you skipped and why.

# Brief: task 10, Simple and Detailed (plus the drum dial)

Owner approved the mockup on 2026-12-13: `docs/mockups/simple-detailed.html`. Open it, drag the dials, and read the notes at the bottom. It is the spec. Plan: `docs/superpowers/plans/2026-12-11-v2-plan-6-core-screens.md`, task 10.

Branch `v2/plan-6-core-screens`. Load `ponytail`, then `animate-expo` for the dial and `apple-design` for the dial's feel. Run `npx tsc --noEmit` and `npx vitest run` from `claww app/app`. **No commit, no deploy, no live SQL.** Use the phone only if the owner approves it in your own session.

## 1. Display mode (`app/lib/displayMode.ts` + test)

- `type DisplayMode = 'simple' | 'detailed'`.
- `defaultDisplayMode(trainingMonths)`: under 12 months (or unknown) gives `'simple'`; 12 or more gives `'detailed'`.
- Store the user's choice in `personalization_profile.displayMode`, the same way `stepsGoal` and `reminders` are stored, so no schema change is needed. Once a mode is chosen, never change it automatically.
- `useDisplayMode()` returns `{ mode, setMode }`. Every screen re-renders right away when the mode changes.
- **Tests:** the default at 0, 11, 12 and null months; a stored choice beats the default; `setMode` persists.

## 2. What Simple hides and Detailed shows

| Place | Simple | Detailed (today's behaviour) |
|---|---|---|
| Player meta line (`FullPlayer.tsx` around line 544) | "Chest · 4 sets" | adds the rep range, rest and volume |
| Player sheet | no "reps left" chip (`RIR_CHIP_ENABLED` block); one pen cue (the existing prescription reason, or "Same as last time" when nothing changed) | the chip, as now |
| Set rows | no "N left" note | the note shows |
| Session complete (`workout-complete.tsx`) | hero reads "16 of 16 sets" plus a pen cue for next time; New best keeps kg × reps | volume hero with its change; avg reps left; est. max change |
| Past day card (`PastDayCards.tsx`) | VOLUME tile hidden | shown |
| Progress / Tracker strength card | line of the heaviest set each week, plus a plain trend line ("Up 5 kg in 6 weeks", "Held for 2 weeks") | est. max (Epley) and sets per muscle, as now |
| Personal records (`TrackerChartScreen.tsx` line 175) | "est. 1RM" text hidden | shown |
| Profile "kg lifted" stat | hidden | shown |

Both modes keep: sets, kg × reps, rest, plates, warm-ups, pen marks, rings and Home's tiles. Home does not change.

**Engine:** with the chip hidden, `rir` stays null. Check that `evaluateSession` and the set queue already accept null, and add a test if they don't.

## 3. Hold to peek

- In Simple, a long press (about 350 ms) on the session-complete hero, the strength card and the past-day stats shows their Detailed content in place.
- While held, the card scales to 0.97. Release to go back.
- Reduce motion: use a cross-fade instead of the scale.
- Write one small `PeekCard` wrapper and use it in those three places only.

## 4. Settings

Add a "Numbers" row in `app/settings.tsx` with a `Segmented` control (Simple / Detailed) and the help line from the mockup.

## 5. Drum dial (replaces the kg and reps steppers in the player sheet only)

- New component `components/ui/DrumDial.tsx`. It must keep the boxes' current size: the label, then the big number, then a recessed slot 30 px tall.
- **Look:**
  - The slot holds a ribbed drum: ribs about 9 px apart, with a horizontal shading gradient that is dark at the edges and lit in the middle, so it reads as a cylinder.
  - A 2 px blue centre notch with a glow.
  - The colours and gradients are in the mockup's `.slot`, `.drum` and `.notch` CSS.
- **Gesture:**
  - Use Gesture Handler `Pan` (horizontal; `activeOffsetX` ±6) and a Reanimated shared value. The drum follows the finger 1:1 on the UI thread.
  - Every 18 px is one step: 2.5 kg, or the exercise's `load_increment_kg`, or 1 rep.
  - On release, project the flick velocity but cap it at ±4 steps, then settle on a whole step. Use a spring with damping 1.0 and response about 0.3.
  - A tap on the left or right half is ±1 step.
  - The value never goes below 0, or below 1 for reps.
- **Feedback:**
  - `Haptics.selectionAsync()` on every step change, called through `runOnJS` and throttled to one call per frame.
  - A stronger tick (`impactAsync(Light)`) when the value crosses the plan's prescribed value.
  - The number lifts 2 px on each step.
- **Accessibility:** `accessibilityRole="adjustable"` with increment and decrement actions, and a label such as "Weight, 60 kilograms". Reduce motion: no flick momentum.
- It must feed exactly the same handlers the steppers call today, including the weight carrying forward to later unlogged sets. Do not change `Stepper` or its other users.
- **Tests:** the pure step math, in a small `lib/drumDial.ts`. Cover px to steps, the flick cap, the clamps and the 2.5 versus 1 steps.

## 6. Muscle figure

In the player, show the worked-muscle figure to the **right** of the exercise name, about 46 × 58, with the main muscle in blue and secondary muscles faint. Reuse `BodyMap` with the form data's primary and secondary muscles. Under the meta line add the line "Chest, a little shoulders and triceps", built from those same muscles. Show it in both modes.

## Done means

- Typecheck is clean and all tests pass, including the new ones.
- Report the files changed, anything skipped and why, and what was not checked on the phone.
- Owner checks on the phone:
  - Switch between Simple and Detailed in Settings and watch the player, session complete and Tracker change.
  - Roll the dial slowly, then flick it.
  - Hold the strength card to peek.

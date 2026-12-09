# v2 Plan 4b: one journey list instead of stack decks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Replace every stack deck (swipe a card up, the next comes forward) with one journey list modelled on Home's Today line, and never ask the user something the app already knows.

**Architecture:** One UI component, `JourneyList`, generalises `components/home/TodayLine.tsx`'s rail: done steps collapse to one line, the current step is open with its answer buttons, upcoming steps are one dim line. One tap answers and advances. One pure registry, `lib/answers.ts`, gives every question an id, where its answer is stored, and whether it is already known; every place that asks a question checks it first.

**Tech Stack:** Expo React Native, TypeScript, Reanimated (existing `Rise`/`MOTION`), Vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-coachman-adaptive-and-data-design.md` sections 3 (UX principles), 5 (tap budgets), 7 (inputs step by step). Owner direction (2026-12-09): ease of access = fewest taps, fewest screens, least reading; keep CLAWW's identity (rail, coach's handwriting, area colours) and each screen's main job.

**Branch:** `v2/plan-4b-journey` from `main` **after PR #58 (Plan 4) merges**: it touches `workout-setup.tsx` and `askQueue.ts`. PR base `main`.

## Global Constraints

- No "AI" in the UI; plain words. Targets at least 44 px. Respect Reduce motion.
- Pure logic in modules with no React Native imports. `npx tsc --noEmit` and `npm test -- --run` before each commit.
- No schema change: answers already live in `profiles`, `profiles.personalization_profile`, `user_resources`.
- Screenshots for every changed screen (normal, plus offline where it applies) in `C:\College\claww\shots\plan-4b\<screen>-<state>.png`, listed in the report.
- Never force-push.
- `CardCarousel` and `CardDeck` are deleted at the end; nothing may import them.

## Review Focus

- A user who finished onboarding opens workout setup: goal and how they train are already answered (collapsed with ✎), and they answer only what is missing.
- Changing an answered step (tap ✎) reopens only that step; answers after it stay.
- Food and Home show the same Today line for meals, with the same buttons and words.
- Meal setup: all 12 foods answerable on one screen, one tap each, without swiping.
- The player: the current exercise is open, the next ones are visible, and tapping a row jumps to it.

---

### Task 1: The answers registry

**Files:** Create `app/lib/answers.ts`, `app/lib/answers.test.ts`

**Interfaces (produces):**
```ts
export type AnswerId = 'name' | 'age' | 'sex' | 'height' | 'weight' | 'goal' | 'train_style' | 'place' | 'days' | 'experience' | 'minutes' | 'hard' | 'hurts' | 'food_source' | 'cook_with' | 'diet' | 'food_availability' | 'budget' | 'sleep_or_connect' | 'favourite_foods' | 'fasting_days';
export interface AnswerDef { id: AnswerId; label: string; askedIn: ('onboarding' | 'workout_setup' | 'meal_setup' | 'ask_card')[] }
export const ANSWERS: Record<AnswerId, AnswerDef>;
export function isKnown(id: AnswerId, s: { profile: Profile | null; resources: UserResources | null }): boolean;
export function valueLabel(id: AnswerId, s: {...}): string | null; // one label per answer, used everywhere ("6 mo – 2 yrs" vs "1 to 3 years" becomes one wording)
```
- [ ] **Step 1: Write the failing tests:** a profile with goal and train style set gives `isKnown('goal') === true`; `valueLabel('experience')` for 12 months returns the same string the setup and "What your coach knows" use; every `AnswerId` has a def.
- [ ] **Step 2:** Implement. Point `lib/knownFacts.ts` and `lib/askQueue.ts` at it: `nextAsk` skips any ask whose answer `isKnown` (so `where_food` and `budget` never repeat meal setup). Tests pass. **Commit** `feat(inputs): one registry of answers, so nothing is asked twice`.

### Task 2: `JourneyList`

**Files:** Create `app/components/ui/JourneyList.tsx`, `app/lib/journey.ts` (+ test). Refactor `components/home/TodayLine.tsx` to render through `JourneyList` (no visual change on Home).

**Interfaces:**
```ts
export type StepState = 'done' | 'current' | 'upcoming' | 'skipped';
export interface JourneyStep { id: string; title: string; summary: string | null /* the one line when done or upcoming */; state: StepState; color?: string; body?: React.ReactNode /* shown only when current */; editable?: boolean }
export function JourneyList(p: { steps: JourneyStep[]; onEdit?: (id: string) => void; progress?: { done: number; of: number } }): JSX.Element;
// lib/journey.ts (pure)
export function stepStates(ids: string[], answered: Set<string>, editing: string | null): Record<string, StepState>; // first unanswered is current; editing wins
```
- [ ] **Step 1: Write the failing tests** for `stepStates`: nothing answered → first is current; all answered → none current; editing an earlier step makes only it current and keeps later answers.
- [ ] **Step 2:** Build the component from TodayLine's rail (node, line, tick for done), done rows one line with ✎, current row opens with `Rise`, upcoming rows dim, optional "3 of 8" at the top. Accessibility: each row a button with its state in the label.
- [ ] **Step 3:** Home's Today line renders through it; screenshot `home-normal.png` must match today's look. **Commit** `feat(ui): one journey list, built from Home's Today line`.

### Task 3: Workout setup as a journey

**Files:** `app/workout-setup.tsx` (questions at lines ~242-325), `components/workouts/PlanTile.tsx`

- [ ] **Step 1:** Replace the `CardCarousel` with `JourneyList`. Each question's chips are its `body`; tapping a chip saves and advances (no Next/Back/List). Known answers (`isKnown`) start as done with ✎. Remove the stacked "From your profile" card: height and weight become the first step, done when known.
- [ ] **Step 2:** The plan card becomes a sticky bottom bar: one line ("Upper / Lower · 6 days · 55 of your 60 min") plus Use this plan. Minutes say "of your N min" from the profile's session length.
- [ ] **Step 3:** Test in `lib/journey.test.ts`: a profile from onboarding leaves at most the not-yet-known questions current. Screenshots: fresh profile, returning profile, editing a step. **Commit** `feat(setup): workout setup as one journey, known answers pre-filled`.

### Task 4: Meal setup foods as one list

**Files:** `app/screens/nutrition-setup/foods.tsx`, delete `components/nutrition/FoodDeck.tsx`

- [ ] **Step 1:** Each food a row: name on the left, a compact Yes / Sometimes / No `Segmented` on the right, grouped (Protein, Everyday) with "All yes" per group header. All rows visible; the protein verdict line stays at the bottom.
- [ ] **Step 2:** Screenshots normal and after "All yes". **Commit** `feat(food): foods you can get as one list, one tap each`.

### Task 5: Food's Today's plan is the Today line

**Files:** `app/(tabs)/nutrition.tsx` (deck at ~632 with the Breakfast/Lunch/Dinner/List chips)

- [ ] **Step 1:** Replace the deck and its chips with `JourneyList` built from the same `todayLine` items Home uses, meals only, same buttons (As planned / Something else / Skipped) and the swap button on the up-next meal. Keep the day total line ("2,758 kcal · P 148 g").
- [ ] **Step 2:** Test: Home and Food build their meal steps from one function with the same input (no second copy). Screenshots. **Commit** `feat(food): today's meals as the same journey as Home`.

### Task 6: Train and the player without decks

**Files:** `app/(tabs)/workouts.tsx` (deck at ~730), `components/player/FullPlayer.tsx` (deck at ~422)

- [ ] **Step 1: Train:** remove the day deck; the week strip already selects the day, so show one day card for the selected day.
- [ ] **Step 2: Player:** the exercise deck becomes a `JourneyList` "The session": done exercises ticked with sets done, the current one open (existing set rows and steppers are its body), the next ones one line with sets × reps. Tapping a row jumps to it (same as the old swipe).
- [ ] **Step 3:** Delete `components/ui/CardCarousel.tsx` and `components/ui/CardDeck.tsx`; `grep -rn "CardCarousel\|CardDeck" app components lib` returns nothing. Screenshots Train, player mid-session, player last exercise. **Commit** `feat(ui): no more stack decks`.

### Task 7: Phone check and hand-off

- [ ] Push, open the PR. Walk every Review Focus line on the phone, count taps for workout setup on a returning profile (target: 4 or fewer) and meal setup foods (12 or fewer). Results and the screenshot list in `C:\College\claww\SESSION-HANDOFF.md` and the REPORT FOR OPUS.

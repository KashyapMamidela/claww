# CLAWW: the product

Drafted 2026-12-28 from the repo. "(guess)" marks what the owner should confirm. Full design: [adaptive spec](superpowers/specs/2026-11-30-coachman-adaptive-and-data-design.md) (marked there as a draft for the owner's review).

## What it is

A fitness app that adapts to you: it plans training and food, watches what you actually did, and changes the plan in front of you. (`CLAUDE.md`, spec section 1)

- Workout plans come from reviewed-style blueprints picked and filled by rules (`supabase/functions/_shared/planTree.ts`, `generate-plan/index.ts`). Trainer review is still pending (`database/review/`, project log) (guess: not yet signed off).
- Meals are planned from what you can actually get: mess, hostel, home, budget (`_shared/mealPlanner.ts`, `app/screens/nutrition-setup/`).
- Changes are written onto the plan by the "Coach's Pen" with a one-line reason and an undo (spec section 6, `_shared/penRules.ts`).

## For whom

Mixed users, adults 18+: gym, home, calisthenics, yoga; beginners and experienced; mess or hostel students and home cooks; mostly mid-range Android, small data plans, no fitness band (spec section 1). Indian food and units first.

Personas: hostel student on a budget, gym regular, beginner woman 30+, 45+ with knee pain, mess or office eater (`process/review-charter.md`).

The owner is the first real user; then 5 outside users weekly (review charter).

## The moments

First run, morning, workout, a meal, evening close, weekly review (spec section 5). For any change ask: which moment, which persona, how many taps and seconds, what do they read.

## Principles

1. Rules compute numbers, never a model. The model may only name things or word messages. (`CLAUDE.md`)
2. The word "AI" never appears in the app. (`CLAUDE.md`)
3. One obvious next action per screen; a daily log in 3 taps or fewer; a day's logging under 60 seconds. (spec section 3)
4. Never a dead end; offline-first logging; undo over confirm. (spec section 3)
5. Estimated numbers say "estimated"; reviewed only by the trainer or nutritionist. (`CLAUDE.md`)
6. Safety first for injuries and age (`_shared/injuryRules.ts`, `_shared/eligibility.ts`).
7. Calm: few notifications, no guilt, "Poor" food is grey, never red. (spec section 3)

## What it is not

- Not medical advice; there is a required disclaimer (`app/lib/consent.ts`, onboarding).
- Not a chat coach or an "AI" product. No pop-ups. (`../nextgen/claww-nextgen-build-plan.md` section 2)
- Not a free-form AI plan generator. (`generate-plan/index.ts`)
- Not for children (spec: 18+). The privacy policy still has an unfilled age line (`legal/privacy-policy.md`).
- Not a social network or a creator platform for now (guess; creator features are only on the long-range roadmap `../claww-full-roadmap.md`).
- No wearable required; Health Connect steps and calories are optional and read-only (`legal/privacy-policy.md`).

## How success is judged

- People want to open it again tomorrow (review charter).
- North Star: weekly users who followed at least 3 planned days and kept at least one Coach's Pen change (spec section 2.3).
- Task success (logging under 60 s, no dead ends) and day-7 / day-28 retention (spec section 2.3). No target values are set (guess: to be fixed during the closed test).

## Status (2026-12-28, guess from repo documents)

- Android first; iPhone untested without an Apple Developer account (`device-matrix.md`, project log).
- Before the Play Store: legal placeholders to fill, expert review of exercise and food data, closed test (`../claww-ship-roadmap.md`, `legal/`).
- Open items: `open-items.md` and the owner's handoff file outside the repo.

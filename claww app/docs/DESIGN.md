# CLAWW: design

Drafted 2026-12-28. The code wins over this file. Values from `app/lib/theme.ts`; full spec in `../nextgen/claww-nextgen-build-plan.md` sections 5 and 6 (written before the premium pass, so check fonts against code). The website has its own [website/DESIGN.md](../website/DESIGN.md).

## Look

Dark only. Textured black cards; colour goes on data (lines, bars, rings, labels), one colour per area everywhere.

| Token | Value |
|---|---|
| `bg` / `surface` / `card` | `#050505` / `#0F0F10` / `#151517` |
| `fg` / `fgGray` | `#FFFFFF` / `#A1A1AA` |
| `textMuted` / `textFaint` (readable greys) | `#9A9AA3` / `#8A8A93` |
| `border` / `borderStrong` | white 8 % / 14 % |

`fgGrayDim` `#71717A` and `fgGrayDimmer` `#52525B` are for icons and borders, never text (`app/lib/contrast.test.ts`).

`AREA_COLORS`: workouts `#3B82F6`, nutrition `#22C55E`, recovery `#2DD4BF`, sleep `#818CF8`, steps `#F59E0B`, burned `#FB923C`, activity `#FBBF24`, streak `#F472B6`, water `#38BDF8`, engine `#A855F7`, score white. Food ratings: good `#4ADE80`, okay `#FBBF24`, poor grey `#C4C4CC`. `danger` `#EF4444`.

Type: Bricolage Grotesque (`BG`, `bg()` in `theme.ts`); Inter (`FONT`); Caveat (`FONT_HAND`) only for the Coach's Pen note. Nothing under 11 px; numbers use tabular figures (build plan 5.2).

Rules:

- Colours and surfaces only from `lib/theme.ts` and `components/ui/`. No new hard-coded hex in screens. No emoji in the UI; use `components/ui/Icon.tsx`. (`../claww-v2-phased-prompts.md`, standing rules)
- Every touch target at least 44 x 44 (build plan 5.4). Icon buttons need a label (`ui/IconButton.tsx`).

## Shared parts (`app/components/ui/`)

Reuse before adding one. `Button`, `Chip`, `Segmented`, `Stepper`, `TickButton`, `FieldInput`, `TimeWheelPicker`, `BottomSheet`, `Surface`, `Well`, `Glass`, `TintTile`, `Hero`, `ProgressRing`, `ProgressBar`, `SectionHeader`, `SectionLabel`, `Typography`, `PenMark`, `WriteOn`, `Toast`, `StateView`, `ErrorCard`, `Skeleton`, `AppHeader`, `TabBar`.

One control per job: one stepper, one action colour per area, one word per idea (`process/LESSONS.md`).

## Words

- Plain English a beginner understands; short labels. Household units first with grams (`120 g · 1 katori`).
- Never "AI". Say "estimated" when it is. No medical claims.
- No guilt. Say what to do next.
- The word is "Nutrition", not "Diet" (build plan section 2). The pen note is at most 40 characters (`database/schema.sql`, `pen_marks.note`).

## Motion and feel

`app/lib/motion.ts` and build plan 5.5: cards rise once, rings fill once, the pen underline draws once, no looping decoration. No bounce (guess: from the owner's UI feedback). Light haptic on set done; success haptic on a record or closing the day. Respect Reduce Motion. Blur only on the header and tab bar.

## Required states

Every screen: normal, loading (`Skeleton` in the real layout's shape), empty (with a next step), offline (logging still works, `OfflineBanner`), error (retry, `ErrorCard` / `StateView`). Never a blank screen.

- Optional check-ins can always be skipped and never block.
- Ask for notification permission at a useful moment, never on cold start.
- No destructive button next to a frequent one; delete via ⋯ or swipe, with Undo.

## How UI changes are made

1. Research how good apps do it (`process/review-charter.md`).
2. Show the owner a mockup and wait for OK.
3. Build, then check every changed screen and state on the phone (`verify` skill).

# CLAWW v2 design: an app that visibly adapts to you, with ease

Design document **v2**, 2026-11-30. Status: **draft for the owner's review**. Replaces v1 (kept privately with the audit files). v1 was engine- and data-first and scored 7/10 on Claude's own review; v2 puts the user experience first and folds every v1 fix in.

Inputs: the three audits (171 findings, `C:\College\claww\audit2\handoff\`), the owner's three PDFs, kept privately outside the repo (`6052.pdf` exercise library, `CLAWw_Meal_Scanning_Issues_8_Cases.pdf`, `CLAWW_Health_Connect_Inputs.pdf`), the code, and the owner's answers in this conversation.

---

## 1. Intent

**The owner's goal:** "the app adapts to you and helps you reach your goal", with everything easy to reach, reasonable and logical. **The bar:** the best fitness user experience in the world for its users.

**Who:** mixed users. Gym, home with a few weights, calisthenics only, yoga and mobility; beginners and experienced lifters; men and women aged 18+; students eating in a mess or hostel and people cooking at home; most with no fitness band, many on mid-range Android phones and small data plans.

**What success feels like, in a user's words after two weeks:** *"I barely had to type anything. CLAWW changed my plan because of what I actually did, I saw it happen, I said yes, and it was right."*

## 2. Strategy

### 2.1 The jobs users hire CLAWW for

| Job | Emotional side | Today's substitutes |
|---|---|---|
| Know exactly what to do today (train and eat) without planning it myself | feel guided, not lost | a gym trainer on WhatsApp, YouTube, a notebook |
| Get stronger or leaner without getting hurt | feel safe, feel progress | guessing weights, copying a friend |
| Eat right with the food I actually get (mess, home, canteen) | not feel judged | HealthifyMe, calorie guessing, nothing |
| See that I am progressing | feel proud, stay motivated | mirror, scale, memory |

### 2.2 Where CLAWW wins

| | HealthifyMe | Fitbod | MacroFactor | Hevy / Strong | Trainer on WhatsApp | **CLAWW** |
|---|---|---|---|---|---|---|
| Indian food, mess and home | strong | none | weak | none | varies | **strong, grams + katori** |
| Training adapts to your logs | weak | strong | none | none | slow | **strong** |
| Food adapts to your trend | some | none | strong | none | slow | **strong** |
| You *see* why it changed | weak | weak | medium | none | sometimes | **the Coach's Pen writes it on your plan** |
| Effort per day | medium | low | medium | medium | high | **under 60 s** |

(Competitor cells are Claude's general reading of these products, to be checked in the closed test, not measured facts.)

**Value innovation (consolidation):** one app where training and Indian food adapt *together*, visibly, at almost no effort.

### 2.3 North Star and measures

**North Star: weekly adapted-and-followed users**: people who, in a week, followed at least 3 planned days (a session or a day's meals) **and** kept at least one Coach's Pen change.

HEART focus: **Task success** (daily logging under 60 s, flows within tap budgets, no dead ends) and **Retention** (day 7 and day 28), with **Happiness** from one weekly tap: "Did CLAWW change your plan this week? Was it right?"

### 2.4 Leap-of-faith assumptions (tested first, section 12)

1. Users notice and value visible adaptation (desirability).
2. Users will tap one effort answer per exercise (usability).
3. Rules on thin data produce changes users agree with (feasibility).
4. Meal plans built from "what you can get" feel realistic (desirability).
5. Nothing we change makes anyone less safe (ethical).

## 3. UX principles (every screen is reviewed against these)

1. **One next action.** Every screen has one obvious primary action, in the thumb zone.
2. **Tap budgets.** Every daily log in 3 taps or fewer; a whole day's logging under 60 seconds.
3. **Never a dead end.** Every state (first day, loading, empty, offline, error, unknown food, failed scan) has a next step.
4. **One truth.** A number is the same on every screen, and long-pressing any number shows where it came from ("1,920 kcal = target 2,050 − 130, because your weight was flat for 2 weeks").
5. **Show the adaptation where you look.** Changes are written onto the plan itself by the Coach's Pen, never hidden in a settings page.
6. **Ask at the moment of need.** One question at a time, when it is useful, with "why I ask" and Skip.
7. **Undo over confirm.** Everything reversible is instant with Undo; only irreversible or account-level actions confirm (delete account; sign out, R37).
8. **Works anywhere.** Offline-first logging, smooth on mid-range phones, light on data.
9. **Speaks your language.** Grams with household measures (`120 g · 1 katori`), English, Hindi and Telugu, voice input.
10. **Calm.** At most 2 notifications, 2 pencil drafts and 3 ink marks a day; no guilt (exam week protects streaks); "Poor" is grey, never red.

## 4. Information architecture

Five places, each with one job. The coach speaks on Today; everything it changes is also visible where it changed.

| Place | Its one job | What moves here |
|---|---|---|
| **Today** (Home) | what to do now, and what the coach changed | the Adaptive card leaves the Progress tab and becomes Today's check-in; the day reads as a short timeline: check-in → session → meals → evening close |
| **Train** | your plan and your week | week strip, today's session, **build your own** (scored), add by muscle on the body map, training modes |
| **Eat** | today's meals and logging | meals as a **vertical list** (the swipe deck is removed, R17), recipes, meal editor, diary |
| **Progress** | proof you are moving | body map of the week's work, trends, **weekly letter** and **Plan history** (moved here from More) |
| **+** (centre) | log anything in one tap | photo, say it (voice), search, water, sleep, weight, activity, **Something hurts** |

Profile (avatar, top right): "What Coach's Pen knows about you", settings, units and language, privacy.

## 5. Core journeys with tap budgets

| Journey | Target | Flow |
|---|---|---|
| **First run** | under 90 s to a plan; first value under 2 min | 18+ check and health-data consent → goal → where you train and equipment → experience → days → body stats (limits enforced, R53) → injuries → diet. Then **the Coach's Pen writes your plan in front of you** (the pen animation draws the week); one tap to start |
| **Morning** | 0 to 2 taps | Today shows the session with the body map lit on today's muscles; optional check-in (how you feel, any soreness); a pencil draft only if two signals agree |
| **Workout** | 1 tap per set | Start → tick each set (as planned) or adjust → one Easy / Good / Hard tap per exercise → Finish. After an Easy or Hard set: "+2.5 kg next set?" in one tap. **Something hurts** is always one tap away |
| **Meal** | 1 to 4 taps | Ate as planned (1) · say it, "2 roti dal" (2) · snap (3 to 4) · search (3). Every path lands in the **meal editor**, so anything wrong is a two-tap fix |
| **Evening close** | under 6 taps, 15 s | catch-up for unanswered meals; sleep in 2 taps |
| **Weekly** | 30 s | the letter: what changed, why, what is next; Keep / Undo per line |

**Simple and Detailed modes.** Beginners start in Simple (one number, one cue, no jargon); experienced users start in Detailed (reps in reserve, volume, estimated max, data sources). Switch any time; the default comes from the experience answer.

## 6. The Coach's Pen: adaptation you can see

The owner's "Coachman" is the Coach's Pen: the coach writes changes onto your plan.

| Size | When | Looks like | Needs a yes? |
|---|---|---|---|
| **Ink mark** | small, safe, expected: +1 rep, +2.5 kg after the rule is met, calibration | old value struck grey, new value bold with the drawn underline, handwritten reason (Caveat) | No. Tap: why, Keep / Use my old plan |
| **Pencil draft** | bigger or unusual: trim today, swap for pain, change calories, move a day, add or swap a meal, move up a skill ladder | sketched in dashed grey pencil where it applies, with a small inline sheet: before → after, the reason, source chips ("from your logs", "from your band", "you said"), **Not now / Ink it** | Yes |
| **Weekly letter** | Sunday | what was inked, why, what is next | read; Keep / Undo per line |

**On "Ink it":** white ink traces the pencil line (about 350 ms, the existing `PenMark` underline timing), the old value is struck, the number rolls, a light haptic plays, and the change enters Plan history (undo for 7 days). Blur and slide, no bounce; Reduce motion gives a cross-fade.

**First-week guaranteed moments** (adaptation shows before data is rich): session 1, "Found your weight: 40 kg"; session 2, the first rep or weight change from the effort taps; day 3, the first food nudge from logged meals; end of week 1, the first letter.

**Limits and manners:** one draft on screen at a time; never during a set; safety drafts first; three declines of one kind in 14 days → that rule rests 14 days and the pen says so once. Copy: first person, short, numbers from the engine, the reason names its input. Never "AI", never blame.

**Implementation basis:** `pen_marks` gains statuses `draft` and `declined`; swap, move-day and calorie marks become drafts (today they change the plan on creation in `lib/penData.ts`); progressions stay ink marks.

## 7. Inputs: collected step by step, trusted by quality

Every input carries `source` (logged / user / device / estimate), `observed_at`, `days_of_history` and a confidence. Trust order: what you **do** (sets, reps, meals) > what you **tap** > device data > defaults.

**Rules:** confidence gates (for example sleep on 5 of the last 7 nights); two signals before a recovery- or device-driven change; missing data is never held against the user; sanity checks at entry (body-stat limits, outliers ignored, weight as a 7-day trend); learn from "no"; no band is the normal case, so readiness works from taps and logs alone.

| Moment | Ask |
|---|---|
| Onboarding | only what a safe first plan needs (section 5) |
| First sessions | Easy / Good / Hard per exercise; Something hurts → where |
| First lunch logged | home, mess, hostel or office? who cooks? |
| Day 3 | sleep by hand, or connect Health Connect (with the reason) |
| End of week 1 | how did the week feel? weight; do the days still fit? |
| Week 2 onwards, one at a time | favourite and disliked foods, budget, fasting days, more Health Connect, cycle tracking (opt-in) |

**"What Coach's Pen knows about you"** lists every input with its source and age, editable, with a learning meter ("learning you: 4 of 14 days").

Health Connect first update (owner's PDF): sleep duration, resting heart rate, steps, exercise sessions, body weight. The Play declaration (about 2 weeks of review) is filed at the start of that phase.

## 8. The engine: rules decide, never a model

Deterministic rules with confidence; a model may only word messages or read free text (CLAUDE.md principle 1). Rejected for now: a model deciding changes (unpredictable, hard to test, unsafe, fails offline) and a trained model (needs data from thousands of users; may advise later).

Extends `adaptive.ts`, `penRules.ts`, `trendReader.ts`, `planTree.ts`, `mealPlanner.ts`:
- **Workout:** effort taps as reps in reserve; in-session suggestions; readiness trim when two signals agree; pain → safe swap, never more load on that area; calisthenics moves along skill ladders.
- **Plan shape:** weekly sets per muscle in a band, each muscle about twice a week, balance (the existing `checkPlan`).
- **Nutrition:** the existing calorie rule (at most 5 % and 100 kcal, never under 1,200 kcal, once in 14 days), gated on enough weight and meal logs; always expressed as food.
- **Recovery:** minimum data and two signals (fixes R51); one sleep wording (R14).
- **Safety ceilings:** an injured area is never loaded more; weekly change limits; 18+ only.

## 9. Training: every kind of user

- **Modes:** gym, home (equipment list), calisthenics (skill ladders), yoga and mobility, mixed.
- **Exercise library v2:** about 400 exercises, each reviewed by the certified trainer: muscles (a join table, with `primary_muscle` and `secondary_muscles` kept in sync for the engine), equipment, level, reps or seconds, default dose, easier and harder links, alternatives, contraindications, aliases, licensed media (the slot stays empty until media exists), reviewer and date. Sources: the owner's 243-record library, the current 203 seeds, `free-exercise-db` data (public-domain dedication; images not used until their licence is confirmed). No creator or book content is copied.
- **Build your own, scored:** pick by muscle on the body map or by search; a live 0 to 100 score from `checkPlan` (sets per muscle, twice a week, balance, big lifts first, rest between same-muscle days, length, equipment, injuries); each problem comes with a one-tap pencil-draft fix. Beginners start from a template.
- **Body map:** real front and back art (MIT base `react-native-body-highlighter`, licence file to confirm, or commissioned art) on Today (today's muscles), Train (pick by muscle) and Progress (the week's work, recovery). 3D is a later showcase once the player runs smoothly (R5).

## 10. Food: real life, not a textbook

- **Database v2:** about 1,500 foods; every row with source, confidence, raw or cooked, grams per household unit, Hindi and Telugu names; nutritionist-reviewed. Sources now: USDA (public domain), Open Food Facts (ODbL), nutritionist-written recipes. IFCT 2017 and INDB only after written permission (Claude drafts the requests; the co-founder sends them). No scraping. Search moves to a proper index first (fixes R55: only 200 foods load).
- **A dish is a recipe:** a `recipes` table on top of `dish_items`: steps, time, servings, cooked yield, raw or cooked per ingredient; nutrition computed from the ingredients. Recipe screen: grams with household measures, steps, **Scale to my protein target**, diet-aware swaps, **I cooked this** (logs exact grams).
- **One meal editor** for scans, logged and planned meals (owner's case 8): photo, name, servings, totals with micronutrients, one row per food (any quantity, grams by default, ±10 g, unit picker, delete), add food, meal type, date, time; opened from every place a meal appears. Unmatched meals get estimated micronutrients labelled "estimated" (case 6).
- **Today's meals as a list:** Breakfast, Lunch, Snack, Dinner; each row has **Ate it · Swap · Ate something else**; tapping opens the recipe or the editor. "Ate it" logs real grams, never an unchecked 1,310 kcal (R58).
- **Realistic plans** (tuning `mealPlanner.ts` and its templates): foods you already eat, repeats allowed, at most 1 or 2 new foods a week, household portions, familiar protein; customise with **lock a meal**, **mess mode**, an eating-out day, fasting days, budget, who cooks.
- **Scanner:** measured before it is tuned (section 12, L4): one-step vs double compression, the current model vs another, with vs without context; top-3 guesses when unsure; every scan lands in the meal editor; dev text hidden in store builds.

## 11. Access, quality and trust

- **Language:** English, Hindi and Telugu for UI text and food names; voice logging ("say it") in all three.
- **Accessibility:** 44 dp targets, TalkBack labels and order, font scale to 200 % without clipping, contrast (already tested in `lib/contrast.ts`), ratings never by colour alone, Reduce motion respected.
- **Performance budgets** (Samsung A14 class): cold start under 2.5 s to a usable Today; 60 fps lists and player; tap response under 100 ms; under 5 MB of data a day without photos.
- **States:** every screen has first-day, loading (skeleton), empty, offline and error states, each with a next step.
- **One truth:** one store per fact, refreshed together after any write and at midnight; one fetch per table per screen focus (fixes the 86-request cold start).
- **Safety and privacy:** 18+ at launch (DPDP treats under-18 as children needing verifiable parental consent; Play target audience 18+); a specific, withdrawable health-data consent at sign-up; **Something hurts** in the player and the + menu; red-flag symptoms (chest pain, dizziness, fainting) show "stop and get medical help"; cycle tracking later, opt-in, no fertility predictions; no data sold or shared. Legal points to be confirmed by someone with legal knowledge before launch.
- **Analytics on before testing:** PostHog and Sentry keys set, events defined in section 12.

## 12. Proving it: the evaluation system

| Layer | Proves | How | Pass |
|---|---|---|---|
| **L1 Safety rules** | the engine never crosses a ceiling | property tests over thousands of random histories (extends today's 1,034 passing tests) | 0 violations, every run |
| **L2 Persona simulator** | good behaviour over time | deterministic 12-week runs of about 20 personas through the real engine, planner and pen; a readable timeline per persona | trainer and nutritionist sign-off; first visible change by session 2 or day 3; clearly different plans for different people; 0 unsafe items |
| **L3 Data quality** | food and exercises are right and complete | validators, reference spot-checks, coverage of the 200 most-eaten Indian dishes and every mode × level × equipment | 100 % coverage; reviewer sign-off |
| **L4 Scanner** | photos are read right | a labelled set (owner's logged photos, the 8 cases, audit scans, opted-in tester photos, commercially licensed public sets) scored by script | right dish first ≥ 80 %, in the top 3 ≥ 95 %, protein within 25 % (a gate once the set reaches 60) |
| **L5 Phone regression** | the app works end to end | the 50 round-2 use cases via `audit2/a2.py`, last on a production build | all pass; no High findings |
| **L6 Usability tests** | people can do it with ease | 5 users per round (beginner, mess student, experienced lifter, woman 30+, person 45+), think-aloud, timed tasks: first run, log a day, finish a workout, fix a wrong scan, find why a number changed | 9 of 10 tasks done unaided within budget; SUS 80+ |
| **L7 Real users** | people notice and trust it | closed test (12+ testers × 14 days); events `draft_shown`, `draft_inked`, `draft_declined`, `mark_undone`, `first_adaptation_day`, `daily_log_seconds`; the weekly tap | ≥ 60 % "noticed", ≥ 50 % of drafts inked, < 15 % undone, 0 safety reports, day-7 retention tracked |

Every screen also passes a design review against section 3 (skills: ui-design-review, a11y-enforcer) before L6.

## 13. Phases

| # | Phase | Done when |
|---|---|---|
| 0 | Re-baseline against the owner's recent changes | every finding marked still there / fixed / moved |
| 1 | Trust fixes: safety, one truth, validation, security, request storm, offline, 18+ and consent | all High findings closed; L1 green; L5 passes on the dev client |
| 2 | Inputs and engine (sections 7, 8) plus the L2 simulator | personas signed off |
| 3 | Data: exercise library v2, food database v2 with recipes (alongside phase 2) | L3 passes; licences recorded |
| 4 | Core screens: IA move, Today timeline, meal editor, meal list, plan builder by mode, build your own, scanner tuning | owner's 8 cases pass; L4 met; tap budgets met |
| 5 | Coach's Pen v2: drafts, ink animation, letter, body map, learning meter, Plan history, Simple / Detailed | every change visible and undoable; limits respected |
| 6 | Access and extras: Hindi and Telugu, voice, Health Connect's five inputs, cycle tracking | denied permissions still fully work; an L6 round passes |
| 7 | Polish and proof: motion scale, design tokens, performance budgets, production build | L5 on production; L7 targets met in closed testing |

## 14. Decisions

**Owner's:** reviewers are the co-founder, a nutritionist and a certified trainer (trainer: exercises, blueprints, injury rules; nutritionist: foods, recipes, templates, scan labels; co-founder signs off). Claude picks the best option for age, photos and licences.

**Claude's calls (owner to check):** rules engine with confidence; "Coachman" = the Coach's Pen with ink marks and pencil drafts; grams with household units together; 18+ at launch; a layered scanner test set; no scraping and licence-first food sources; a 2D body map now; the swipe deck removed; the Today / Train / Eat / Progress / + structure; Simple and Detailed modes; Hindi and Telugu; unreviewed data stays behind a flag and safety rules use reviewed data only; this design extends the NG-phase work and rebuilds nothing.

**Left to the builder:** rule thresholds (start from `ADAPTIVE_CONFIG` and the Health Connect PDF, tune on L2), table and column names, animation timings within `lib/motion.ts`, score weights, which second vision model to try.

## 15. Sources

INDB paper https://pmc.ncbi.nlm.nih.gov/articles/PMC11277795 · IFCT 2017 https://www.fao.org/food-composition/tables-and-databases/detail/(country--date)-title-9/en · free-exercise-db https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/README.md and https://github.com/yuhonas/free-exercise-db/issues/12 · react-native-body-highlighter https://classic.yarnpkg.com/en/package/react-native-body-highlighter · MacroFactor https://macrofactor.com/macrofactors-algorithms-and-core-philosophy/ · DPDP Act https://www.indiacode.nic.in/bitstream/123456789/22037/2/a2023-22.pdf · KPMG on DPDP in health https://kpmg.com/in/en/insights/2025/12/the-privacy-prescription-impact-of-dpdp-act-and-rules-in-healthcare-and-life-sciences-sector.html

## 16. Owner update (2026-12-01)

The 18+ age gate is **on hold**: the owner will decide the minimum age later. Until then onboarding keeps its old 13-80 age range, and the under-18 screen is removed. Everything else in section 11 (consent, Something hurts, privacy) stands.

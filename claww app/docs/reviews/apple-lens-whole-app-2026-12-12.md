# CLAWW through the Apple lens: whole-app review

Date: 2026-12-12 · Reviewer: Opus (designer role) · Lens: `docs/process/apple-lens.md` (8 checks)
Evidence: the latest phone screenshots in `C:\College\claww\shots\` (plan-4, plan-4b, plan-6, audit) and the task 8 mockups. **Not re-checked on the phone today.** Some screenshots are a few days old.

**Overall: 6/10 against Apple's bar.** The engine, the Coach's Pen and the player are strong and genuinely original. What holds the app back is everywhere at once: too many ways to do one thing, numbers shown before meaning, the same fact repeated, empty states that look broken, and placeholder body art.

---

## 1. Screen by screen

Size: S = under a day, M = 1–3 days, L = a week or more (builder time).

### Home: 5/10
| Check | Finding | What Apple would do | Size |
|---|---|---|---|
| Purpose | Three headers on top of each other: "Today · Friday 11 Dec", then "Good evening, Kashyap", then the coach line. | Keep one: the greeting, with the date small above it. | S |
| One voice | Four summaries of the day: coach line, Daily progress rings, the Steps / Today / Streak tiles, and the TODAY hero. | Keep the greeting, the coach line and one hero (the next thing to do). The rings become one compact row that opens the detail. Move the tiles into that detail. | M |
| Problem + fix | The sleep card asks one question with three answers: "I will log it", "Skip sleep", "Not now". | Show one row, "Last night · 7 h 10", where you drag the hours or tap the number to log. Swipe the row away to dismiss it. | S |
| Craft | In the evening with no data, it shows 0 %, "— / 420 kcal" and "— / 100", which looks broken. | Before there's data, give each ring a line saying what fills it ("Fills when you log breakfast"). | S |
| One place | The pencil at top right and the + in the tab bar both start logging. | Remove the pencil from every tab. The + is the one way in. | S |

### Train: 6/10
| Check | Finding | What Apple would do | Size |
|---|---|---|---|
| Purpose | "WEDNESDAY · WEEK 1 OF 6", then "TODAY · LEGS", then the big "Legs": the day is named three times. | Show "Legs" once, with "Week 1 of 6" small above it. | S |
| One place | The hero's "Exercises ›" points to the list that is right under it. | Remove that link. Make the hero's main button Start. | S |
| Craft | Rows show empty grey pills where sets and reps should be, so it looks unfinished. | Show the sets and reps, or nothing. Never an empty pill. | S |
| Edit in place | The plan can't be edited in place. | Task 8 v2: hold to edit, the body as the verdict, tap the problem to get the fix. | L |
| Craft | The live session bar covers the last rows. | Add space at the bottom of the list while a session runs. | S |

### Workout player: 8/10 (the best screen)
| Check | Finding | What Apple would do | Size |
|---|---|---|---|
| One place | The weight appears three times: the Target card (35 kg), the big "35 × 8", and the kg ruler. | Make the big number the control: drag on "35" to change it, like the iOS timer picker. Remove the Target card and put the plate drawing small under the number. | M |
| Craft | Two grabber handles (top and bottom sheet). | Keep only the sheet's handle. | S |
| Strengths | The Pen note ("Struggled (75 % of target), so the rep target drops to 8"), "Last time · Use", and one big Done. | Keep all three. This is the Apple standard to copy elsewhere. | n/a |

### Food tab: 6/10
| Check | Finding | What Apple would do | Size |
|---|---|---|---|
| One place | Scan a meal, Search and Barcode are three buttons for one job, and the + sheet repeats them. | One "Log food" button. It opens the camera, with Search and Barcode as modes inside it, like the iPhone Camera's Photo / Video. | M |
| Direct | Logging a planned meal takes "As planned" or "Different" buttons under every meal. | Tap the meal's circle to tick it as eaten (like Reminders). Press and hold for "Different" or "I skipped it". | M |
| Result over maths | An empty 0-of-2,734 ring tops the screen in the morning. | Lead with the plan ("Breakfast at 8:30 · poha"). The ring fills in as you eat. | S |
| Strength | The day plan as a timeline is right. Keep it. | n/a | n/a |

### Check your meal (editor): 7/10
| Check | Finding | What Apple would do | Size |
|---|---|---|---|
| Purpose | Four meal-type chips at the top, though the meal is already guessed from the time. | Show the guess as text ("Snack · 11:33 pm ▾") and tap to change. Remove the chips. | S |
| Result over maths | Five micronutrients sit straight under the total. | Show kcal and protein; Carbs, Fat and micros open on a tap. | S |
| Strength | Steppers by household unit, swipe to remove with Undo, remembered quantity. | Keep. | n/a |

### Quick log (+ sheet): 7/10
| Check | Finding | What Apple would do | Size |
|---|---|---|---|
| One place | Three of the six tiles are food (Scan, Add food, Barcode). | Show 4 tiles: Food (camera first), Water (+250 ml straight away, already direct), Sleep, Activity. | S |

### Progress: 4/10
| Check | Finding | What Apple would do | Size |
|---|---|---|---|
| Craft | The audit screenshot shows a huge empty black area under "This week". The loading or empty state failed. | Show a skeleton, then content, never a void. | S |
| Result over maths | "Level 19 · 15 XP to Level 20" and a level ring are the first thing you see. | Lead with the body: muscles trained this week, recovery fading as days pass. XP and level move into the detail. | L |

### Week review: 6/10
| Check | Finding | What Apple would do | Size |
|---|---|---|---|
| One place | Three stacked buttons (Watch your week, Share your week, Start week 2) plus a footnote. | One main button, Start week 2. Put Watch and Share behind a share icon at the top. Drop the footnote. | S |
| Craft | An empty week still shows "0 kept · 0 undone" chips. | Empty week: one sentence, no chips. | S |

### Setup flows (workout, meals, onboarding): 7/10
These already got shorter and pre-filled (Plan 4b). The Apple check left: every question the app could work out from data already given should go. Sex, height and weight come from the profile, and the meal type comes from the time. **S each.**

### App-wide: craft
| Finding | What Apple would do | Size |
|---|---|---|
| Labels in all capitals with dots everywhere (TODAY · LEGS, FRIDAY 11 DEC, WEEK 1 IN ONE LINE). This reads as a template. | Use sentence-case small labels, or nothing. | S |
| Glows and gradients on every hero card. | Spend glow on one thing per screen: the next action. | S |
| Pencil and avatar on every tab header. | Remove the pencil. The avatar opens the profile. | S |
| Body art is placeholder shapes, close to emoji. | See section 3. | L |

---

## 2. What changes across the product (predicted knock-on)

1. **The body becomes CLAWW's signature.** Once it's realistic, it appears in 6 places: Train edit (plan balance), Progress (trained and recovering muscles), the player's How-to (muscles worked), session complete (worked muscles lighting up), Home's recovery line, and onboarding's "what hurts" (tap the knee). One piece of art serves six features, which justifies spending on it.
2. **Numbers move one level deeper everywhere.** The plan score, Level / XP, Daily goal %, Recovery 64/100 and the macro ring all lead with a sentence or a picture, with the number one tap away. The maths stays exactly the same.
3. **Edit in place spreads.** After the week plan come the meal plan (hold the day to swap or reorder meals), the calorie and macro targets (edit straight on the Food tab's macro card, which closes the "no targets editor" open point), and Profile basics.
4. **One way to log.** The + is the only entry. The pencil goes, and the Food tab's three buttons become one. Quick log goes from 6 tiles to 4.
5. **Save buttons disappear** everywhere except when something new is created ("Log it" for a new meal stays; it's an "Add").
6. **Home gets shorter:** greeting, coach line, one next-action hero and a compact rings row. Everything else lives on its own tab.
7. **Plan 6 tasks 9–11:** each mockup now carries an Apple-lens section. Task 11 (the five places) should test **4 tabs + the + button and no pencil**.
8. **Process:** the review charter gains a fifth question (`docs/process/apple-lens.md`). Saved in memory so every future session applies it.

---

## 3. Realistic body art: what we should do

**Goal:** a real body with visible muscle definition, front and back, male and female, where each muscle can still be coloured and tapped.

**Recommended: render a real 3D body, and draw tap-and-colour shapes on top.**

1. **Buy a commercial écorché (muscle) 3D model.** It costs roughly $50–150. Candidates: CGTrader's [Human Anatomy Kit, commercial](https://cgtrader.com/3d-models/character/anatomy/human-anatomy-kit-commercial) (male, and a female kit [exists](https://www.cgtrader.com/3d-models/character/woman/female-anatomy-kit-commercial)), or Blender Market's [Muscle Anatomy Visualized](https://blendermarket.com/products/muscle-anatomy-visualized--ecorche). Read the licence tier first: some tiers cap sales or views per project.
2. **Render it in Blender** (the Blender connection is already set up). Use soft studio light on our near-black background, with an athletic but realistic build, not a bodybuilder. Make front and back, male and female: 4 images, about 1,080 px tall, roughly 60–120 KB each as WebP.
3. **Trace each muscle group into a vector shape** from the same camera. Blender renders a mask per muscle object, and we vectorise each one into an SVG path. The shapes sit exactly over the render and do two jobs: tinting (blue fill, amber glow) and tap targets.
4. **In the app:** the rendered image underneath, the SVG shapes on top. `BodyMap.tsx` keeps its props (`muscles`, `color`, `views`), so every current user of it upgrades without changes.
5. **Taps:** small muscles get slightly larger invisible tap areas, and the muscle chips stay as a backup.

**Why not the others:**
- **Z-Anatomy** (free) is [CC BY-SA 4.0](https://github.com/Z-Anatomy/Models-of-human-anatomy), and some parts are non-commercial. The share-alike terms are a risk for a paid app. Avoid it unless a lawyer approves.
- **react-native-body-highlighter**, named in the spec, is flat and cartoon-like, the same problem we have now.
- **A commissioned illustrator** (WorkoutLabs-style [licensing](https://workoutlabs.com/exercise-illustrations-licensing/)) is consistent but expensive and slow to quote.
- **A live, rotatable 3D body in the app** is the most impressive option, but too heavy for mid-range phones today. Revisit after launch.

**Effort:** about 1–2 days of Blender and tracing work, plus a day to wire it into `BodyMap.tsx`. **Needs from you:** OK to spend about $50–150 on the model, and the choice between male only first or both bodies at once (the beginner-woman persona argues for both).

---

## 4. Suggested order

1. **Quick craft fixes (S), one Sonnet batch:** remove the pencil, the empty pills and the all-caps labels; fix the broken-looking empty states (Home rings, Progress void, Week review chips); one header on Home and Train; add space under the live bar.
2. **Body art:** first version **done 2026-12-12** (Open Muscle Map, MIT, reviewed at 7.5/10 in `apple-lens-body-map-2026-12-12.md`, with its own list of improvements and when to do each). The realistic Blender body comes last. Task 8 v2 and the Progress redesign are now unblocked.
3. **Task 8 v2, build your own (L)**, after the body art.
4. **One way to log (M):** the + only, Food as camera-first, tap the circle to tick a planned meal.
5. **Player: the big number becomes the control (M).**
6. **Progress led by the body (L)**, and numbers one level deeper everywhere.

Each needs a mockup and your OK first (process v2). Sonnet builds, and each screen is checked on the phone before it's called done.

## 5. Craft batch, 2026-12-12: what was done and what was noted for later

Done (three parallel Sonnet sessions, checked on the phone): the pencil is gone; labels are sentence case; Home has one header with "Fills when..." ring lines; Progress has skeletons; Week review has one main button and a share icon; the + sheet has 4 tiles; the camera has Photo · Search · Barcode modes; Train names the day once, has no empty pills and leaves space under the live bar; the player has one grabber; Food leads with the plan; the meal editor shows kcal and protein first; the body map is polished.

Noted for later, with when:
| Item | When |
|---|---|
| Home sleep card still asks one question with 3 answers (drag-the-hours row) | Next craft batch |
| Mid-week Week review is one line on an empty screen: show the sessions so far and the marks made this week | Task 11 (the five places) |
| The barcode screen has no Photo / Search mode row | With the "one way to log" item |
| The meal editor shows the meal type and the time on two rows (could be one line) | Next craft batch |
| Progress shows a 6 s skeleton on a dev build | Measure on the next APK |

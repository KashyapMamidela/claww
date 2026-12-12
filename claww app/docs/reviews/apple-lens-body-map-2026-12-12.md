# Apple lens: body map (2026-12-12)

What I reviewed: the Open Muscle Map integration, from phone screenshots in `C:\College\claww\shots\muscle-map\` (Workouts card and rows, the exercise guide's Muscles tab, and the Progress recovery map before and after the change to light up muscles that need rest).

**Score: 7.5 / 10** (the old ovals were 3). The shapes are now real anatomy with grooves, and the figure reads even at 34 px. What keeps it below 9: the body only displays. It isn't yet the object you act on.

## The 8 checks

| # | Check | Verdict | What Apple would do |
|---|---|---|---|
| 1 | Purpose | Pass. It answers "what did I work" and "what's tired" | Keep these two meanings and add no third |
| 2 | One object, edited in place | Not yet | The body becomes the plan's verdict in task 8 |
| 3 | Show the result, hide the maths | **Fail on Progress**: ten score chips under the body repeat what the body already shows | Show chips only for the muscles that need rest (up to 3), plus one line, "Everything else is fresh". Numbers appear on tap |
| 4 | Problem and fix in one gesture | Not yet | Tap a tired muscle and a small bubble appears: "Go easy: swap Romanian deadlift for leg curl today" |
| 5 | Direct manipulation | Not yet | Tap to inspect. In build-your-own, drop an exercise and watch its muscles fill |
| 6 | No Save or confirm | N/A | |
| 7 | One voice | **Risk**: the same figure means "worked" in blue (Train) and "needs rest" in teal (Progress) | Keep the area colours, and give Progress a tiny key: "Glow = needs rest" |
| 8 | Craft | Mostly good | (a) The rest glow is too faint at high scores, because the curve is linear and a muscle at 90 shows only a quarter. Use an eased curve so 90 shows about 40% and 70 or lower is full. (b) The head and hands are flat dark blobs and draw the eye: soften them to the silhouette colour. (c) The sculpt gradient barely shows at 84 px: strengthen it below 120 px. (d) Lit muscles should fade in over 300 ms when they change, and not with Reduce motion |

## Improvements and when to do them

| Improvement | Size | Right time | Why then |
|---|---|---|---|
| Eased rest-glow curve, soft head and hands, stronger sculpt at small sizes, "Glow = needs rest" key | S | **Next Sonnet prompt that touches the body map**, or the first craft batch | It's a few lines in `BodyMap.tsx` and `fatigueIntensity.ts`, so there's no reason to give it a session of its own |
| Progress shows only the muscles that need rest, with numbers on tap | S | **Task 11 (the five places)**, when Progress is rearranged | Progress layout changes there anyway |
| Tap a muscle for its fix bubble (`onMusclePress`) | M | **Task 8 v2 (build your own)** | The v2 mockup already designs it, so building it once there avoids redoing it |
| Muscles fill live as sets are logged in the player | M | **Player polish** (the "player number as the control" item in the whole-app review) | Belongs with the player's own redesign |
| Fade-in when muscles change | S | With task 8 | Task 8 is the first place they change while you watch |
| Scroll smoothness check on a preview build; pre-drawn images if it still stutters | S–M | **Next APK** | Dev builds can't give a true number |
| Realistic rendered body (Blender MPFB trial) with masks that turn into tappable shapes automatically | L | **Last**, as you said | The props are already stable, so it drops in without changing any screen |
| One muscle vocabulary: 32 ids shared by the catalog, recovery and the body | M | **With the free-exercise-db import** (GitHub scan, step 2) | The catalog gets new muscle data then |

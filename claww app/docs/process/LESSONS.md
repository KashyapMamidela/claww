# Lessons: mistakes made once, never again

Every session reads this. Add a line whenever a mistake costs a round. Newest at the bottom of each section.

## Process

- **Items silently dropped from a prompt.** (The food-list paging blocker took two rounds.) → The report repeats every requested item with done / not done / why.
- **"Done" without checking on the phone.** → A change to a screen is done only when it is seen on the phone; the app tour runs every PR.
- **New UI reached the phone before the owner saw it** (swipe to remove). → Research, then a mockup the owner approves, then build.
- **Fixes bundled into one commit when short on budget.** → One commit per item; if budget runs out, stop and report what is left.
- **The builder typed on the owner's phone while he was using it.** → Ask before every phone session; stop if the screen shows another app in use.
- **AI reviewing AI-made data was treated like expert review.** → Pre-reviews are hints. Only the trainer and nutritionist set `reviewed_by`; experts get clean sheets with no pre-ticked verdicts.
- **A long session lost detail after compaction.** → Decisions live in files (this one, the handoff, the plan). One fresh session per plan.
- **Opus started doing builder work** (a one-line CI fix, running SQL). → Opus plans, designs and reviews; Sonnet builds; Opus verifies after.

## Code and data

- **Supabase returns at most 1,000 rows per request.** Any list that can grow (foods, units, logs) is read in pages with `.range()`.
- **Node on CI is 22.** Scripts that load `.ts` files directly need it; check CI after any script change.
- **Tests must not write files into the repo** (simulator, data report). Only an explicit `npm run` command writes.
- **A "serving" equal to the sum of ingredients is wrong** (1,233 dishes were 2.5x too big). Portions come from the category (bowl 150 g, plate 300 g, piece).
- **Raw vs cooked weight.** Rice, dal and batters gain water; fried food absorbs only part of the oil; syrup sweets keep part of the syrup.
- **Units people understand.** Every food: its natural unit, grams, and at least one more; labels short ("bowl"), grams always shown.
- **Pattern-generated text can be wrong, not only plain** (a shrug got a row cue). Generated content is checked item by item or not shipped.
- **The server can run older code than the app** (`generate-plan` was a month old). After changing `_shared` logic used by a function, plan its redeploy.
- **Never delete rows users may have logged.** Retire them (`retired = true`).
- **Live SQL, deploys and merges need the owner's yes in chat**, every time.

## UI and UX

- **Change food in natural units** (1 roti, ½ bowl), not ±10 g; grams are the fine-tune.
- **No destructive button next to a frequent one**; delete lives in ⋯ or a swipe, always with Undo.
- **One control per job across the app** (one stepper, one action colour per area, one word per idea).
- **Never a blank or grey screen**: a loading view with a way back, or a clear message.
- **Honesty in numbers**: estimated values say "estimated"; an incomplete meal says so.

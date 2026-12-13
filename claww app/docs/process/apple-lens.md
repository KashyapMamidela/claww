# The Apple lens: a fifth review question

Added 2026-12-12 at the owner's request. Every review in `review-charter.md` (works, looks right, fits real life, could be better) now also asks this question for every screen and flow. This file joins the charter once this branch reaches `main`.

## The question

**"If Apple shipped this screen, what would they remove, merge or make direct?"**

Answer it with the eight checks below. A screen passes when each check has an answer we can defend.

| # | Check | What we look for in CLAWW |
|---|---|---|
| 1 | **Purpose** | Can you say in one sentence why this screen exists? If two screens share that sentence, merge them. |
| 2 | **One object, edited in place** | Change things where they live (the plan, the meal, the day). No separate "builder" or "editor" screen when the object can become editable where it is. |
| 3 | **Show the result, hide the maths** | Lead with a picture or a plain sentence ("Legs are light"). Scores and part breakdowns sit one level deeper. |
| 4 | **The problem and its fix are one gesture** | Wherever we name a problem, the one-tap fix sits right there, with Undo. Never a list of problems on its own. |
| 5 | **Direct manipulation** | Drag, swipe and hold move real things: the row follows the finger exactly and settles smoothly when let go. A form field is the fallback, not the default. |
| 6 | **No Save buttons, no "Are you sure?"** | Changes save as you make them. Undo replaces confirm. A confirmation is only for something permanent (deleting the account). |
| 7 | **One voice, one place** | The Coach's Pen is the only voice for changes. A fact appears in one place, not three. |
| 8 | **Craft** | Inter at the right sizes, real art (no placeholder shapes or emoji), springs with no bounce on things that just appear, haptics only on pick-up / drop / done, works with Reduce motion and large text. |

## How to report it

Each screen gets one line per failed check: **what to remove / merge / make direct**, plus a rough size (S / M / L). Predicted changes that ripple to other screens are listed under "Knock-on".

## Engineering at the same level (added 2026-12-12)

Engineering is not just combining libraries. Every plan and build prompt names at least one thing we **invent** to reach the goal faster or better (a pipeline, a generator, a tool), and why it beats gluing existing pieces together. Example: render the body once in Blender and generate every muscle's tap-and-colour shape automatically from its mask, instead of drawing shapes by hand. When no invention helps, the simplest thing that works still wins.

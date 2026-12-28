# CLAWW: project rules

CLAWW is a fitness app that adapts to you: Expo React Native (`app/`), Supabase Postgres with RLS (`database/schema.sql`), Deno Edge Functions (`supabase/functions/`, shared logic in `_shared/`). Public GitHub repo `KashyapMamidela/claww`.

**Read first, every session:** `docs/process/LESSONS.md` (mistakes not to repeat) and `docs/process/review-charter.md` (how we judge work). Current state and open items: `C:\College\claww\SESSION-HANDOFF.md` (outside the repo).

## Non-negotiable principles

1. **Rules compute numbers, never a model.** Deterministic logic first; a model may only name things or word messages; output is validated and clamped, with a fallback.
2. **Never show "AI"** as a label, badge or disclaimer anywhere in the UI.
3. **RLS on every table**, owner-scoped policies; new columns stay covered. A new user table also goes into `exportUserData`, account deletion and `docs/legal/data-safety.md`.
4. **Schema changes live in `database/schema.sql`**, idempotent (`IF NOT EXISTS`), copied to `docs/v2-pending-<n>.sql` for the owner to apply. Never a separate migration file as the source.
5. **Honest numbers:** estimated values say "estimated"; nothing is marked reviewed except by the trainer or nutritionist.
6. **Never lose a set or a log:** save on the phone first, then send; a retry never duplicates a row.

If a request conflicts with what the code does, say so instead of guessing.

## Safety rules

- Never commit keys, `.env`, personal data, audit files or the handoff file.
- **Live SQL, deploys, merges, EAS builds and deleting data need the owner's yes in chat**, every time.
- Never force-push or rewrite history; one branch per task; PRs to `main`.
- **Ask before using the owner's phone**; stop if another app is in use.
- No downloads without the owner's yes (file, source, size).

## How we work

- **Opus** plans, researches, designs and reviews. **Sonnet** builds from a plan in `docs/superpowers/plans/`, test first, one commit per item.
- **UI changes:** research (Mobbin, Dribbble, Pinterest, design awards, leading apps), a mockup the owner approves, then build.
- **Every builder report:** each requested item with done / not done / why; tests, `tsc`, CI; the app tour screenshots in `C:\College\claww\shots\<plan>\tour\`; what was not checked; rulings with their cost if wrong.
- Pure logic goes in modules without React Native imports so Vitest can load them.
- **Checking a change:** use the `verify` skill (`.claude/skills/verify/SKILL.md` at the repo root). A Stop hook runs the type check and tests before Claude can finish.

## Where things are

- What we are building: `docs/PRODUCT.md`; how it looks and reads: `docs/DESIGN.md`; data, keys and access: `docs/SECURITY.md`
- Design spec: `docs/superpowers/specs/2026-11-30-coachman-adaptive-and-data-design.md`
- Roadmap and plans: `docs/superpowers/plans/`
- Data sources and builders: `database/exercises/`, `database/foods/` (edit the source files, never the seed SQL)
- Review sheets for experts: `C:\College\claww\review\` (outside the repo)
- Run commands, phone testing and the two-account database test: the `verify` skill
- Old phase-by-phase history (V2, NG and SHIP phases): `docs/history/project-log.md`

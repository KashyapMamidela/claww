# CLAWW: security and data

Drafted 2026-12-28. This repo is **public**: no keys, personal data or open weaknesses in any file.

## Data held

Account (email, user id), profile (name, age, gender, height, weight, goal, injuries), workout, meal, water, sleep and weight logs, food requests and reports, meal photos and progress photos, push token and time zone, and opt-in scanner corrections (`database/schema.sql`, `legal/privacy-policy.md`, `legal/data-safety.md`). This is health data: treat it as sensitive.

- Health Connect is read-only and stays on the phone (`legal/privacy-policy.md`).
- Outside services named in the code and policy: Supabase; Groq (text and photo reading); a backup image service (`scan-plate`); Expo push; Sentry and PostHog when configured (guess: confirm the policy lists every one).

## Sign-in

Supabase Auth: email and password, or Google (`app/lib/auth.ts`). The session is kept in Expo SecureStore on the phone (`app/lib/supabase.ts`).

## Row-level security

- Every table has RLS. User rows are limited to `auth.uid() = user_id` (or `id` for `profiles`). Catalogue tables are read-only to signed-in users. Photo buckets are private and limited to the user's own folder. (`database/schema.sql`)
- New table: RLS plus an owner policy in the same change, then add it to export, account deletion and `legal/data-safety.md`.
- A `SECURITY DEFINER` function sets `search_path`, acts only for `auth.uid()`, and has `EXECUTE` revoked from `PUBLIC` and `anon`.
- Check with the `verify` skill (static check, two-account test).

## Edge Functions

- A function that serves a user checks the caller with `requireUser` (`_shared/supabaseClient.ts`). Act only on that id, never an id from the request body.
- Functions without a user (`send-reminders`, `health-check`) require their own secret header.
- Every function that calls a model enforces the daily cap (`_shared/usageCap.ts`) just before the call, and validates and clamps the answer with a fallback.
- The service-role key is used only server-side, only where a user's own rights are not enough.
- Errors reported to Sentry carry no personal data (`_shared/sentry.ts`).

## Secrets, by name only

| Where | Names |
|---|---|
| Supabase function secrets | `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `VISION_BACKUP_KEY`, `VISION_BACKUP_URL`, `CRON_SECRET`, `HEALTH_CHECK_SECRET`, `EXPO_ACCESS_TOKEN`, `SENTRY_DSN` |
| App `.env` (never committed; template `app/.env.example`) | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_POSTHOG_KEY`, `EXPO_PUBLIC_POSTHOG_HOST`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` |

Anything starting `EXPO_PUBLIC_` ships inside the app and is readable by anyone. The anon key is meant to be public; RLS is what protects data.

## Needs the owner's yes, every time

Live SQL; deploying functions; merging; EAS builds; deleting data; changing Supabase, Google or store settings; using the owner's phone; downloads. Never force-push or rewrite history.

## Dependencies

Add Expo packages with `npx expo install`. Do not run `npm audit fix --force`: it can break the Expo SDK version pin (project log). Ask for no permission the app does not use.

## If a key leaks

1. Tell the owner: which service and which file. Do not repeat the key.
2. The owner creates a new key at that service and revokes the old one. Removing it from git is not enough: assume it was copied.
3. Put the new value in the secret store, redeploy what uses it (with the owner's yes), check it works.
4. Check the service's usage and logs for unknown use.

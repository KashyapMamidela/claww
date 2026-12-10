-- ============================================================
-- Claww Database Schema
-- Supabase (PostgreSQL) compatible
--
-- Safe to re-run: paste the whole file into the Supabase SQL
-- editor and run it, on a fresh project or an existing one.
-- ============================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- TABLE: profiles
-- Stores user profile and fitness information
-- ============================================================
CREATE TABLE IF NOT EXISTS profiles (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name             TEXT,
  email            TEXT UNIQUE NOT NULL,
  age              INT,
  height           FLOAT,       -- in cm
  weight           FLOAT,       -- in kg
  goal             TEXT CHECK (goal IN ('muscle_gain', 'fat_loss', 'endurance', 'maintenance', 'flexibility')),
  experience_level TEXT CHECK (experience_level IN ('beginner', 'intermediate', 'advanced')),
  equipment        TEXT,        -- e.g. 'gym', 'home', 'none'
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Onboarding additions: gender + a JSON personalization profile that will
-- later inform workout/nutrition defaults (see generate-plan Edge Function).
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS gender TEXT CHECK (gender IN ('male', 'female', 'other'));
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS personalization_profile JSONB;

-- SHIP PHASE 7.4 — records when the user explicitly acknowledged the medical
-- disclaimer at the end of onboarding (screens/onboarding/reveal.tsx). A real
-- timestamp, not a boolean, so "when" is auditable and re-prompting after a
-- wording change is possible later without a schema change.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS medical_disclaimer_acknowledged_at TIMESTAMPTZ;
-- v2 plan 1: when the user gave the separate health-data consent at the end of onboarding.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS health_data_consent_at TIMESTAMPTZ;

-- v2 plan 1: body-stat limits (R53, C7), mirroring app/lib/bodyStats.ts BODY_LIMITS.
-- NOT VALID: checks new writes only, so old test rows (e.g. 720 kg) don't block this.
-- v2 plan 1 review: clear stored values outside the limits first. NOT VALID constraints are still checked on every
-- UPDATE of a row, so a row holding 720 kg (audit test data) or an impossible age could never be saved
-- again. Setting them to NULL makes setup ask again. Re-running this changes nothing.
UPDATE profiles SET height = NULL WHERE height IS NOT NULL AND height NOT BETWEEN 120 AND 230;
UPDATE profiles SET weight = NULL WHERE weight IS NOT NULL AND weight NOT BETWEEN 30 AND 250;
UPDATE profiles SET age = NULL WHERE age IS NOT NULL AND age NOT BETWEEN 13 AND 80;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_height_range') THEN
    ALTER TABLE profiles ADD CONSTRAINT profiles_height_range CHECK (height IS NULL OR height BETWEEN 120 AND 230) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_weight_range') THEN
    ALTER TABLE profiles ADD CONSTRAINT profiles_weight_range CHECK (weight IS NULL OR weight BETWEEN 30 AND 250) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_age_range') THEN
    ALTER TABLE profiles ADD CONSTRAINT profiles_age_range CHECK (age IS NULL OR age BETWEEN 13 AND 80) NOT VALID;
  END IF;
END $$;

-- SHIP PHASE 8.3 — local notification reminders. notification_prompt_shown_at
-- gates the one-time soft-ask card on workout-complete.tsx (contextual, per
-- the roadmap — never requested on cold start) so it's shown once, ever, not
-- once per session. notifications_enabled reflects whether the user actually
-- granted OS permission and turned reminders on, editable later from
-- Settings — independent of the prompt having been shown.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS notifications_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS notification_prompt_shown_at TIMESTAMPTZ;

-- Item #31 — app-rating reminders. Same one-time-ever gate pattern as
-- notification_prompt_shown_at above: set the instant the native review
-- sheet is triggered (workout-complete.tsx, after a real milestone), never
-- re-shown regardless of whether the OS actually displayed a dialog (Apple/
-- Google throttle that on their end independently of this app).
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS rating_prompt_shown_at TIMESTAMPTZ;

-- profiles.id should always match a real auth.users.id (1:1 with Supabase
-- Auth), so tie it down with a proper FK instead of a bare UUID PK.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'profiles_id_fkey' AND table_name = 'profiles'
  ) THEN
    ALTER TABLE profiles
      ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END $$;

-- ============================================================
-- Auto-create a profiles row whenever a new auth.users row appears, so
-- the app always has somewhere to write onboarding answers to. The app
-- also does a defensive upsert on sign-up/sign-in (lib/auth.ts
-- ensureProfileRow) in case this trigger isn't installed yet — either
-- path is safe to run since profiles.id is the primary key.
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, NEW.email)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- NG PHASE 0: only the trigger runs this. Supabase grants new functions to anon and
-- authenticated by default, which exposed it at /rest/v1/rpc/handle_new_user.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- ============================================================
-- TABLE: user_stats
-- Tracks streaks, levels, and workout counts.
-- XP is intentionally NOT stored here — see the `user_xp` view
-- below, which sums xp_events so XP stays auditable from the
-- event log instead of living in a single mutable integer.
-- ============================================================
CREATE TABLE IF NOT EXISTS user_stats (
  user_id         UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  current_streak  INT NOT NULL DEFAULT 0,
  level           INT NOT NULL DEFAULT 1,
  total_workouts  INT NOT NULL DEFAULT 0
);

-- Drop the old mutable XP column if this is running against an existing DB.
ALTER TABLE user_stats DROP COLUMN IF EXISTS xp;

-- ============================================================
-- TABLE: workouts
-- AI-generated workout plans stored as JSONB
-- ============================================================
CREATE TABLE IF NOT EXISTS workouts (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  plan       JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: nutrition_logs
-- Daily nutrition tracking per user
-- ============================================================
CREATE TABLE IF NOT EXISTS nutrition_logs (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  total_calories  FLOAT,
  protein         FLOAT,   -- in grams
  carbs           FLOAT,   -- in grams
  fats            FLOAT,   -- in grams
  date            DATE NOT NULL DEFAULT CURRENT_DATE
);

-- ============================================================
-- Community feed removed — replaced by the fitness-tracking
-- tables below.
-- ============================================================
DROP TABLE IF EXISTS community_posts CASCADE;

-- ============================================================
-- TABLE: exercises
-- Shared exercise catalog (not user-owned) queried by the
-- generate-plan Edge Function, filtered by modality.
-- ============================================================
CREATE TABLE IF NOT EXISTS exercises (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name         TEXT NOT NULL,
  modality     TEXT NOT NULL CHECK (modality IN ('strength', 'cardio', 'mobility', 'yoga')),
  muscle_group TEXT,
  equipment    TEXT,
  met_value    FLOAT
);

-- Lets seed_exercises.sql use real per-row `ON CONFLICT (name) DO NOTHING`
-- instead of only guarding against a fully-empty table, so re-running it
-- after adding new rows to the seed file actually inserts the new ones.
CREATE UNIQUE INDEX IF NOT EXISTS exercises_name_unique_idx ON exercises (name);

-- ============================================================
-- TABLE: sleep_logs
-- ============================================================
CREATE TABLE IF NOT EXISTS sleep_logs (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  hours      FLOAT,
  bedtime    TIMESTAMPTZ,
  wake_time  TIMESTAMPTZ,
  logged_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: workout_logs
-- Completed sets against the exercises catalog
-- ============================================================
-- One row per completed SET (not per exercise) — `sets` holds the set
-- number within that exercise (1, 2, 3...). exercise_id is nullable because
-- AI-generated/fallback plans aren't always grounded to a real catalog row;
-- exercise_name is always populated so a log never depends on the catalog.
-- reps/weight are split prescribed vs achieved: the plan says what to do,
-- *_achieved is what the user actually confirmed in the live player —
-- without this split there's no real signal to adapt the next plan from.
CREATE TABLE IF NOT EXISTS workout_logs (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id            UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  exercise_id        UUID REFERENCES exercises(id) ON DELETE SET NULL,
  exercise_name      TEXT NOT NULL DEFAULT '',
  sets               INT,
  reps_prescribed    INT,
  reps_achieved      INT,
  weight_prescribed  FLOAT,
  weight_achieved    FLOAT,
  completed_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Migration for an already-created table from before this column existed.
ALTER TABLE workout_logs ALTER COLUMN exercise_id DROP NOT NULL;
ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS exercise_name TEXT NOT NULL DEFAULT '';

-- Migration: split prescribed vs achieved performance (was: reps/weight held
-- only the prescribed number, actual performance was never captured).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'workout_logs' AND column_name = 'reps'
  ) THEN
    ALTER TABLE workout_logs RENAME COLUMN reps TO reps_prescribed;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'workout_logs' AND column_name = 'weight'
  ) THEN
    ALTER TABLE workout_logs RENAME COLUMN weight TO weight_prescribed;
  END IF;
END $$;
ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS reps_prescribed INT;
ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS reps_achieved INT;
ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS weight_prescribed FLOAT;
ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS weight_achieved FLOAT;

-- Ad-hoc sessions logged outside the generated plan (e.g. a cardio run) —
-- sets/reps/weight don't naturally fit those, so a nullable duration
-- covers them instead. NULL for ordinary strength sets, exactly as before.
ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS duration_minutes FLOAT;

-- V2 PHASE 2.5 — offline set queue. The app writes every set to an on-device
-- queue and sends it from there, retrying until it lands. Each set carries a
-- client-generated id; the insert is ON CONFLICT (client_id) DO NOTHING, so
-- a retry after a lost response can never log the same set twice. NULL for
-- rows written before this (NULLs don't collide in a unique index).
ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS client_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS workout_logs_client_id_key ON workout_logs (client_id);

-- ============================================================
-- TABLE: workout_day_events
-- One row per plan-day the user completed or explicitly skipped —
-- powers the "what should I do today" recommendation and the
-- completed/skipped calendar. Distinct from workout_logs (which is
-- per-set): this is per-day, and skips never touch workout_logs since
-- nothing was actually performed.
-- ============================================================
CREATE TABLE IF NOT EXISTS workout_day_events (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  workout_id  UUID REFERENCES workouts(id) ON DELETE SET NULL,
  day_label   TEXT NOT NULL,
  day_focus   TEXT,
  status      TEXT NOT NULL CHECK (status IN ('completed', 'skipped')),
  event_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: meal_logs
-- ============================================================
CREATE TABLE IF NOT EXISTS meal_logs (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  description  TEXT NOT NULL,
  calories     FLOAT,
  protein_g    FLOAT,
  carbs_g      FLOAT,
  fats_g       FLOAT,
  estimated    BOOLEAN NOT NULL DEFAULT TRUE,
  logged_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Which meal of the day this was (drives the Nutrition tab's timeline icon
-- and "next meal to log" prompt) — added after the initial table, so it's
-- an ALTER rather than part of the CREATE TABLE above.
ALTER TABLE meal_logs ADD COLUMN IF NOT EXISTS meal_type TEXT CHECK (meal_type IN ('Breakfast', 'Lunch', 'Snack', 'Dinner'));

-- Item #22 — a meal photo was sent to Groq for estimation and then
-- discarded; never stored, so "you ate this before" suggestions had
-- nothing to draw on. Stores a path into the meal-photos Storage bucket
-- below, not the image itself — NULL for text-only logs, unchanged.
ALTER TABLE meal_logs ADD COLUMN IF NOT EXISTS photo_url TEXT;

-- ============================================================
-- STORAGE: meal-photos bucket
-- Private (not public) — meal photos are a Play-sensitive category per
-- docs/legal/data-safety.md, so access goes through RLS + signed URLs
-- (lib/data.ts's getSignedMealPhotoUrl), never a public bucket URL.
-- Objects are stored at "<user_id>/<filename>" so the RLS policy below
-- can scope access to the owning user's own folder via storage.foldername.
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('meal-photos', 'meal-photos', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "meal_photos_own" ON storage.objects;
CREATE POLICY "meal_photos_own" ON storage.objects
  FOR ALL
  USING (bucket_id = 'meal-photos' AND auth.uid()::text = (storage.foldername(name))[1])
  WITH CHECK (bucket_id = 'meal-photos' AND auth.uid()::text = (storage.foldername(name))[1]);

-- ============================================================
-- TABLE: water_logs
-- Each tap of a water glass on the Nutrition tab is one row —
-- replaces what used to be a session-only local counter.
-- ============================================================
CREATE TABLE IF NOT EXISTS water_logs (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  ml         INT NOT NULL,
  logged_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: xp_events
-- Append-only XP ledger. `user_xp` (below) sums this table
-- instead of user_stats storing a raw mutable integer.
-- ============================================================
CREATE TABLE IF NOT EXISTS xp_events (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  amount      INT NOT NULL,
  reason      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- VIEW: user_xp
-- Auditable XP total, derived from xp_events. security_invoker
-- makes the view respect the caller's RLS on xp_events rather
-- than running as the view owner.
-- ============================================================
CREATE OR REPLACE VIEW user_xp WITH (security_invoker = true) AS
  SELECT user_id, COALESCE(SUM(amount), 0) AS xp
  FROM xp_events
  GROUP BY user_id;

-- ============================================================
-- TABLE: generation_usage
-- Per-user, per-day counters for AI-calling Edge Functions
-- (generate-plan, parse-meal, parse-meal-photo). The existing
-- 30s cooldown in generate-plan only catches a double-tap, not
-- a retry loop or a compromised client hammering a paid API —
-- this is the real daily ceiling. `kind` groups generate-plan
-- under 'plan' and both meal-parsing functions under 'meal'
-- since they're the same cost category.
-- ============================================================
CREATE TABLE IF NOT EXISTS generation_usage (
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  usage_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  kind        TEXT NOT NULL CHECK (kind IN ('plan', 'meal')),
  count       INT NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, usage_date, kind)
);

-- Atomically checks today's count against the cap and increments it in the
-- same statement, so concurrent or rapid-fire requests can't race past the
-- limit (a plain select-then-insert from the Edge Function would allow
-- exactly that). Returns the new count on success, or -1 if the cap was
-- already reached. SECURITY DEFINER because RLS alone can't express
-- "insert-or-conditionally-update"; safe because it only ever operates on
-- auth.uid() itself — there's no caller-supplied user id to spoof.
CREATE OR REPLACE FUNCTION public.check_and_increment_generation_usage(p_kind TEXT, p_cap INT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  new_count INT;
  -- v2 plan 1 (C2, advisor): a caller can lower the cap but never raise it past the server's own limit
  -- (mirrors GENERATION_CAPS in supabase/functions/_shared/usageCap.ts).
  cap INT := LEAST(p_cap, CASE p_kind WHEN 'plan' THEN 20 WHEN 'meal' THEN 50 ELSE 0 END);
BEGIN
  INSERT INTO generation_usage (user_id, usage_date, kind, count)
  VALUES (auth.uid(), CURRENT_DATE, p_kind, 1)
  ON CONFLICT (user_id, usage_date, kind)
  DO UPDATE SET count = generation_usage.count + 1
  WHERE generation_usage.count < cap
  RETURNING count INTO new_count;

  RETURN COALESCE(new_count, -1);
END;
$$;

REVOKE ALL ON FUNCTION public.check_and_increment_generation_usage(TEXT, INT) FROM PUBLIC;
-- NG PHASE 0: PUBLIC alone isn't enough on Supabase, which grants anon directly.
REVOKE ALL ON FUNCTION public.check_and_increment_generation_usage(TEXT, INT) FROM anon;
GRANT EXECUTE ON FUNCTION public.check_and_increment_generation_usage(TEXT, INT) TO authenticated;

-- ============================================================
-- TABLE: generation_failures
-- SHIP PHASE 6.3 — operator-facing record of every time an
-- AI-calling Edge Function (generate-plan, parse-meal,
-- parse-meal-photo) degraded to a fallback instead of serving a
-- real Groq response: permission-blocked model, model not found,
-- rate limited, a request error, schema-validation failure, or
-- grounding filtering every exercise out of a plan. Written from
-- the calling user's own JWT-scoped client (RLS covers it like
-- any other own-rows table) but read by operators via the
-- service role to answer "is generation actually working" as a
-- query instead of a guess. Never surfaced in the app UI.
-- ============================================================
CREATE TABLE IF NOT EXISTS generation_failures (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id       UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  function_name TEXT NOT NULL,
  failure_kind  TEXT NOT NULL CHECK (failure_kind IN (
    'permission_blocked', 'model_not_found', 'rate_limited',
    'request_error', 'validation_failed', 'grounding_emptied', 'unknown'
  )),
  detail        TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- ROW LEVEL SECURITY (RLS) — Enable per-user access control
-- ============================================================

ALTER TABLE profiles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_stats    ENABLE ROW LEVEL SECURITY;
ALTER TABLE workouts      ENABLE ROW LEVEL SECURITY;
ALTER TABLE nutrition_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE exercises     ENABLE ROW LEVEL SECURITY;
ALTER TABLE sleep_logs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout_logs  ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout_day_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_logs     ENABLE ROW LEVEL SECURITY;
ALTER TABLE generation_failures ENABLE ROW LEVEL SECURITY;
ALTER TABLE water_logs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE xp_events     ENABLE ROW LEVEL SECURITY;
ALTER TABLE generation_usage ENABLE ROW LEVEL SECURITY;

-- Profiles: users can only read/update their own row
DROP POLICY IF EXISTS "profiles_own" ON profiles;
CREATE POLICY "profiles_own" ON profiles
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- User stats: own row only
DROP POLICY IF EXISTS "user_stats_own" ON user_stats;
CREATE POLICY "user_stats_own" ON user_stats
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Workouts: own rows only
DROP POLICY IF EXISTS "workouts_own" ON workouts;
CREATE POLICY "workouts_own" ON workouts
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Nutrition logs: own rows only
DROP POLICY IF EXISTS "nutrition_logs_own" ON nutrition_logs;
CREATE POLICY "nutrition_logs_own" ON nutrition_logs
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Exercises: shared catalog, readable by any authenticated user.
-- No client write policy — rows are seeded/managed via the
-- service role, which bypasses RLS.
DROP POLICY IF EXISTS "exercises_read_all" ON exercises;
CREATE POLICY "exercises_read_all" ON exercises
  FOR SELECT USING (auth.role() = 'authenticated');

-- Sleep logs: own rows only
DROP POLICY IF EXISTS "sleep_logs_own" ON sleep_logs;
CREATE POLICY "sleep_logs_own" ON sleep_logs
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Workout logs: own rows only
DROP POLICY IF EXISTS "workout_logs_own" ON workout_logs;
CREATE POLICY "workout_logs_own" ON workout_logs
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Workout day events: own rows only
DROP POLICY IF EXISTS "workout_day_events_own" ON workout_day_events;
CREATE POLICY "workout_day_events_own" ON workout_day_events
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Meal logs: own rows only
DROP POLICY IF EXISTS "meal_logs_own" ON meal_logs;
CREATE POLICY "meal_logs_own" ON meal_logs
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Water logs: own rows only
DROP POLICY IF EXISTS "water_logs_own" ON water_logs;
CREATE POLICY "water_logs_own" ON water_logs
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- XP events: own rows only (append-only in practice; service-role
-- writes from Edge Functions bypass RLS entirely)
-- v2 plan 1 (S6, partly): XP can be read and added by its owner, never edited or deleted.
-- Adding XP from the client remains until a later plan moves awards to the server.
DROP POLICY IF EXISTS "xp_events_own" ON xp_events;
DROP POLICY IF EXISTS "xp_events_own_select" ON xp_events;
DROP POLICY IF EXISTS "xp_events_own_insert" ON xp_events;
CREATE POLICY "xp_events_own_select" ON xp_events
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "xp_events_own_insert" ON xp_events
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Generation usage: own rows only. Writes normally go through
-- check_and_increment_generation_usage (SECURITY DEFINER) rather than a
-- direct insert/update, but this policy still gates any direct read.
-- v2 plan 1 (S1, C2): read-only to the owner; writes happen only inside the SECURITY DEFINER function,
-- so a user can no longer delete or lower today's count to reset their limit.
DROP POLICY IF EXISTS "generation_usage_own" ON generation_usage;
CREATE POLICY "generation_usage_own" ON generation_usage
  FOR SELECT USING (auth.uid() = user_id);

-- Generation failures: a user can insert/read their own rows (same shape as
-- every other own-rows table); the service role used for operator monitoring
-- bypasses RLS entirely, same as every other table in this schema.
DROP POLICY IF EXISTS "generation_failures_own" ON generation_failures;
CREATE POLICY "generation_failures_own" ON generation_failures
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- V2 PHASE 3.4 — server push for things the phone can't know (a missed
-- workout, a streak about to break). The app registers its Expo push token
-- after notification permission is granted and deletes it on sign-out;
-- account deletion removes both tables' rows through the profiles cascade.
-- ============================================================

-- TABLE: push_tokens — one row per device the user is signed in on.
CREATE TABLE IF NOT EXISTS push_tokens (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  token       TEXT NOT NULL,
  platform    TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
  -- IANA zone from the device (e.g. 'Asia/Kolkata'), so the scheduled
  -- send-reminders function can pick each user's local morning/evening.
  timezone    TEXT,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS push_tokens_token_key ON push_tokens (token);
CREATE INDEX IF NOT EXISTS push_tokens_user_idx ON push_tokens (user_id);

-- TABLE: push_sends — what send-reminders has already sent, one row per
-- user per kind per local day. The unique key makes a re-run (or two
-- overlapping cron runs) unable to send the same nudge twice, and the
-- function counts these toward the 2-a-day cap together with local
-- reminders. Written only by the service role.
CREATE TABLE IF NOT EXISTS push_sends (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,
  local_date  DATE NOT NULL,
  sent_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, kind, local_date)
);

ALTER TABLE push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_sends  ENABLE ROW LEVEL SECURITY;

-- Push tokens: own rows only (the app inserts/updates/deletes its own).
DROP POLICY IF EXISTS "push_tokens_own" ON push_tokens;
CREATE POLICY "push_tokens_own" ON push_tokens
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Push sends: a user can read their own history; only the service role
-- (send-reminders) writes, and it bypasses RLS.
DROP POLICY IF EXISTS "push_sends_read_own" ON push_sends;
CREATE POLICY "push_sends_read_own" ON push_sends
  FOR SELECT USING (auth.uid() = user_id);

-- ============================================================
-- V2 PHASE 6 — real weekdays and the adaptive engine foundation.
-- Everything below is idempotent. Run after seed_exercises.sql, then run
-- seed_exercise_metadata.sql to fill the new exercises columns.
-- ============================================================

-- 6.2 Catalog enrichment (D12). Filled by database/seed_exercise_metadata.sql.
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS primary_muscle        TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS secondary_muscles     TEXT[];
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS movement_pattern      TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS role                  TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS loadable              BOOLEAN;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS stimulus_type         TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS load_increment_kg     NUMERIC;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS harder_variation_id   UUID REFERENCES exercises(id) ON DELETE SET NULL;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS easier_variation_id   UUID REFERENCES exercises(id) ON DELETE SET NULL;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS form_steps            TEXT[];
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS common_mistake        TEXT;
ALTER TABLE exercises DROP CONSTRAINT IF EXISTS exercises_role_check;
ALTER TABLE exercises ADD CONSTRAINT exercises_role_check CHECK (role IS NULL OR role IN ('main', 'accessory'));

-- 6.3 Per-set logging: which set, how many reps were left in the tank
-- (0-3, where 3 means "3 or more"), and which session the set belongs to.
ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS set_number INT;
ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS rir SMALLINT;
ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS session_id UUID;
ALTER TABLE workout_logs DROP CONSTRAINT IF EXISTS workout_logs_rir_check;
ALTER TABLE workout_logs ADD CONSTRAINT workout_logs_rir_check CHECK (rir IS NULL OR (rir >= 0 AND rir <= 3));
CREATE INDEX IF NOT EXISTS workout_logs_session_idx ON workout_logs (session_id);

-- 6.1 Training weekdays live in profiles.personalization_profile
-- (workoutDefaults.trainingDays, usualTrainingTime) — JSON, no column needed.

-- TABLE: exercise_progress — one row per user per exercise: the engine's
-- current state (rep target inside the range, working weight, sets and the
-- success / failure counters it needs for "two in a row" rules).
CREATE TABLE IF NOT EXISTS exercise_progress (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id             UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  exercise_name       TEXT NOT NULL,
  exercise_id         UUID REFERENCES exercises(id) ON DELETE SET NULL,
  rep_min             INT NOT NULL,
  rep_max             INT NOT NULL,
  rep_target          INT NOT NULL,
  working_weight_kg   NUMERIC,
  sets                INT NOT NULL DEFAULT 3,
  top_streak          INT NOT NULL DEFAULT 0,
  failure_streak      INT NOT NULL DEFAULT 0,
  success_cycles      INT NOT NULL DEFAULT 0,
  decline_cycles      INT NOT NULL DEFAULT 0,
  stagnant_sessions   INT NOT NULL DEFAULT 0,
  -- What the user actually did last session, and what the engine decided
  -- for next time (prescribe() falls back to the "last" numbers when
  -- recovery blocks progression for the day).
  last_weight_kg      NUMERIC,
  last_rep_target     INT,
  last_sets           INT,
  pending_commands    TEXT[] NOT NULL DEFAULT '{}',
  pending_reason      TEXT NOT NULL DEFAULT '',
  last_session_date   DATE,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, exercise_name)
);
-- Columns added after the first draft of the table (safe on a fresh or an existing project).
ALTER TABLE exercise_progress ADD COLUMN IF NOT EXISTS stagnant_sessions INT NOT NULL DEFAULT 0;
ALTER TABLE exercise_progress ADD COLUMN IF NOT EXISTS last_weight_kg NUMERIC;
ALTER TABLE exercise_progress ADD COLUMN IF NOT EXISTS last_rep_target INT;
ALTER TABLE exercise_progress ADD COLUMN IF NOT EXISTS last_sets INT;
ALTER TABLE exercise_progress ADD COLUMN IF NOT EXISTS pending_commands TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE exercise_progress ADD COLUMN IF NOT EXISTS pending_reason TEXT NOT NULL DEFAULT '';

-- TABLE: muscle_checkins — the optional pre-session soreness / readiness
-- answers, one row per muscle per session.
CREATE TABLE IF NOT EXISTS muscle_checkins (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  session_id  UUID NOT NULL,
  muscle      TEXT NOT NULL,
  soreness    SMALLINT CHECK (soreness IS NULL OR (soreness >= 0 AND soreness <= 5)),
  readiness   TEXT CHECK (readiness IS NULL OR readiness IN ('strong', 'normal', 'slightly_weak', 'weak', 'very_weak')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS muscle_checkins_user_idx ON muscle_checkins (user_id, created_at DESC);

-- TABLE: prescription_decisions — every prescription the engine made, with
-- its commands and the one-line reason shown in the app.
CREATE TABLE IF NOT EXISTS prescription_decisions (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id             UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  session_id          UUID NOT NULL,
  exercise_name       TEXT NOT NULL,
  prescribed_weight   NUMERIC,
  prescribed_reps     INT,
  prescribed_sets     INT,
  commands            TEXT[] NOT NULL DEFAULT '{}',
  reason              TEXT NOT NULL DEFAULT '',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS prescription_decisions_user_idx ON prescription_decisions (user_id, created_at DESC);
-- 'prescribed' = what the engine set for the session; 'result' = what it decided for next time once the session ended.
ALTER TABLE prescription_decisions ADD COLUMN IF NOT EXISTS phase TEXT NOT NULL DEFAULT 'prescribed';
ALTER TABLE prescription_decisions DROP CONSTRAINT IF EXISTS prescription_decisions_phase_check;
ALTER TABLE prescription_decisions ADD CONSTRAINT prescription_decisions_phase_check CHECK (phase IN ('prescribed', 'result'));
-- NG PHASE 3.4: 'swapped' = the player's Swap replaced an exercise mid-session. Re-run to widen the constraint.
ALTER TABLE prescription_decisions DROP CONSTRAINT IF EXISTS prescription_decisions_phase_check;
ALTER TABLE prescription_decisions ADD CONSTRAINT prescription_decisions_phase_check CHECK (phase IN ('prescribed', 'result', 'swapped'));

ALTER TABLE exercise_progress       ENABLE ROW LEVEL SECURITY;
ALTER TABLE muscle_checkins         ENABLE ROW LEVEL SECURITY;
ALTER TABLE prescription_decisions  ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "exercise_progress_own" ON exercise_progress;
CREATE POLICY "exercise_progress_own" ON exercise_progress
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "muscle_checkins_own" ON muscle_checkins;
CREATE POLICY "muscle_checkins_own" ON muscle_checkins
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "prescription_decisions_own" ON prescription_decisions;
CREATE POLICY "prescription_decisions_own" ON prescription_decisions
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- NG PHASE 2: one profile. `profiles` is the only source of age, height,
-- weight and gender; these hold what NG PHASE 5 (workout setup and the plan
-- tree) asks. All optional; nothing reads them yet, so applying this changes
-- no behaviour. `injuries` is structured ([{part, severity}]); the free-text
-- injuries in personalization_profile.workoutDefaults stay until NG PHASE 5.2
-- replaces the regex filter (build plan 12.1 conflict 5). Covered by the
-- existing owner-only profiles policy.
-- ============================================================
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS training_months INT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS session_minutes INT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS injuries JSONB DEFAULT '[]'::jsonb;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS activities JSONB DEFAULT '[]'::jsonb;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS bar_weight_kg NUMERIC DEFAULT 20;

-- ============================================================
-- NG PHASE 3.6: distance for timed blocks (a run, a ride, a walk). Optional;
-- the app only sends it when the user entered one, so nothing depends on it
-- until a distance is logged. Covered by the existing owner-only workout_logs policy.
-- ============================================================
ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS distance_km FLOAT;

-- ============================================================
-- NG PHASE 4: food database (reference data, read-only for signed-in users)
-- Rows come from database/seed_foods.sql, built from database/foods/*.csv by
-- database/foods/build_foods.mjs. reviewed_by stays NULL until the nutritionist signs off.
-- ============================================================
CREATE TABLE IF NOT EXISTS foods (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  aliases TEXT[] DEFAULT '{}',
  kind TEXT NOT NULL CHECK (kind IN ('ingredient','dish')),
  cuisine TEXT,
  diet TEXT CHECK (diet IN ('veg','egg','nonveg','vegan')),
  jain_ok BOOLEAN DEFAULT false,
  kcal_100g NUMERIC NOT NULL CHECK (kcal_100g >= 0),
  protein_100g NUMERIC NOT NULL CHECK (protein_100g >= 0),
  carbs_100g NUMERIC NOT NULL CHECK (carbs_100g >= 0),
  fat_100g NUMERIC NOT NULL CHECK (fat_100g >= 0),
  fibre_100g NUMERIC, iron_mg_100g NUMERIC, calcium_mg_100g NUMERIC, vitc_mg_100g NUMERIC,
  b12_ug_100g NUMERIC, sodium_mg_100g NUMERIC, sugar_100g NUMERIC,
  cost_inr_100g NUMERIC,
  source TEXT NOT NULL,
  source_ref TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS food_units (
  food_id BIGINT NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
  unit TEXT NOT NULL,
  grams NUMERIC NOT NULL CHECK (grams > 0),
  is_default BOOLEAN DEFAULT false,
  PRIMARY KEY (food_id, unit)
);
CREATE TABLE IF NOT EXISTS dish_items (
  dish_id BIGINT NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
  item_id BIGINT NOT NULL REFERENCES foods(id),
  grams NUMERIC NOT NULL CHECK (grams > 0),
  PRIMARY KEY (dish_id, item_id)
);
CREATE INDEX IF NOT EXISTS foods_kind_idx ON foods (kind);

ALTER TABLE foods ENABLE ROW LEVEL SECURITY;
ALTER TABLE food_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE dish_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "foods readable by signed-in users" ON foods;
CREATE POLICY "foods readable by signed-in users" ON foods FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "food_units readable by signed-in users" ON food_units;
CREATE POLICY "food_units readable by signed-in users" ON food_units FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "dish_items readable by signed-in users" ON dish_items;
CREATE POLICY "dish_items readable by signed-in users" ON dish_items FOR SELECT TO authenticated USING (true);

-- ============================================================
-- NG PHASE 5: which reviewed blueprint a plan came from, and where the user is in the 6-week block.
-- generate-plan works without these columns (it retries the insert without them), so they can be applied any time.
-- ============================================================
ALTER TABLE workouts ADD COLUMN IF NOT EXISTS blueprint_id TEXT;
ALTER TABLE workouts ADD COLUMN IF NOT EXISTS block_number INT DEFAULT 1;
ALTER TABLE workouts ADD COLUMN IF NOT EXISTS block_week INT DEFAULT 1;

-- ============================================================
-- NG PHASE 6: what the user can get (food sources, what they cook with, diet, budget, which foods they can
-- buy). One row per user; owner-only, and part of the data export. Cascades with the account.
-- ============================================================
CREATE TABLE IF NOT EXISTS user_resources (
  user_id       UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  sources       TEXT[] NOT NULL DEFAULT '{}',
  cook_with     TEXT[] NOT NULL DEFAULT '{}',
  diet          TEXT NOT NULL CHECK (diet IN ('veg','egg','nonveg','vegan','jain')),
  budget_inr_day INT,
  plan_style    TEXT NOT NULL DEFAULT 'same' CHECK (plan_style IN ('same','varied')),
  availability  JSONB NOT NULL DEFAULT '{}'::jsonb,
  avoid         TEXT[] NOT NULL DEFAULT '{}',
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE user_resources ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_resources_own" ON user_resources;
CREATE POLICY "user_resources_own" ON user_resources
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- NG PHASE 8: how a meal was logged, what it was made of, and its micronutrients (for the food diary).
-- ============================================================
ALTER TABLE meal_logs ADD COLUMN IF NOT EXISTS plan_status TEXT;
ALTER TABLE meal_logs DROP CONSTRAINT IF EXISTS meal_logs_plan_status_check;
ALTER TABLE meal_logs ADD CONSTRAINT meal_logs_plan_status_check CHECK (plan_status IS NULL OR plan_status IN ('as_planned','swapped','extra','skipped'));
ALTER TABLE meal_logs ADD COLUMN IF NOT EXISTS items JSONB;       -- [{food, unit, qty, grams}] when it came from the food database
ALTER TABLE meal_logs ADD COLUMN IF NOT EXISTS nutrients JSONB;   -- {fibreG, ironMg, calciumMg, vitcMg, b12Ug, sodiumMg}

-- ============================================================
-- NG PHASE 13: body weight over time (the Tracker's weight card and its 4-week trend). Owner-only.
-- ============================================================
CREATE TABLE IF NOT EXISTS weight_logs (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  weight_kg   NUMERIC NOT NULL CHECK (weight_kg > 20 AND weight_kg < 400),
  logged_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS weight_logs_user_idx ON weight_logs (user_id, logged_at DESC);
ALTER TABLE weight_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "weight_logs_own" ON weight_logs;
CREATE POLICY "weight_logs_own" ON weight_logs
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- NG PHASE 7: meal templates (reference data, read-only for signed-in users) and each user's daily plan (owner-only).
-- Templates are seeded from database/seed_meal_templates.sql (generated by database/meal_templates/build_meal_templates.mjs).
-- The app plans from the same data bundled in the code, so it works before these tables exist.
-- ============================================================
CREATE TABLE IF NOT EXISTS meal_templates (
  id            TEXT PRIMARY KEY,
  meal          TEXT NOT NULL CHECK (meal IN ('breakfast','lunch','dinner')),
  name          TEXT NOT NULL,
  needs_sources TEXT[] NOT NULL DEFAULT '{}',
  needs_cook    TEXT[] NOT NULL DEFAULT '{}',
  diet          TEXT NOT NULL CHECK (diet IN ('vegan','veg','egg','nonveg')),
  cuisine       TEXT,
  items         JSONB NOT NULL,
  kcal          NUMERIC,
  protein       NUMERIC,
  cost_inr      NUMERIC,
  reviewed_by   TEXT,
  reviewed_at   TIMESTAMPTZ
);
ALTER TABLE meal_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "meal_templates readable by signed-in users" ON meal_templates;
CREATE POLICY "meal_templates readable by signed-in users" ON meal_templates FOR SELECT TO authenticated USING (true);

CREATE TABLE IF NOT EXISTS meal_plan_days (
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  plan_date  DATE NOT NULL,
  plan       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, plan_date)
);
ALTER TABLE meal_plan_days ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "meal_plan_days_own" ON meal_plan_days;
CREATE POLICY "meal_plan_days_own" ON meal_plan_days
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- NG PHASE 9: the scanner. meal_logs.context remembers where, how oily and how big, so the next scan can start from
-- habit. scan_corrections is the opt-in training data (Settings, default off): the photo, what the model guessed, the
-- context and the final items the user confirmed. Owner-only, in the data export, deleted with the account.
-- ============================================================
ALTER TABLE meal_logs ADD COLUMN IF NOT EXISTS context JSONB;     -- {place, oil, portion}

CREATE TABLE IF NOT EXISTS scan_corrections (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  photo_path  TEXT,
  model       TEXT,
  model_guess JSONB,
  context     JSONB,
  final_items JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS scan_corrections_user_idx ON scan_corrections (user_id, created_at DESC);
ALTER TABLE scan_corrections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "scan_corrections_own" ON scan_corrections;
CREATE POLICY "scan_corrections_own" ON scan_corrections
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- NG PHASE 11: the Coach's Pen. One row per mark: a small, reasoned change drawn on the plan. Owner-only, in the data
-- export, deleted with the account. Limits (3 new a day, 1 active per item) are enforced by the app and its tests.
-- ============================================================
CREATE TABLE IF NOT EXISTS pen_marks (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  area        TEXT NOT NULL CHECK (area IN ('workout','nutrition')),
  kind        TEXT NOT NULL CHECK (kind IN ('change_number','swap_item','add_item','move_day','hold')),
  target      JSONB NOT NULL,                 -- {key, field, planDate, meal, exercise, restore}
  old_value   TEXT,
  new_value   TEXT NOT NULL,
  note        TEXT NOT NULL CHECK (char_length(note) <= 40),
  reason      TEXT NOT NULL,
  evidence    JSONB,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','kept','undone','expired')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS pen_marks_user_created ON pen_marks (user_id, created_at DESC);
ALTER TABLE pen_marks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pen_marks_own" ON pen_marks;
CREATE POLICY "pen_marks_own" ON pen_marks
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- Premium F7: progress photos. Private bucket, one folder per user; the table holds the path and the date.
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('progress-photos', 'progress-photos', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "progress_photos_own" ON storage.objects;
CREATE POLICY "progress_photos_own" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'progress-photos' AND auth.uid()::text = (storage.foldername(name))[1])
  WITH CHECK (bucket_id = 'progress-photos' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE TABLE IF NOT EXISTS progress_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  taken_on DATE NOT NULL DEFAULT CURRENT_DATE,
  weight_kg REAL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS progress_photos_user_idx ON progress_photos(user_id, taken_on DESC);
ALTER TABLE progress_photos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "progress_photos_owner" ON progress_photos;
CREATE POLICY "progress_photos_owner" ON progress_photos
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- Premium: food requests. When search finds nothing or the scanner meets a food the database does not hold, the
-- name is kept here (one row per user per name) so it can be verified and added. Users see only their own rows; the
-- review (status, resolved_food_id) is done by the team with the service role. No photo or other detail is stored.
-- ============================================================
CREATE TABLE IF NOT EXISTS food_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  source TEXT NOT NULL DEFAULT 'search' CHECK (source IN ('search', 'scan', 'describe')),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'checking', 'added', 'declined')),
  resolved_food_id BIGINT REFERENCES foods(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS food_requests_user_name_idx ON food_requests (user_id, lower(name));
CREATE INDEX IF NOT EXISTS food_requests_status_idx ON food_requests (status, created_at);
ALTER TABLE food_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "food_requests_insert_own" ON food_requests;
CREATE POLICY "food_requests_insert_own" ON food_requests FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND status = 'new' AND resolved_food_id IS NULL);
DROP POLICY IF EXISTS "food_requests_select_own" ON food_requests;
CREATE POLICY "food_requests_select_own" ON food_requests FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- ============================================================
-- PLAN 5: exercise library v2, food database v2, breakdowns (recipes), live-breakdown foods, food reports.
-- Idempotent. Apply this block, then database/seed_exercises_v2.sql and database/seed_foods.sql.
-- ============================================================
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS slug             TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS aliases          TEXT[] DEFAULT '{}';
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS level            TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS modes            TEXT[] DEFAULT '{}';
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS equipment_list   TEXT[] DEFAULT '{}';
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS dose_type        TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS default_dose     JSONB;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS joint_load       JSONB;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS inversion        BOOLEAN DEFAULT false;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS min_age_ok       INT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS alternatives     TEXT[] DEFAULT '{}';
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS contraindications TEXT[] DEFAULT '{}';
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS media_url        TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS source           TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS source_ref       TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS reviewed_by      TEXT;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS impact           BOOLEAN DEFAULT false;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS retired          BOOLEAN DEFAULT false;
ALTER TABLE foods     ADD COLUMN IF NOT EXISTS retired          BOOLEAN DEFAULT false;
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS reviewed_at      TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS exercises_slug_unique_idx ON exercises (slug);
ALTER TABLE exercises DROP CONSTRAINT IF EXISTS exercises_level_check;
ALTER TABLE exercises ADD CONSTRAINT exercises_level_check CHECK (level IS NULL OR level IN ('beginner','intermediate','advanced'));
ALTER TABLE exercises DROP CONSTRAINT IF EXISTS exercises_dose_type_check;
ALTER TABLE exercises ADD CONSTRAINT exercises_dose_type_check CHECK (dose_type IS NULL OR dose_type IN ('reps','seconds','distance'));

-- exercises.id is a UUID in this schema, so the join table uses UUID too.
CREATE TABLE IF NOT EXISTS exercise_muscles (
  exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  muscle      TEXT NOT NULL,
  role        TEXT NOT NULL CHECK (role IN ('primary','secondary')),
  PRIMARY KEY (exercise_id, muscle)
);
ALTER TABLE exercise_muscles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "exercise_muscles readable by signed-in users" ON exercise_muscles;
CREATE POLICY "exercise_muscles readable by signed-in users" ON exercise_muscles FOR SELECT TO authenticated USING (true);

ALTER TABLE foods ADD COLUMN IF NOT EXISTS state             TEXT;
ALTER TABLE foods ADD COLUMN IF NOT EXISTS confidence        TEXT;
ALTER TABLE foods ADD COLUMN IF NOT EXISTS name_hi           TEXT;
ALTER TABLE foods ADD COLUMN IF NOT EXISTS name_te           TEXT;
ALTER TABLE foods ADD COLUMN IF NOT EXISTS name_review       TEXT DEFAULT 'draft';
ALTER TABLE foods ADD COLUMN IF NOT EXISTS needs_review_note TEXT;
ALTER TABLE foods ADD COLUMN IF NOT EXISTS created_by        UUID REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE foods ADD COLUMN IF NOT EXISTS visibility        TEXT DEFAULT 'public';
ALTER TABLE foods DROP CONSTRAINT IF EXISTS foods_state_check;
ALTER TABLE foods ADD CONSTRAINT foods_state_check CHECK (state IS NULL OR state IN ('raw','cooked','packaged'));
ALTER TABLE foods DROP CONSTRAINT IF EXISTS foods_confidence_check;
ALTER TABLE foods ADD CONSTRAINT foods_confidence_check CHECK (confidence IS NULL OR confidence IN ('high','medium','low','estimated'));
ALTER TABLE foods DROP CONSTRAINT IF EXISTS foods_visibility_check;
ALTER TABLE foods ADD CONSTRAINT foods_visibility_check CHECK (visibility IN ('public','private'));
-- Private foods (a breakdown saved for one user) are readable by that user only.
DROP POLICY IF EXISTS "foods readable by signed-in users" ON foods;
CREATE POLICY "foods readable by signed-in users" ON foods FOR SELECT TO authenticated
  USING (visibility = 'public' OR created_by = auth.uid());

ALTER TABLE dish_items ADD COLUMN IF NOT EXISTS state TEXT;
ALTER TABLE dish_items DROP CONSTRAINT IF EXISTS dish_items_state_check;
ALTER TABLE dish_items ADD CONSTRAINT dish_items_state_check CHECK (state IS NULL OR state IN ('raw','cooked'));

-- A dish's breakdown details: servings and cooked weight. Steps and minutes are optional (a dish shows its
-- ingredients, not a method).
CREATE TABLE IF NOT EXISTS recipes (
  dish_id         BIGINT PRIMARY KEY REFERENCES foods(id) ON DELETE CASCADE,
  steps           JSONB,
  minutes         INT,
  servings        INT NOT NULL CHECK (servings > 0),
  cooked_yield_g  NUMERIC NOT NULL CHECK (cooked_yield_g > 0),
  source          TEXT,
  reviewed_by     TEXT,
  reviewed_at     TIMESTAMPTZ
);
ALTER TABLE recipes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "recipes readable by signed-in users" ON recipes;
CREATE POLICY "recipes readable by signed-in users" ON recipes FOR SELECT TO authenticated USING (true);

-- "This looks wrong": a user's note on a food value. Users insert and read their own.
CREATE TABLE IF NOT EXISTS food_reports (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  food_id    BIGINT REFERENCES foods(id) ON DELETE SET NULL,
  note       TEXT CHECK (note IS NULL OR char_length(note) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS food_reports_food_idx ON food_reports (food_id, created_at);
ALTER TABLE food_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "food_reports_insert_own" ON food_reports;
CREATE POLICY "food_reports_insert_own" ON food_reports FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "food_reports_select_own" ON food_reports;
CREATE POLICY "food_reports_select_own" ON food_reports FOR SELECT TO authenticated USING (auth.uid() = user_id);

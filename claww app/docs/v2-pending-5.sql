-- Plan 5 pending SQL. Run in the Supabase SQL editor, in this order:
--   1. this block (schema)
--   2. database/seed_exercises_v2.sql
--   3. database/seed_foods.sql
-- Idempotent: safe to run twice. Nothing here has been run on the live database.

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

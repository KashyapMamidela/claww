-- v2 plan 1 pending SQL. Apply in the Supabase SQL editor; every block is idempotent.
-- v2 plan 1: body-stat limits (R53, C7), mirroring app/lib/bodyStats.ts BODY_LIMITS.
-- NOT VALID: checks new writes only, so old test rows (e.g. 720 kg) don't block this.
-- v2 plan 1 review: clear stored values outside the limits first. NOT VALID constraints are still checked on every
-- UPDATE of a row, so a row holding 720 kg (audit test data) or an age from the old 13+ picker could never be saved
-- again. Setting them to NULL makes setup ask again. Re-running this changes nothing.
UPDATE profiles SET height = NULL WHERE height IS NOT NULL AND height NOT BETWEEN 120 AND 230;
UPDATE profiles SET weight = NULL WHERE weight IS NOT NULL AND weight NOT BETWEEN 30 AND 250;
UPDATE profiles SET age = NULL WHERE age IS NOT NULL AND age NOT BETWEEN 18 AND 80;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_height_range') THEN
    ALTER TABLE profiles ADD CONSTRAINT profiles_height_range CHECK (height IS NULL OR height BETWEEN 120 AND 230) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_weight_range') THEN
    ALTER TABLE profiles ADD CONSTRAINT profiles_weight_range CHECK (weight IS NULL OR weight BETWEEN 30 AND 250) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_age_range') THEN
    ALTER TABLE profiles ADD CONSTRAINT profiles_age_range CHECK (age IS NULL OR age BETWEEN 18 AND 80) NOT VALID;
  END IF;
END $$;

-- v2 plan 1: when the user gave the separate health-data consent at the end of onboarding.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS health_data_consent_at TIMESTAMPTZ;

-- v2 plan 1: usage cap clamped on the server (C2)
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

-- v2 plan 1 (S1, C2): read-only to the owner; writes happen only inside the SECURITY DEFINER function,
-- so a user can no longer delete or lower today's count to reset their limit.
DROP POLICY IF EXISTS "generation_usage_own" ON generation_usage;
CREATE POLICY "generation_usage_own" ON generation_usage
  FOR SELECT USING (auth.uid() = user_id);

-- v2 plan 1 (S6, partly): XP can be read and added by its owner, never edited or deleted.
-- Adding XP from the client remains until a later plan moves awards to the server.
DROP POLICY IF EXISTS "xp_events_own" ON xp_events;
DROP POLICY IF EXISTS "xp_events_own_select" ON xp_events;
DROP POLICY IF EXISTS "xp_events_own_insert" ON xp_events;
CREATE POLICY "xp_events_own_select" ON xp_events
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "xp_events_own_insert" ON xp_events
  FOR INSERT WITH CHECK (auth.uid() = user_id);

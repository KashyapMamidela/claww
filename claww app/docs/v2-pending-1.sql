-- v2 plan 1 pending SQL. Apply in the Supabase SQL editor; every block is idempotent.
-- v2 plan 1: body-stat limits (R53, C7), mirroring app/lib/bodyStats.ts BODY_LIMITS.
-- NOT VALID: checks new writes only, so old test rows (e.g. 720 kg) don't block this.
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

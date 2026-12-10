-- Plan 5b pending SQL. Apply after docs/v2-pending-5.sql, then re-run database/seed_exercises_v2.sql and seed_foods.sql. Idempotent.
-- Task 1: exercises flagged as impact (jumps, running, sprints); the injury rules read it.
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS impact BOOLEAN DEFAULT false;
-- Task 2: retired rows are hidden from search, plans and swaps (never deleted: users may have logged them).
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS retired BOOLEAN DEFAULT false;
ALTER TABLE foods     ADD COLUMN IF NOT EXISTS retired BOOLEAN DEFAULT false;

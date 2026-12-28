---
name: verify
description: How to check CLAWW changes with real commands - types and tests, engine maths, Supabase row-level security (two-account test), screens, and phone flows over adb. Use before saying a change is done, when a check fails, or when asked to test, verify or try something on the phone.
---

# Verify CLAWW

Commands are Bash or PowerShell unless one shell is named. `app/` means `claww app/app/`; other paths are relative to `claww app/`. Report what you did not check.

## 1. Types and tests

From `app/` (tried 2026-12-28, about 15 s together):

- `npx tsc --noEmit` -> no output.
- `npm test -- --run` -> every test file passes. Add a name to run part: `npm test -- --run planTree`.

**Stop hook** (`.claude/hooks/check-app.mjs`): runs both before Claude may finish. It skips when code under `app/`, `supabase/functions/` and `database/` is unchanged since the last pass, warns if `node_modules` is missing (`npm ci`), and blocks once on failure. By hand, from the repo root:

- PowerShell: `'{}' | node .claude/hooks/check-app.mjs; $LASTEXITCODE` -> 0 passed, 2 failed (tried 2026-12-28).
- Force a re-run: delete the file named by `git rev-parse --git-path claww-check-passed`.

CI (`.github/workflows/ci.yml`) runs both on every PR to `main`.

## 2. Engine maths

Rules compute every number, so an engine change needs a test with the expected number worked out. From `app/`, all tried 2026-12-28 and passing:

| Part | Command | Tests |
|---|---|---|
| Plans, injuries, safety, exercise library | `npx vitest run planTree planning stylePlan eligibility injuryRules safety.property build_exercises` | 139 |
| Adaptive progression, pen marks | `npx vitest run adaptive penMarks phase11 sessionPrescription` | 116 |
| Recovery, rest, tracker | `npx vitest run recovery muscleRecovery _shared/rest trackerMath` | 65 |
| Food, meals, scanner | `npx vitest run mealPlanner mealSuggestions recipeMath scanMath breakdownSave nutrition foodLookup foodUnits foodsBuild searchCases searchTypo` | 189 |

- Simulator (personas in `supabase/functions/_shared/sim/`): `npm run sim` -> 6 tests pass (tried 2026-12-28).
- Data report: `npm run data-report -- --no-write` prints exercise and food counts, `top200 200/200` and the number of coverage gaps (tried 2026-12-28: 10 gaps). Without `--no-write` it rewrites 4 files in `docs/data/`; do that only when the owner wants the report updated.
- After changing `_shared/` code used by an Edge Function, say it needs a redeploy (owner's yes).

## 3. Supabase rules

### Static check, no database

From `claww app/`, lists tables in `database/schema.sql` without RLS (tried 2026-12-28: 32 tables, none). Run it in Bash:

```bash
node -e "const s=require('fs').readFileSync('database/schema.sql','utf8');const f=r=>[...s.matchAll(r)].map(m=>m[1]);const on=f(/ALTER TABLE\s+(\w+)\s+ENABLE ROW LEVEL SECURITY/gi);const t=f(/^CREATE TABLE IF NOT EXISTS (\w+)/gim);console.log(t.length+' tables; without RLS: '+(t.filter(x=>!on.includes(x)).join(', ')||'none'))"
```

### Two-account test

Not tried: it is live SQL and needs the owner's yes **every time**. Nothing like it exists as an automated test.

1. Use two throwaway test accounts, A and B, never a real user's. The owner creates them.
2. Use B in the app so tables have B rows (log a set, a meal, water, sleep, a photo).
3. Replace the two ids below and run the whole block in the Supabase SQL editor.
4. The result arrives as an error message starting `RLS REPORT`, on purpose: the error undoes every change. Each table should say `ok`. `NO B DATA` proves nothing; add data and re-run. `CHECK` or `FAIL` needs a look.

Tables covered: `profiles` (by `id`) and every public table with a `user_id` column, read from the database itself. To compare with `schema.sql`, look for `user_id` in each `CREATE TABLE` block. Catalogue tables (exercises, foods, templates) are shared by design; also check A cannot read B's private foods.

```sql
begin;
do $$
declare
  a uuid := '<USER_A_ID>';
  b uuid := '<USER_B_ID>';
  t record; samples jsonb := '{}'; r jsonb; n bigint; line text; report text := '';
begin
  -- As admin first: remember one of B's rows per table.
  for t in
    select table_name as name, 'user_id' as key from information_schema.columns
      where table_schema = 'public' and column_name = 'user_id'
    union all select 'profiles', 'id'
  loop
    execute format('select to_jsonb(x) from public.%I x where %I = $1 limit 1', t.name, t.key) into r using b;
    samples := samples || jsonb_build_object(t.name, jsonb_build_object('key', t.key, 'row', r));
  end loop;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  for t in select key as name, value->>'key' as key, value->'row' as sample from jsonb_each(samples) loop
    line := case when t.sample = 'null'::jsonb then ' NO B DATA' else '' end;
    begin
      execute format('select count(*) from public.%I where %I = $1', t.name, t.key) into n using b;
      if n > 0 then line := line || ' FAIL read'; end if;
    exception when insufficient_privilege then null; end;
    begin
      execute format('update public.%I set %I = %I where %I = $1', t.name, t.key, t.key, t.key) using b;
      get diagnostics n = row_count;
      if n > 0 then line := line || ' FAIL update'; end if;
    exception when insufficient_privilege then null; when others then line := line || ' CHECK update ' || sqlstate; end;
    begin
      execute format('delete from public.%I where %I = $1', t.name, t.key) using b;
      get diagnostics n = row_count;
      if n > 0 then line := line || ' FAIL delete'; end if;
    exception when insufficient_privilege then null; when others then line := line || ' CHECK delete ' || sqlstate; end;
    if t.sample <> 'null'::jsonb then
      begin
        execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1)', t.name, t.name) using t.sample;
        line := line || ' FAIL insert';
      exception when insufficient_privilege then null; when others then line := line || ' CHECK insert ' || sqlstate; end;
    end if;
    report := report || E'\n' || t.name || ':' || case when line = '' then ' ok' else line end;
  end loop;

  select count(*) into n from public.foods where created_by = b and visibility = 'private';
  report := report || E'\nB private foods visible to A: ' || n;
  select count(*) into n from storage.objects
    where bucket_id in ('meal-photos', 'progress-photos') and (storage.foldername(name))[1] = b::text;
  report := report || E'\nB photos visible to A: ' || n;

  raise exception 'RLS REPORT%', report;
end $$;
rollback;
```

## 4. Screens

- Phone (the real check): the dev client with Metro. From `app/`: `npx expo start --dev-client`, then section 5. Not tried: needs the phone.
- After a UI change look at every changed screen in each state: normal, loading, empty, offline, error. Small screen, large text.
- App tour: the same walkthrough of key screens (Home, Workouts, the player, Nutrition, Tracker, More) saved to `shots\<plan>\tour\` in the owner's CLAWW folder, outside the repo, so before and after can be compared. Not tried.
- Expo web (`.claude/launch.json` in `claww app/`, or `npm run web` in `app/`): not tried, treat as untested. `docs/history/project-log.md` records Home crashing on web because of Skia, so it does not replace the phone.

## 5. Phone flows over adb

Safety, every time:
- **Ask the owner before using the phone.**
- Before every tap or swipe check which app is in front. If it is not CLAWW, or a call is on, stop.
- Never type a PIN or password. Never change phone settings, except wifi and data for the offline test.

PowerShell:
```powershell
$adb = "$env:USERPROFILE\android-tools\platform-tools\adb.exe"
& $adb version                          # tried 2026-12-28: 37.0.1
& $adb devices                          # tried 2026-12-28: none connected; the phone must be listed
& $adb reverse tcp:8081 tcp:8081        # not tried: needs the phone. Lets the dev client reach Metro over USB
& $adb shell dumpsys window | Select-String mCurrentFocus   # not tried: must show com.claww.app
```

Offline test (not tried: needs the phone). Log something offline, check it shows, reconnect, check it saved:
```powershell
& $adb shell svc wifi disable; & $adb shell svc data disable
# ... test ...
& $adb shell svc wifi enable;  & $adb shell svc data enable    # always run this, even if the test failed
```

Helpers in `tools/device/` (not tried: need the phone):
- `shot.py NAME [steps]`: taps (`t:x,y`), swipes (`s:x1,y1,x2,y2`), back (`b`), wait (`w:sec`), deep link (`l:URL`), then saves a small screenshot to `tools/device/out/`. Needs Pillow. It aborts a tap, swipe or back if CLAWW is not in front or a call is on; it does **not** check before a deep link.
- `ui.py [filter]`: lists on-screen labels and their bounds (`*` = tappable). Writes a temporary `/sdcard/u.xml` on the phone and has no front-app check, so check first.

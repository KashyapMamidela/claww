import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { syncPenMarks } from './penData';
import { useWriteQueueFlusher } from './writeQueueRuntime';
import { useDataVersion } from './dataVersion';
import { supabase } from './supabase';
import { refreshReminders } from './reminderSync';
import { loadPlanStreak } from './streakData';
import type { PlanStreakStats } from './planStreak';
import {
  estimateMeal,
  deleteMealLog,
  estimateMealFromPhoto,
  loadLatestWorkout,
  getProfile,
  getRecoveryScore,
  getTodaysMealLogs,
  getLastNightSleep,
  getUserXp,
  insertSleepLog,
  saveMeal,
  updateMealLog,
  type EstimatedMeal,
  type EstimateResult,
  type MealLogRow,
  type MealType,
  type PortionSize,
  type RecoveryResult,
  type SleepLogRow,
} from './data';

export type { EstimatedMeal, EstimateResult } from './data';

export type { MealLogRow, MealType, RecoveryResult, SleepLogRow } from './data';
export { MEAL_ORDER } from './data';

// App-wide state backed by real Supabase data, refreshed whenever a session
// appears (sign-in, app resume, token refresh). `hasPlan` is derived from a
// real getLatestWorkout check on every load — it used to be a session-only
// flag that only ever flipped true, so a returning user with an existing
// plan saw the "generate your first plan" empty state again on every app
// reopen until they regenerated. `loading` is true until that initial check
// resolves, so Home can show a skeleton instead of flashing the wrong state.
//
// `xp`/`streak` live here (not fetched separately by each screen) so every
// screen reads the same reactive value: `xp` bumps optimistically by the
// exact amount a call site knows was just awarded server-side (matching
// data.ts's awardXp amounts), and `streak` is genuinely re-fetched — its
// formula (getActivityStreak) is a same-day-logged check on sleep_logs/
// meal_logs, so it's cheap to recompute for real right after logging either
// one instead of leaving the old value stale until the next tab focus.

interface AppState {
  userId: string | null;
  userName: string;
  setUserName: (name: string) => void;
  loading: boolean;
  hasPlan: boolean;
  /** The plan could not be loaded and none is saved on this phone: not the same as having no plan. */
  planUnknown: boolean;
  /** Asks again for the plan (the "Try again" on the no-connection Home). */
  reloadPlan: () => Promise<void>;
  generatePlan: () => void;
  sleepLogged: boolean;
  /** Today's actual sleep_logs row, once logged — the real values a
   * restarted app should show, not a component-local formula that resets
   * to a placeholder on every remount. */
  todaySleep: SleepLogRow | null;
  recovery: RecoveryResult | null;
  logSleep: (hours: number, bedtime: Date, wakeTime: Date) => Promise<void>;
  meals: MealLogRow[];
  /** Dry-run estimate only — does not save. Caller shows this for review/edit, then calls saveMeal. */
  estimateMealText: (type: MealType, text: string, portion?: PortionSize) => Promise<EstimateResult>;
  estimateMealPhoto: (type: MealType, imageDataUri: string, portion?: PortionSize) => Promise<EstimateResult>;
  /** Persists a reviewed (possibly edited) estimate — the only step that actually writes to meal_logs. */
  saveMeal: (type: MealType, meal: EstimatedMeal) => Promise<MealLogRow | null>;
  /** NG PHASE 8: takes a just-logged meal back (the Undo after a one-tap usual). */
  removeMeal: (id: string) => Promise<boolean>;
  /** Changes a logged meal after it was edited on the check screen. False when it could not be saved. */
  editMeal: (id: string, type: MealType, meal: EstimatedMeal) => Promise<boolean>;
  xp: number;
  bumpXp: (amount: number) => void;
  /** Plan days followed (rest days count, an exam week protects it): the one streak every screen shows. */
  streak: number;
  /** The same streak with its best run and the grid of recent days, for the sheet and the Tracker. */
  streakStats: PlanStreakStats | null;
  /** Re-reads it after something that can change it (a finished session, a new plan, the exam-week switch). */
  refreshStreak: () => Promise<void>;
}

const AppStateContext = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  useWriteQueueFlusher(userId); // NG PHASE 14: meals, water, sleep and pen decisions waiting on the phone are sent when a connection returns
  const [userName, setUserName] = useState('');
  const [loading, setLoading] = useState(true);
  const [hasPlan, setHasPlan] = useState(false);
  const [planUnknown, setPlanUnknown] = useState(false);
  const [sleepLogged, setSleepLogged] = useState(false);
  const [todaySleep, setTodaySleep] = useState<SleepLogRow | null>(null);
  const [recovery, setRecovery] = useState<RecoveryResult | null>(null);
  const [meals, setMeals] = useState<MealLogRow[]>([]);
  const [xp, setXp] = useState(0);
  const [streakStats, setStreakStats] = useState<PlanStreakStats | null>(null);
  const streak = streakStats?.current ?? 0;

  // A new day (midnight, or the app reopened on a later date) reloads everything that is "today's":
  // without this an app left open overnight showed yesterday's meals as done on the new day.
  // v2 plan 2 (R31): also when meals, sleep or sessions change, so Home and Progress never disagree about them.
  const dayKey = useDataVersion(['sleep_logs:', 'meal_logs:', 'workout_day_events:']);
  const firstDay = React.useRef(dayKey);
  useEffect(() => {
    if (!userId || dayKey === firstDay.current) return;
    firstDay.current = dayKey;
    let cancelled = false;
    Promise.all([getTodaysMealLogs(userId), getLastNightSleep(userId), getRecoveryScore(userId), loadPlanStreak(userId).catch(() => null)]).then(
      ([todaysMeals, sleep, rec, loadedStreak]) => {
        if (cancelled) return;
        setMeals(todaysMeals);
        setTodaySleep(sleep);
        setSleepLogged(!!sleep);
        setRecovery(rec);
        if (loadedStreak) setStreakStats(loadedStreak.stats);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [dayKey, userId]);

  useEffect(() => {
    let cancelled = false;

    async function loadForUser(uid: string) {
      const [profile, rec, todaySleepLog, todaysMeals, latestWorkout, userXp, loadedStreak] = await Promise.all([
        getProfile(uid),
        getRecoveryScore(uid),
        getLastNightSleep(uid),
        getTodaysMealLogs(uid),
        loadLatestWorkout(uid),
        getUserXp(uid),
        loadPlanStreak(uid).catch(() => null),
      ]);
      if (cancelled) return;
      if (profile?.name) setUserName(profile.name);
      setRecovery(rec);
      setTodaySleep(todaySleepLog);
      setSleepLogged(!!todaySleepLog);
      setMeals(todaysMeals);
      setHasPlan(!!latestWorkout.workout);
      setPlanUnknown(latestWorkout.unknown);
      setXp(userXp);
      setStreakStats(loadedStreak ? loadedStreak.stats : null);
      setLoading(false);
    }

    supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user.id ?? null;
      setUserId(uid);
      if (uid) {
        loadForUser(uid);
      } else {
        setLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user.id ?? null;
      setUserId(uid);
      if (uid) {
        loadForUser(uid);
      } else {
        // Signed out — reset to a clean slate for the next session.
        setUserName('');
        setHasPlan(false);
        setRecovery(null);
        setSleepLogged(false);
        setTodaySleep(null);
        setMeals([]);
        setXp(0);
        setStreakStats(null);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const bumpXp = useCallback((amount: number) => setXp((x) => x + amount), []);

  const logSleep = useCallback(
    async (hours: number, bedtime: Date, wakeTime: Date) => {
      if (!userId) return;
      const firstOfTheDay = !todaySleep;
      const ok = await insertSleepLog(userId, hours, bedtime, wakeTime, firstOfTheDay);
      if (ok) {
        setSleepLogged(true);
        setTodaySleep({ hours, bedtime: bedtime.toISOString(), wake_time: wakeTime.toISOString(), logged_at: new Date().toISOString() });
        setRecovery(await getRecoveryScore(userId));
        if (firstOfTheDay) bumpXp(10); // matches awardXp(userId, 10, 'sleep_logged') in insertSleepLog; a correction earns none
        refreshReminders(userId).catch(() => {}); // drops today's sleep reminder
      }
    },
    [userId, bumpXp, todaySleep]
  );

  const estimateMealText = useCallback(
    async (type: MealType, text: string, portion: PortionSize = 'regular') => estimateMeal(type, text, portion),
    []
  );

  const estimateMealPhoto = useCallback(
    async (type: MealType, imageDataUri: string, portion: PortionSize = 'regular') => estimateMealFromPhoto(type, imageDataUri, portion),
    []
  );

  const saveMealAndUpdateState = useCallback(
    async (type: MealType, meal: EstimatedMeal) => {
      if (!userId) return null;
      const inserted = await saveMeal(userId, type, meal);
      if (inserted) {
        setMeals((m) => [...m, inserted]);
        if (meal.planStatus !== 'skipped') bumpXp(10); // matches awardXp(userId, 10, 'meal_logged') in saveMeal
        refreshReminders(userId).catch(() => {}); // drops today's reminder for this meal
        syncPenMarks(userId).catch(() => {}); // NG PHASE 11: the trend reader runs after each meal log (limits keep it quiet)
      }
      return inserted;
    },
    [userId, bumpXp]
  );

  const removeMeal = useCallback(
    async (id: string) => {
      if (!userId) return false;
      const ok = await deleteMealLog(userId, id);
      if (ok) {
        setMeals((m) => m.filter((x) => x.id !== id));
      }
      return ok;
    },
    [userId]
  );

  const editMeal = useCallback(
    async (id: string, type: MealType, meal: EstimatedMeal) => {
      if (!userId) return false;
      const changed = await updateMealLog(userId, id, type, meal);
      if (!changed) return false;
      setMeals((m) => m.map((x) => (x.id === id ? { ...x, ...changed } : x)));
      refreshReminders(userId).catch(() => {});
      return true;
    },
    [userId]
  );

  const refreshStreak = useCallback(() => {
    if (!userId) return Promise.resolve();
    return loadPlanStreak(userId)
      .then((r) => setStreakStats(r.stats))
      .catch(() => {});
  }, [userId]);

  const value = useMemo<AppState>(
    () => ({
      userId,
      userName,
      setUserName,
      loading,
      hasPlan,
      planUnknown,
      reloadPlan: async () => {
        if (!userId) return;
        const r = await loadLatestWorkout(userId);
        setHasPlan(!!r.workout);
        setPlanUnknown(r.unknown);
      },
      generatePlan: () => {
        setHasPlan(true);
        setPlanUnknown(false);
        refreshStreak();
      },
      sleepLogged,
      todaySleep,
      recovery,
      logSleep,
      meals,
      estimateMealText,
      estimateMealPhoto,
      saveMeal: saveMealAndUpdateState,
      removeMeal,
      editMeal,
      xp,
      bumpXp,
      streak,
      streakStats,
      refreshStreak,
    }),
    [
      userId,
      userName,
      loading,
      hasPlan,
      planUnknown,
      sleepLogged,
      todaySleep,
      recovery,
      meals,
      logSleep,
      estimateMealText,
      estimateMealPhoto,
      saveMealAndUpdateState,
      removeMeal,
      editMeal,
      xp,
      bumpXp,
      streak,
      streakStats,
      refreshStreak,
    ]
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppState {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used within AppStateProvider');
  return ctx;
}

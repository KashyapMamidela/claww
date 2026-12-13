import React, { useCallback, useMemo, useState } from 'react';
import { weekSessionCount } from '../../lib/weekReview';
import { useDataVersion } from '../../lib/dataVersion';
import { Rise } from '../../components/ui/Rise';
import { usePullToRefresh } from '../../lib/usePullToRefresh';
import { useHideBarOnScroll } from '../../lib/tabBarVisibility';
import { useTabBottomPad } from '../../lib/useTabBottomPad';
import { ScrollView, Share, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AREA_COLORS, COLORS, FONT, HEADER_CONTENT_HEIGHT, TAB_BAR_CONTENT_HEIGHT, BG, bg } from '../../lib/theme';
import { useAppState } from '../../lib/appState';
import { getCompletedWorkoutDays, getLatestWorkout, getLevelInfo, getTotalVolume, getWorkoutDayEvents } from '../../lib/data';
import { loadTrackerData, type TrackerData } from '../../lib/trackerData';
import { dailyRanges } from '../../lib/activityMath';
import { getStepsInRanges } from '../../lib/steps';
import { Icon } from '../../components/ui/Icon';
import { Button } from '../../components/ui/Button';
import { ProgressRing } from '../../components/ui/ProgressRing';
import { Display, LargeTitle, Title2 } from '../../components/ui/Typography';
import { Skeleton } from '../../components/ui/Skeleton';
import { TrackerBody, type ChartKind } from '../../components/tracker/TrackerBody';
import { ProgressTop } from '../../components/tracker/ProgressTop';
import { TrackerToday } from '../../components/tracker/TrackerToday';
import { TrackerChartScreen } from '../../components/tracker/TrackerChartScreen';

// V2 PHASE 9: the Tracker is a performance page. Cards stay black; each area's
// color (AREA_COLORS) goes only on its label and data, and the CLAWW Score
// stays white because it isn't one area's data. Charts are Skia.
const W = '#FFFFFF';
// Tracker's dim grey; used for text (titles, notes), so it must be a readable token (NG PHASE 1).
const GD = COLORS.textFaint;
const UNLOCK_AT = 3;

function EmptyData(): TrackerData {
  return { logs: [], catalog: {}, meals: [], sleep: [], proteinTargetG: null, weightKg: null, stepsGoal: 8000, recovery: {} };
}

function TrackerLoadingSkeleton() {
  const insets = useSafeAreaInsets();
  const tabPad32 = useTabBottomPad(32);
  return (
    <View
      style={{
        paddingHorizontal: 16,
        paddingTop: insets.top + HEADER_CONTENT_HEIGHT + 8,
        paddingBottom: tabPad32,
        gap: 12,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ gap: 8 }}>
          <Skeleton width={90} height={10} borderRadius={4} />
          <Skeleton width={170} height={26} borderRadius={6} />
        </View>
        <Skeleton width={68} height={68} borderRadius={34} />
      </View>
      <Skeleton height={190} borderRadius={16} />
      <Skeleton height={150} borderRadius={16} />
      <Skeleton height={130} borderRadius={16} />
    </View>
  );
}

interface HeaderProps {
  title: string;
  line: string;
  /** Premium B5: progress through the current level, 0-100 (same numbers as Profile). */
  score: number;
  levelNum: number;
  locked: boolean;
}

function Header({ title, line, score, levelNum, locked }: HeaderProps) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={{ color: GD, fontSize: 11, fontFamily: BG[700] }}>{title}</Text>
        <Text style={{ color: GD, fontSize: 13, marginTop: 5, fontFamily: BG[400] }}>{line}</Text>
      </View>
      <ProgressRing size={68} rings={[{ r: 31, strokeWidth: 6, color: W, pct: locked ? 0 : score }]} trackColor="rgba(255,255,255,0.07)">
        <Text style={{ color: GD, fontSize: 11, fontFamily: BG[700] }}>Level</Text>
        <Text style={{ color: W, fontSize: 22, fontVariant: ['tabular-nums'], fontFamily: BG[800] }}>{levelNum}</Text>
      </ProgressRing>
    </View>
  );
}

export default function TrackerTab() {
  const { userId, xp, streak } = useAppState();
  const insets = useSafeAreaInsets();
  const tabPad32 = useTabBottomPad(32);
  const hideBar = useHideBarOnScroll('tracker');
  const pull = usePullToRefresh('#2DD4BF');
  const [loaded, setLoaded] = useState(false);
  const [workoutsCompleted, setWorkoutsCompleted] = useState(0);
  const [volume, setVolume] = useState(0);
  const [data, setData] = useState<TrackerData>(EmptyData());
  const [steps, setSteps] = useState<number[] | null>(null);
  const [chart, setChart] = useState<ChartKind | null>(null);
  const [sessionsThisWeek, setSessionsThisWeek] = useState<number | undefined>(undefined);
  const dataVersion = useDataVersion(['plan:', 'profile:', 'meal_logs:', 'water_logs:', 'sleep_logs:', 'workout_day_events:', 'workout_logs:']);

  // xp/streak come from AppState (live); the rest is loaded each time this tab gains focus.
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let cancelled = false;
      Promise.all([
        getCompletedWorkoutDays(userId),
        getTotalVolume(userId),
        loadTrackerData(userId),
        getStepsInRanges(dailyRanges(new Date(), 7)),
        getLatestWorkout(userId).then(async (w) => (w ? weekSessionCount(await getWorkoutDayEvents(userId, w.id), w.plan.days.length) : 0)),
      ]).then(([count, v, tracker, stepsWeek, weekSessions]) => {
        if (cancelled) return;
        setSessionsThisWeek(weekSessions);
        setWorkoutsCompleted(count);
        setVolume(v);
        setData(tracker);
        setSteps(stepsWeek);
        setLoaded(true);
      }).catch(() => {
        if (!cancelled) setLoaded(true);
      });
      return () => {
        cancelled = true;
      };
    }, [userId, dataVersion])
  );

  const locked = workoutsCompleted < UNLOCK_AT;
  const remaining = UNLOCK_AT - workoutsCompleted;
  // CLAWW Score is capped XP (the same number Profile and Home's badge show).
  const score = Math.min(1000, xp);
  const level = getLevelInfo(xp);
  const monthYear = new Date().toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

  const reportText = useMemo(
    () =>
      `CLAWW Tracker Report — ${new Date().toLocaleDateString()}\n\n` +
      `CLAWW Score: ${score} / 1000 (Level ${level.level})\n` +
      `Streak: ${streak} days\n` +
      `Training days (all-time): ${workoutsCompleted}\n` +
      `Total volume: ${Math.round(volume).toLocaleString()} kg`,
    [score, level.level, streak, workoutsCompleted, volume]
  );
  const shareReport = useCallback(() => {
    Share.share({ message: reportText, title: 'CLAWW Tracker Report' });
  }, [reportText]);

  if (!loaded) {
    return (
      <ScrollView {...hideBar} style={{ flex: 1, backgroundColor: '#050505' }} showsVerticalScrollIndicator={false}>
        <TrackerLoadingSkeleton />
      </ScrollView>
    );
  }

  return (
    <>
      <ScrollView {...hideBar} key={pull.key} refreshControl={pull.refreshControl} style={{ flex: 1, backgroundColor: '#050505' }} showsVerticalScrollIndicator={false}>
        <View
          style={{
            paddingHorizontal: 16,
            paddingTop: insets.top + HEADER_CONTENT_HEIGHT + 8,
            paddingBottom: tabPad32,
            gap: 14,
          }}
        >
          <Header
            title={locked ? `${monthYear} · building your baseline` : `${monthYear} · performance`}
            line={locked ? `${workoutsCompleted} of ${UNLOCK_AT} workout days logged` : `Level ${level.level} · ${level.xpForNextLevel - level.xpIntoLevel} XP to Level ${level.level + 1}`}
            score={(level.xpIntoLevel / level.xpForNextLevel) * 100}
            levelNum={level.level}
            locked={locked}
          />

          <ProgressTop data={data} />

          <Title2 style={{ marginTop: 6 }}>This week</Title2>
          <Rise i={0}>
          <TrackerToday
            weekSteps={steps}
            weekLabels={Array.from({ length: 7 }, (_, i) => new Date(Date.now() - (6 - i) * 86_400_000).toLocaleDateString(undefined, { weekday: 'narrow' }))}
            stepsGoal={data.stepsGoal}
            onOpen={setChart}
          />
          </Rise>

          {locked ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                padding: 14,
                borderRadius: 14,
                backgroundColor: '#151517',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.13)',
              }}
            >
              <Icon name="lock" size={16} color={AREA_COLORS.score} />
              <Text style={{ flex: 1, color: '#D4D4D8', fontSize: 13, lineHeight: 18, fontFamily: BG[400] }}>
                {workoutsCompleted === 0 ? 'Log your first workout and your progress starts filling in here.' : `Unlocks after ${UNLOCK_AT} workout days, ${remaining} more to go.`}
              </Text>
            </View>
          ) : null}

          <Title2 style={{ marginTop: 6 }}>Training</Title2>
          <View style={locked ? { opacity: 0.28 } : undefined} pointerEvents={locked ? 'none' : 'auto'} accessibilityElementsHidden={locked} importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}>
            <TrackerBody data={data} steps={steps} stepsGoal={data.stepsGoal} onOpen={setChart} sessionsThisWeek={sessionsThisWeek} />
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {/* Both buttons did the same thing; one quiet button, since sharing isn't this screen's main job. */}
            <Button variant="ghost" disabled={locked} onPress={shareReport} style={{ flex: 1 }} icon={<Icon name="share-2" size={15} color={locked ? GD : '#A1A1AA'} />}>
              Share report
            </Button>
          </View>
        </View>
      </ScrollView>
      {chart ? <TrackerChartScreen kind={chart} data={data} stepsGoal={data.stepsGoal} onClose={() => setChart(null)} /> : null}
    </>
  );
}

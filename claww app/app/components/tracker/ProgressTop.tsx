import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { AREA_COLORS, COLORS, FONT_HAND, BG } from '../../lib/theme';
import { useAppState } from '../../lib/appState';
import { getLatestWorkout, getMealLogsBetween, getProfile, getWorkoutDayEvents, type WorkoutRow } from '../../lib/data';
import { getCatalog } from '../../lib/adaptiveData';
import { reviewCounts } from '../../lib/engine';
import { leftDaysMuscles, musclesThisWeek, setsLabel, weekFactsFrom } from '../../lib/fivePlaces';
import type { Catalog } from '../../lib/muscleRecovery';
import { usePenMarks } from '../../lib/usePenMarks';
import { setsPerMuscle } from '../../lib/trackerMath';
import type { TrackerData } from '../../lib/trackerData';
import { weekStrip } from '../../lib/weekStrip';
import { marksForReview, weekIsOver, weekSessionCount, weekStart, reviewLine, isClimb, type WeekFacts } from '../../lib/weekReview';
import { BodyMap, type Muscle } from '../BodyMap';
import { Icon } from '../ui/Icon';
import { Surface } from '../ui/Surface';
import { Skeleton } from '../ui/Skeleton';
import { useDisplayMode } from '../../lib/useDisplayMode';
import { TrackerCard } from './TrackerCard';

// Task 11: the top of Progress. Your week (the letter, so far), the muscles you worked this week, and the Plan history row.

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const DAY = 86_400_000;

interface Loaded {
  workout: WorkoutRow | null;
  facts: Omit<WeekFacts, 'climbs'>;
  catalog: Catalog;
  left: { label: string; muscles: string[] }[];
}

export function ProgressTop({ data }: { data: TrackerData }) {
  const router = useRouter();
  const { userId } = useAppState();
  const pen = usePenMarks(10);
  const { mode } = useDisplayMode();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const now = useMemo(() => new Date(), []);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let cancelled = false;
      (async () => {
        const start = weekStart(new Date());
        const [workout, meals, profile] = await Promise.all([
          getLatestWorkout(userId),
          getMealLogsBetween(userId, start.toISOString(), new Date(Date.now() + DAY).toISOString()),
          getProfile(userId),
        ]);
        const events = workout ? await getWorkoutDayEvents(userId, workout.id) : [];
        const names = [...new Set((workout?.plan.days ?? []).flatMap((d) => d.exercises.map((e) => e.name)))];
        const catalog = names.length ? await getCatalog(names) : {};
        if (cancelled) return;
        const planned = workout?.plan.days.length ?? 0;
        const done = weekSessionCount(events, planned);
        setLoaded({
          workout,
          facts: weekFactsFrom({
            plannedDays: planned,
            sessionsDone: done,
            meals,
            proteinTargetG: profile?.personalization_profile?.nutritionDefaults?.protein_g ?? 0,
            weekOver: weekIsOver(workout ? weekStrip(workout.plan.days, events, new Date()) : null),
          }),
          catalog,
          left: workout ? leftDaysMuscles(workout.plan.days, events, catalog, done, new Date()) : [],
        });
      })();
      return () => {
        cancelled = true;
      };
    }, [userId])
  );

  const marks = useMemo(() => marksForReview(pen.marks, now), [pen.marks, now]);
  const counts = reviewCounts(marks);
  const week = useMemo(() => {
    if (!loaded) return null;
    const start = weekStart(now);
    const catalog = { ...loaded.catalog, ...data.catalog };
    const sets = setsPerMuscle(data.logs, catalog, start, new Date(start.getTime() + 7 * DAY));
    return musclesThisWeek(sets, loaded.left);
  }, [loaded, data.logs, data.catalog, now]);

  if (!loaded || !week) {
    // Skeleton from the first frame, so the top of Progress is never an empty black gap.
    return (
      <>
        <Skeleton height={120} borderRadius={20} />
        <Skeleton height={170} borderRadius={20} />
        <Skeleton height={56} borderRadius={20} />
      </>
    );
  }
  const line = reviewLine({ ...loaded.facts, climbs: marks.filter((m) => m.status !== 'undone' && isClimb(m)).length });
  const noData = week.top.length === 0;

  return (
    <>
      <TrackerCard label="YOUR WEEK" color={AREA_COLORS.score} onPress={() => router.push('/week-review')}>
        <Text style={{ color: COLORS.pen, fontSize: 22, lineHeight: 26, fontFamily: FONT_HAND, fontWeight: '700' }}>{line}</Text>
        <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>{`Coach marks this week: ${counts.kept} kept · ${counts.undone} undone`}</Text>
        <Text style={{ color: COLORS.blue, fontSize: 15, fontFamily: BG[700] }}>Read the full week</Text>
      </TrackerCard>

      <TrackerCard label="MUSCLES THIS WEEK" color={AREA_COLORS.workouts}>
        {noData ? (
          <Text style={{ color: COLORS.textMuted, fontSize: 15, lineHeight: 21, fontFamily: BG[400] }}>Train once and the muscles you work this week light up here.</Text>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <BodyMap height={130} color={COLORS.blue} muscles={week.intensity.map((m) => ({ muscle: m.muscle as Muscle, intensity: m.intensity }))} />
            <View style={{ flex: 1, gap: 4 }}>
              {week.top.map((t) => (
                <Text key={t.muscle} style={{ color: COLORS.fg, fontSize: 15, fontVariant: ['tabular-nums'], fontFamily: BG[700], textDecorationLine: 'none' }}>{setsLabel(t.muscle, t.sets, mode)}</Text>
              ))}
            </View>
          </View>
        )}
        {week.zeros.map((z) => (
          <Text key={z.muscle} style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>{`${cap(z.muscle)} 0 · ${z.day}`}</Text>
        ))}
      </TrackerCard>

      <Pressable onPress={() => router.push('/plan-history')} accessibilityRole="button" accessibilityLabel="Plan history" style={{ minHeight: 56 }}>
        <Surface padding={16}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View>
              <Text style={{ color: COLORS.fg, fontSize: 17, fontFamily: BG[800] }}>Plan history</Text>
              <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>{loaded.workout?.block_number ? `Block ${loaded.workout.block_number}` : 'Your plans and edits'}</Text>
            </View>
            <Icon name="chevron-right" size={20} color={COLORS.textMuted} />
          </View>
        </Surface>
      </Pressable>
    </>
  );
}

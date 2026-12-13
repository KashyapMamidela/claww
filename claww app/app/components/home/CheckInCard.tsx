import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COLORS, BG } from '../../lib/theme';
import { getCatalog } from '../../lib/adaptiveData';
import type { WorkoutRow } from '../../lib/data';
import { checkinVisible, FEEL_OPTIONS, feelAnswer, joinList } from '../../lib/fivePlaces';
import { musclesForExercises, type Checkin } from '../../lib/muscleRecovery';
import { dateKey } from '../../lib/planStreak';
import { getTodayCheckins, setTodayCheckins } from '../../lib/sessionStart';
import { Surface } from '../ui/Surface';

// Task 11: the Adaptive check-in, moved from Progress to the top of Today. One tap answers it for today's muscles,
// then it folds to one line. Hidden on rest days and once the session has started. Start session never waits for it.
// The answers go through the same day answers (AsyncStorage) the session start already reads.

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const skipKey = () => `claww:checkin-skipped:${dateKey(new Date())}`;

interface Props {
  workout: WorkoutRow | null;
  dayIndex: number;
  /** Today is a rest day in a weekday plan. */
  restDay: boolean;
  sessionStarted: boolean;
}

export function CheckInCard({ workout, dayIndex, restDay, sessionStarted }: Props) {
  const day = workout?.plan.days[dayIndex];
  const names = useMemo(() => day?.exercises.map((e) => e.name) ?? [], [day]);
  const [muscles, setMuscles] = useState<string[]>([]);
  const [checkins, setCheckins] = useState<Record<string, Checkin>>({});
  const [skipped, setSkipped] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [c, s, catalog] = await Promise.all([getTodayCheckins(), AsyncStorage.getItem(skipKey()).catch(() => null), names.length ? getCatalog(names) : Promise.resolve({})]);
      if (cancelled) return;
      setCheckins(c);
      setSkipped(s === '1');
      setMuscles(musclesForExercises(names, catalog));
    })();
    return () => {
      cancelled = true;
    };
  }, [names]);

  if (!checkinVisible({ restDay, sessionStarted, muscleCount: muscles.length })) return null;

  const answer = feelAnswer(checkins, muscles);
  const folded = (answer !== null || skipped) && !open;
  const label = cap(joinList(muscles.map((m) => m.toLowerCase())));

  const choose = (soreness: number) => {
    const next = { ...checkins };
    for (const m of muscles) next[m] = { soreness, readiness: next[m]?.readiness ?? null };
    setCheckins(next);
    setTodayCheckins(next);
    setOpen(false);
  };
  const skip = () => {
    setSkipped(true);
    setOpen(false);
    AsyncStorage.setItem(skipKey(), '1').catch(() => {});
  };

  if (folded) {
    return (
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Check-in: ${answer ?? 'skipped'}. Change`} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ color: COLORS.textMuted, fontSize: 15, fontFamily: BG[400] }}>
          {'Check-in · '}
          <Text style={{ color: COLORS.fg, fontFamily: BG[700] }}>{answer ?? 'Skipped'}</Text>
          {answer ? ' · session adjusts' : ''}
        </Text>
      </Pressable>
    );
  }

  return (
    <Surface padding={16}>
      <Text style={{ color: COLORS.textMuted, fontSize: 11, fontFamily: BG[700] }}>HOW DO YOU FEEL? · OPTIONAL</Text>
      <Text style={{ color: COLORS.fg, fontSize: 17, marginTop: 6, fontFamily: BG[800] }}>{`${label} today`}</Text>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 12 }}>
        {FEEL_OPTIONS.map((o) => (
          <Pressable
            key={o.label}
            onPress={() => choose(o.soreness)}
            accessibilityRole="button"
            accessibilityState={{ selected: answer === o.label }}
            style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: answer === o.label ? COLORS.blue : 'rgba(255,255,255,0.07)' }}
          >
            <Text style={{ color: COLORS.fg, fontSize: 14, fontFamily: BG[700] }}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={skip} accessibilityRole="button" accessibilityLabel="Skip the check-in" style={{ minHeight: 44, justifyContent: 'center', marginTop: 2 }}>
        <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>Skip any time. Starting your session never waits for this.</Text>
      </Pressable>
    </Surface>
  );
}

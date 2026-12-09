import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, BG } from '../lib/theme';
import { useAppState } from '../lib/appState';
import { getProfile, getRecentSleepLogs, getLogTimestamps, getWeightLogs, type Profile } from '../lib/data';
import { getUserResources } from '../lib/userResources';
import { knownFacts, distinctLocalDays, learningMeter, sourceWord, type KnownFact, type KnownLogs } from '../lib/knownFacts';
import { BackTile } from '../components/ui/BackTile';
import { Display } from '../components/ui/Typography';
import { Surface } from '../components/ui/Surface';
import { Skeleton } from '../components/ui/Skeleton';
import { StateView } from '../components/ui/StateView';
import { StatusBarShield } from '../components/ui/StatusBarShield';

const GROUPS: KnownFact['group'][] = ['Body', 'Training', 'Food', 'Sleep'];

export default function PenKnowsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { userId } = useAppState();
  const [state, setState] = useState<{ profile: Profile | null; logs: KnownLogs; days: number } | 'error' | null>(null);

  const load = useCallback(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      try {
        const [profile, resources, weights, sleep, stamps] = await Promise.all([getProfile(userId), getUserResources(userId), getWeightLogs(userId, 90), getRecentSleepLogs(userId, 14), getLogTimestamps(userId, 14)]);
        if (cancelled) return;
        const lw = weights[weights.length - 1];
        const nights = sleep.map((s) => s.logged_at.slice(0, 10));
        setState({
          profile,
          days: distinctLocalDays(stamps, new Date()),
          logs: { weightLog: lw ? { kg: lw.weightKg, at: lw.loggedAt } : null, sleepNights: nights, lastSleep: sleep[0] ? { hours: sleep[0].hours, at: sleep[0].logged_at } : null, resources },
        });
      } catch {
        if (!cancelled) setState('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);
  useFocusEffect(load);

  const ready = state && state !== 'error' ? state : null;
  const meter = learningMeter(ready?.days ?? 0);
  const facts = ready ? knownFacts(ready.profile, ready.logs) : [];

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <StatusBarShield />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <BackTile onPress={() => router.back()} />
          <View style={{ flex: 1 }}>
            <Display>What your coach knows</Display>
          </View>
        </View>

        {state === 'error' ? (
          <StateView variant="error" title="Couldn't load this" body="Check your connection and try again." primary={{ label: "Try again", onPress: () => { setState(null); load(); } }} />
        ) : !ready ? (
          <View style={{ gap: 12 }} accessibilityLabel="Loading what your coach knows">
            <Skeleton height={70} />
            <Skeleton height={160} />
            <Skeleton height={160} />
          </View>
        ) : (
          <>
            <Surface>
              <Text style={{ color: COLORS.fg, fontSize: 20, fontFamily: BG[800] }}>{meter.line}</Text>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: COLORS.border, marginTop: 10, overflow: 'hidden' }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 14, now: meter.days }}>
                <View style={{ width: `${(meter.days / 14) * 100}%`, height: 8, backgroundColor: COLORS.blue }} />
              </View>
              <Text style={{ color: COLORS.textMuted, fontSize: 14, marginTop: 8, fontFamily: BG[400] }}>The more you log, the closer the plan gets to you. Nothing here is guessed without saying so.</Text>
            </Surface>
            {GROUPS.map((g) => (
              <View key={g} style={{ gap: 8 }}>
                <Text style={{ color: COLORS.textMuted, fontSize: 12, letterSpacing: 0.9, fontFamily: BG[700] }}>{g.toUpperCase()}</Text>
                <Surface>
                  {facts.filter((f) => f.group === g).map((f, i, arr) => {
                    const missing = f.value === 'Not yet';
                    const tappable = f.editable && !!f.route;
                    return (
                      <Pressable
                        key={f.label}
                        disabled={!tappable}
                        onPress={() => f.route && router.push(f.route as never)}
                        accessibilityRole={tappable ? 'button' : 'text'}
                        accessibilityLabel={`${f.label}: ${f.value}. ${missing ? f.hint ?? '' : `${sourceWord(f.source)}, ${f.age}`}`}
                        style={{ minHeight: 56, paddingVertical: 10, borderBottomWidth: i < arr.length - 1 ? 1 : 0, borderBottomColor: COLORS.border }}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                          <Text style={{ color: COLORS.textMuted, fontSize: 15, fontFamily: BG[500] }}>{f.label}</Text>
                          <Text style={{ color: missing ? COLORS.textMuted : COLORS.fg, fontSize: 16, fontFamily: BG[700], flexShrink: 1, textAlign: 'right' }}>{f.value}</Text>
                        </View>
                        <Text style={{ color: COLORS.textMuted, fontSize: 12, marginTop: 2, fontFamily: BG[400] }}>{missing ? f.hint ?? 'Not yet' : `${sourceWord(f.source)} · ${f.age}`}</Text>
                      </Pressable>
                    );
                  })}
                </Surface>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

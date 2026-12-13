import React, { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, BG } from '../lib/theme';
import { useAppState } from '../lib/appState';
import type { HistoryItem } from '../lib/fivePlaces';
import { loadPlanHistory } from '../lib/planHistoryData';
import { BackTile } from '../components/ui/BackTile';
import { Display } from '../components/ui/Typography';
import { Skeleton } from '../components/ui/Skeleton';
import { StateView } from '../components/ui/StateView';
import { StatusBarShield } from '../components/ui/StatusBarShield';
import { Surface } from '../components/ui/Surface';

// Task 11: Plan history. A read-only timeline, newest first: each block with its result, the edits you made, and the
// start. Changing the plan stays on Train.

const editDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).toUpperCase();

export default function PlanHistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { userId } = useAppState();
  const [items, setItems] = useState<HistoryItem[] | 'error' | null>(null);

  const load = useCallback(() => {
    if (!userId) return;
    let cancelled = false;
    loadPlanHistory(userId)
      .then((r) => !cancelled && setItems(r))
      .catch(() => !cancelled && setItems('error'));
    return () => {
      cancelled = true;
    };
  }, [userId]);
  useFocusEffect(load);

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <StatusBarShield />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <BackTile onPress={() => router.back()} />
          <Display>Plan history</Display>
        </View>
        {items === 'error' ? (
          <StateView variant="error" title="Couldn't load this" body="Check your connection and try again." primary={{ label: 'Try again', onPress: () => { setItems(null); load(); } }} />
        ) : items === null ? (
          <View style={{ gap: 12 }} accessibilityLabel="Loading plan history">
            <Skeleton height={130} />
            <Skeleton height={110} />
          </View>
        ) : items.length === 0 ? (
          <StateView variant="empty" title="No plan yet" body="Set up your plan on Train and its history starts here." />
        ) : (
          items.map((it, i) =>
            it.kind === 'block' ? (
              <Surface key={i} padding={16} borderColor={it.current ? 'rgba(59,130,246,0.30)' : undefined}>
                <Text style={{ color: it.current ? COLORS.blue : COLORS.textMuted, fontSize: 11, fontFamily: BG[700] }}>{it.kicker}</Text>
                <Text style={{ color: COLORS.fg, fontSize: 17, marginTop: 6, fontFamily: BG[800] }}>{it.title}</Text>
                <Text style={{ color: COLORS.textMuted, fontSize: 13, marginTop: 4, fontFamily: BG[400] }}>{`${it.detail} · ${it.result}`}</Text>
                {it.lifts ? <Text style={{ color: COLORS.textMuted, fontSize: 13, marginTop: 4, fontFamily: BG[400] }}>{it.lifts}</Text> : null}
              </Surface>
            ) : (
              <Surface key={i} padding={16}>
                <Text style={{ color: COLORS.textMuted, fontSize: 11, fontFamily: BG[700] }}>{it.kind === 'edit' ? `EDIT · ${editDate(it.at)}` : `STARTED · ${editDate(it.at)}`}</Text>
                <Text style={{ color: COLORS.fg, fontSize: 15, marginTop: 6, fontFamily: BG[400] }}>{it.text}</Text>
              </Surface>
            )
          )
        )}
      </ScrollView>
    </View>
  );
}

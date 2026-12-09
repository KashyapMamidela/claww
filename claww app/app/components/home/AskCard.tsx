import React, { useCallback, useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { COLORS, BG } from '../../lib/theme';
import { Chip } from '../ui/Chip';
import { Button } from '../ui/Button';
import { useProfile } from '../../lib/profile';
import { dateKey } from '../../lib/planStreak';
import { ASK_COPY, daysBetween, nextAsk, type Ask } from '../../lib/askQueue';
import { answer, askFacts, asksOf, putOff } from '../../lib/asksData';

/** One missing thing, asked once a day at most, with Not now. Renders nothing when there is nothing to ask. */
export function AskCard({ userId }: { userId: string | null }) {
  const { profile } = useProfile(userId);
  const [facts, setFacts] = useState<Awaited<ReturnType<typeof askFacts>> | null>(null);
  const [weight, setWeight] = useState('');
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState(false);
  const today = dateKey(new Date());

  useEffect(() => {
    if (userId) askFacts(userId).then(setFacts).catch(() => {});
  }, [userId]);

  const state = asksOf(profile?.personalization_profile);
  const ask: Ask | null = !facts || !profile || gone ? null : nextAsk({
    daysSinceStart: facts.startedOn ? daysBetween(facts.startedOn, today) : 0,
    firstLunchLogged: facts.firstLunchLogged,
    answered: state.answered,
    dismissedToday: state.lastActionDate === today,
    sessionsDone: facts.sessionsDone,
    notNow: state.notNow,
    known: { profile, resources: facts.resources },
  });

  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); setGone(true); } catch { /* stays; the user can try again */ } finally { setBusy(false); }
  }, []);

  if (!ask || !userId) return null;
  const copy = ASK_COPY[ask];
  const kg = Number(weight.replace(',', '.'));
  return (
    <View style={{ marginTop: 12, padding: 14, borderRadius: 18, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border }} accessibilityLabel={`Question: ${copy.question}`}>
      <Text style={{ color: COLORS.fg, fontSize: 16, fontFamily: BG[700] }}>{copy.question}</Text>
      {ask === 'week1_checkin' ? (
        <TextInput
          value={weight}
          onChangeText={setWeight}
          keyboardType="decimal-pad"
          placeholder="Weight in kg (optional)"
          placeholderTextColor={COLORS.textMuted}
          accessibilityLabel="Your weight in kilograms, optional"
          style={{ marginTop: 10, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 12, color: COLORS.fg, fontFamily: BG[400] }}
        />
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        {copy.chips.map((c) => (
          <Chip key={c.value} onPress={busy ? undefined : () => run(() => answer(userId, ask, c.value, today, kg > 0 ? kg : undefined))}>{c.label}</Chip>
        ))}
      </View>
      <View style={{ marginTop: 8, alignItems: 'flex-start' }}>
        <Button variant="ghost" size="sm" onPress={() => run(() => putOff(userId, ask, today))}>Not now</Button>
      </View>
    </View>
  );
}

import React, { useEffect, useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { COLORS, BG } from '../lib/theme';
import { useAppState, type MealType } from '../lib/appState';
import { getProfile } from '../lib/data';
import { applyContext, coreName, type ScanItem } from '../lib/engine';
import { searchFoodDb } from '../lib/foodDb';
import { defaultUnit } from '../lib/foodLookup';
import { getScanSession, saveScanCorrection, setScanSession, type ScanResult } from '../lib/scanner';
import { newDraft, scanItemToDraft } from '../lib/draftBuild';
import { setEditorSession } from '../lib/mealEditorSession';
import { BackTile } from '../components/ui/BackTile';
import { Button } from '../components/ui/Button';
import { ErrorCard } from '../components/ui/ErrorCard';
import { Icon } from '../components/ui/Icon';
import { PressScale } from '../components/ui/PressScale';
import { FoodSearchSheet } from '../components/nutrition/FoodSearchSheet';

// Plan 6 task 4: the scanner's waiting room. It shows the photo being read, the failure and "Not sure" answers, and
// hands every good read to the one meal editor (app/meal-editor.tsx), where the meal is checked and logged.

const G = COLORS.green;


/**
 * What the reader is doing, as a short checklist. Only what has really happened is ticked: the photo is sent the moment
 * this shows, and the reader is still working until the result arrives (this screen is replaced then). After 4 s the
 * line says it is taking a closer look, so a slow read never looks frozen.
 */
function ReadingSteps() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, []);
  const rows: { label: string; state: 'done' | 'now' | 'next' }[] = [
    { label: 'Photo sent', state: 'done' },
    { label: slow ? 'Taking a closer look' : 'Finding each food', state: 'now' },
    { label: 'Matching Indian dishes', state: 'next' },
    { label: 'Counting katori and roti', state: 'next' },
  ];
  return (
    <View style={{ gap: 10 }} accessibilityLiveRegion="polite" accessibilityLabel={`Reading your plate. ${rows[1].label}`}>
      {rows.map((r) => (
        <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 24 }}>
          {r.state === 'done' ? (
            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: G, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="check" size={13} color="#04210F" strokeWidth={3} />
            </View>
          ) : r.state === 'now' ? (
            <PulseDot />
          ) : (
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.18)' }} />
          )}
          <Text style={{ color: r.state === 'next' ? COLORS.textMuted : COLORS.fg, fontSize: 16, fontFamily: BG[r.state === 'now' ? 800 : 600] }}>{r.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** The step in progress: a green ring that breathes. Still with Reduce motion on. */
function PulseDot() {
  const reduced = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!reduced) v.set(withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [reduced, v]);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: 1 + v.get() * 0.25 }], opacity: 0.45 + (1 - v.get()) * 0.4 }));
  return (
    <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ position: 'absolute', width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: G }, ring]} />
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: G }} />
    </View>
  );
}

export default function ScanCheckScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { userId } = useAppState();
  // Read once: the session is cleared when the editor closes.
  const [session] = useState(getScanSession);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [optIn, setOptIn] = useState(false);
  const mealType = ((session?.mealType as MealType) || 'Snack') as MealType;

  useEffect(() => {
    if (!userId) return;
    getProfile(userId).then((p) => setOptIn(!!p?.personalization_profile?.scanTraining));
  }, [userId]);

  const toEditor = (dish: string, items: ScanItem[], res: ScanResult) => {
    if (!session) return;
    const photoUri = session.photoUri || null;
    setEditorSession({
      draft: newDraft({ name: dish || 'Scanned plate', mealType, source: 'scan', items: items.map(scanItemToDraft), photoUri }),
      photo: session.base64 ? { base64: session.base64, mimeType: session.mimeType } : undefined,
      context: session.context,
      afterSave: ({ photoPath, draft }) => {
        if (!optIn || !userId) return;
        saveScanCorrection(userId, {
          photoPath,
          model: res.model,
          guess: { dish: res.dish, confidence: res.confidence, items: res.items.map((i) => ({ heard: i.heard, food: i.food?.name ?? null, qty: i.qty, unit: i.unit })) },
          context: session.context,
          finalItems: draft.items.map((i) => ({ food: i.per100 ? i.name : null, qty: i.quantity, unit: i.unit, grams: i.grams, hidden: i.key === 'oil' })),
        }).catch(() => {});
      },
    });
    setScanSession(null);
    router.replace('/meal-editor');
  };

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    session.pending.then((o) => {
      if (cancelled) return;
      if (!o.ok) {
        setFailure(o.reason);
        return;
      }
      setResult(o.result);
      if (o.result.route !== 'not_sure') toEditor(o.result.dish, applyContext(o.result.items, session.context, o.result.oilFood), o.result);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  const chooseCandidate = async (name: string) => {
    if (!result || !session) return;
    const [food] = await searchFoodDb(name, 1);
    if (!food) {
      setSearchOpen(true);
      return;
    }
    const d = defaultUnit(food);
    const item: ScanItem = { key: 'c0', heard: food.name, food, qty: 1, unit: d.unit, grams: Math.round(d.grams) };
    toEditor(food.name, applyContext([item], session.context, result.oilFood ?? null), result);
  };

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingTop: insets.top + 6, paddingBottom: 8 }}>
      <BackTile onPress={() => router.back()} />
      <Text style={{ color: COLORS.fg, fontSize: 20, fontFamily: BG[800] }}>Check your plate</Text>
    </View>
  );

  if (!session) {
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.bg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 }}>
        <Text style={{ color: COLORS.fg, fontSize: 17, fontFamily: BG[800] }}>No plate to check</Text>
        <Button variant="primary" accent={G} accentDeep={COLORS.greenDeep} size="md" onPress={() => router.replace('/scan')}>
          Scan a plate
        </Button>
      </View>
    );
  }

  if (failure) {
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
        {header}
        <View style={{ padding: 20, gap: 14 }}>
          <ErrorCard message={failure} />
          <Button variant="primary" accent={G} accentDeep={COLORS.greenDeep} size="lg" fullWidth onPress={() => setSearchOpen(true)}>
            Log it by name
          </Button>
          <Button variant="secondary" size="md" fullWidth onPress={() => router.replace('/scan')}>
            Try another photo
          </Button>
        </View>
        <FoodSearchSheet visible={searchOpen} mealType={mealType} recent={[]} onClose={() => setSearchOpen(false)} onLogged={() => router.dismissTo('/(tabs)/nutrition')} />
      </View>
    );
  }

  if (result?.route === 'not_sure') {
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
        {header}
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
          {session.photoUri ? <Image source={{ uri: session.photoUri }} style={{ width: '100%', height: 200, borderRadius: 20 }} resizeMode="cover" accessibilityLabel="Your photo" /> : null}
          <Text style={{ color: COLORS.fg, fontSize: 22, fontFamily: BG[800] }}>Not sure about this one</Text>
          <Text style={{ color: COLORS.textMuted, fontSize: 15, lineHeight: 21, fontFamily: BG[400] }}>Pick what it is, or log it by name. We would rather ask than guess your calories.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {result.candidates.map((c) => (
              <PressScale key={c} onPress={() => chooseCandidate(c)} accessibilityRole="button" accessibilityLabel={`It is ${c}`}>
                <View style={{ minHeight: 44, paddingHorizontal: 18, borderRadius: 22, borderWidth: 1, borderColor: COLORS.greenBorderMd, backgroundColor: 'rgba(34,197,94,0.08)', justifyContent: 'center' }}>
                  <Text style={{ color: G, fontSize: 17, fontFamily: BG[800] }}>{c}</Text>
                </View>
              </PressScale>
            ))}
          </View>
          <Button variant="secondary" size="lg" fullWidth onPress={() => setSearchOpen(true)} icon={<Icon name="search" size={16} color={G} />}>
            Log by name instead
          </Button>
        </ScrollView>
        <FoodSearchSheet visible={searchOpen} mealType={mealType} recent={[]} onClose={() => setSearchOpen(false)} onLogged={() => router.dismissTo('/(tabs)/nutrition')} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      {header}
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        {session.photoUri ? <Image source={{ uri: session.photoUri }} style={{ width: '100%', height: 190, borderRadius: 20 }} resizeMode="cover" accessibilityLabel="Your photo" /> : null}
        <ReadingSteps />
      </ScrollView>
    </View>
  );
}

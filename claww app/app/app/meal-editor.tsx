import React, { useEffect, useMemo, useState } from 'react';
import { Alert, BackHandler, Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, BG } from '../lib/theme';
import { useSignedMealPhoto } from '../components/MealPhoto';
import { deletePlate, saveMealAsPlate, usePlates } from '../lib/platesData';
import { hasPlate } from '../lib/plates';
import { useAppState, type MealType } from '../lib/appState';
import { uploadMealPhoto } from '../lib/data';
import { getEditorSession, setEditorSession } from '../lib/mealEditorSession';
import { addItem, applyStyle, draftTotals, needsOilChoice, visibleMicros, nudgeGrams, removeItem, scaleItems, setItemQuantity, stepItem, toMealLog, type MealDraft } from '../lib/mealDraft';
import { foodToDraftItem, searchWordFor } from '../lib/draftBuild';
import { loadFoods, recordFoodUse, searchFoodDb } from '../lib/foodDb';
import type { Food } from '../lib/foodLookup';
import { useProfile } from '../lib/profile';
import { dailyTargets, leavesLine, loggedNote, microTargets } from '../lib/nutritionLogic';
import { rememberQuantity } from '../lib/unitMemory';
import { confirmLogAgain } from '../lib/confirmAgain';
import { requestFood } from '../lib/foodRequests';
import { ensureMealPlans, replanToday } from '../lib/mealPlanData';
import { BackTile } from '../components/ui/BackTile';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { Icon } from '../components/ui/Icon';
import { BottomSheet } from '../components/ui/BottomSheet';
import { TimeWheelPicker, dateToTimeValue, timeValueToDate, type TimeValue } from '../components/ui/TimeWheelPicker';
import { Surface } from '../components/ui/Surface';
import { useToast } from '../components/ui/Toast';
import { MealTypePicker } from '../components/nutrition/MealTypePicker';
import { MealEditorRow } from '../components/nutrition/MealEditorRow';
import { FoodSearchSheet } from '../components/nutrition/FoodSearchSheet';
import { ReportWrong } from '../components/nutrition/ReportWrong';

// Plan 6 task 3 (owner's case 8, "Edit your meal"): one editor for every meal. Photo, name, meal type, servings, the
// totals (with "estimated" and "Incomplete" when an item is unmatched), one row per food, Add food, Home or Restaurant
// and oil for curries, This looks wrong, Save. Nothing is hidden behind the Save button: the list ends one button height
// above the bottom (D11) and chip rows wrap (D10).

const G = COLORS.green;
const AMBER = COLORS.amber;
const BUTTON_H = 56;

const fmt = (n: number | null, d = 0) => (n === null ? '–' : String(Math.round(n * 10 ** d) / 10 ** d));

export default function MealEditorScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { userId, meals, saveMeal, editMeal, removeMeal } = useAppState();
  const session = getEditorSession();
  const [draft, setDraft] = useState<MealDraft | null>(session?.draft ?? null);
  const [foodsById, setFoodsById] = useState<Map<number, Food>>(new Map());
  const [suggest, setSuggest] = useState<Record<string, Food[]>>({});
  const [pickFor, setPickFor] = useState<string | 'add' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [pendingTime, setPendingTime] = useState<TimeValue | null>(null);
  const signedPhoto = useSignedMealPhoto(session?.editing?.photo_url);
  const { plates } = usePlates(userId);
  const { profile } = useProfile(userId);
  const [initial] = useState(() => JSON.stringify(session?.draft ?? null));
  const dirty = !!draft && JSON.stringify(draft) !== initial;
  // Leaving with unsaved changes asks first; a meal nobody touched leaves at once.
  const leave = () => {
    const out = () => { setEditorSession(null); router.back(); };
    if (!dirty || saving) return out();
    Alert.alert('Discard changes?', undefined, [{ text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: out }]);
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!dirty || saving) return false;
      leave();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, saving]);

  useEffect(() => {
    loadFoods().then((all) => setFoodsById(new Map(all.map((f) => [f.id, f])))).catch(() => {});
  }, []);

  // The 5 closest foods for each item that matched nothing.
  const unmatchedKey = useMemo(() => (draft?.items ?? []).filter((i) => !i.per100).map((i) => `${i.key}:${i.name}`).join('|'), [draft?.items]);
  useEffect(() => {
    let live = true;
    (draft?.items ?? []).filter((i) => !i.per100 && !suggest[i.key]).forEach((i) => {
      searchFoodDb(searchWordFor(i.name), 5).then((r) => live && setSuggest((s) => ({ ...s, [i.key]: r }))).catch(() => {});
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unmatchedKey]);

  if (!session || !draft) {
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.bg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
        <Text style={{ color: COLORS.fg, fontSize: 16, fontFamily: BG[700] }}>Nothing to edit here.</Text>
        <Button onPress={() => router.back()}>Back</Button>
      </View>
    );
  }

  const editing = session.editing;
  const { totals, incomplete, missing } = draftTotals(draft);
  const estimated = draft.items.some((i) => i.estimated) || incomplete;
  const hasSaucy = needsOilChoice(draft);
  const goals = dailyTargets(profile?.personalization_profile?.nutritionDefaults ?? null);
  const today = new Date().toDateString();
  const eaten = meals.filter((m) => m.plan_status !== 'skipped' && m.id !== editing?.id && new Date(m.logged_at).toDateString() === today);
  const eatenKcal = eaten.reduce((a, m) => a + (m.calories ?? 0), 0);
  const eatenProtein = eaten.reduce((a, m) => a + (m.protein_g ?? 0), 0);
  const leaves = leavesLine(goals, eatenKcal, eatenProtein, totals.kcal, totals.proteinG);
  const micros = visibleMicros(totals as never, microTargets(profile?.age ?? null, profile?.gender === 'male' ? 'male' : profile?.gender === 'female' ? 'female' : null));
  const firstFood = draft.items.find((i) => i.foodId !== null)?.foodId ?? null;
  const set = (d: MealDraft) => setDraft(d);

  // Removing something the database did not know tells us it is missing, so it can be checked and added.
  const remove = (key: string) => {
    const gone = draft.items.find((i) => i.key === key);
    if (gone && !gone.per100 && userId) requestFood(userId, gone.name, draft.source === 'scan' ? 'scan' : 'describe');
    const index = draft.items.findIndex((i) => i.key === key);
    set(removeItem(draft, key));
    if (gone) {
      toast.show({
        message: `Removed ${gone.name}`,
        actionLabel: 'Undo',
        onAction: () => setDraft((d) => (d && !d.items.some((i) => i.key === key) ? { ...d, items: [...d.items.slice(0, index), gone, ...d.items.slice(index)] } : d)),
      });
    }
  };

  // R26: the scanner's other guesses, as foods the person can switch to with one tap.
  const lookAlikesFor = (names: string[] | undefined, current: number | null): Food[] => {
    if (!names?.length) return [];
    const all = Array.from(foodsById.values());
    return names.map((n) => all.find((f) => f.name === n)).filter((f): f is Food => !!f && f.id !== current);
  };
  const replaceItem = (key: string, food: Food) => set({ ...draft, items: draft.items.map((i) => (i.key === key ? foodToDraftItem(food, 1, undefined, key) : i)) });

  const onPicked = (food: Food, qty?: number, unit?: string) => {
    const key = pickFor;
    setPickFor(null);
    if (!key) return;
    if (key === 'add') set(addItem(draft, foodToDraftItem(food, qty ?? 1, unit, `n${Date.now()}`)));
    else {
      const old = draft.items.find((i) => i.key === key);
      set({ ...draft, items: draft.items.map((i) => (i.key === key ? foodToDraftItem(food, old?.quantity ?? 1, undefined, key) : i)) });
    }
  };

  const save = async () => {
    if (!userId || saving || draft.items.length === 0) return;
    setSaving(true);
    setError(null);
    const log = toMealLog(draft);
    const meal = {
      description: log.description,
      calories: log.calories,
      protein_g: log.protein_g,
      carbs_g: log.carbs_g,
      fats_g: log.fats_g,
      items: log.items,
      nutrients: log.nutrients,
      // The draft keeps local time without an offset; the database needs a real instant.
      loggedAt: Number.isNaN(new Date(log.loggedAt).getTime()) ? undefined : new Date(log.loggedAt).toISOString(),
    };
    const type = draft.mealType as MealType;
    if (editing) {
      const ok = await editMeal(editing.id, type, meal);
      if (!ok) {
        setSaving(false);
        setError('Could not save the change. Check your connection and try again.');
        return;
      }
      replanToday(userId, meals.map((m) => (m.id === editing.id ? ({ ...m, ...meal, meal_type: type } as typeof m) : m))).catch(() => {});
      setEditorSession(null);
      toast.show({ message: 'Meal updated' });
      router.back();
      return;
    }
    if (!(await confirmLogAgain(meals, type))) {
      setSaving(false);
      return;
    }
    const photoPath = session.photo ? await uploadMealPhoto(userId, session.photo.base64, session.photo.mimeType) : null;
    const plan = await ensureMealPlans(userId).catch(() => null);
    const planned = !!plan?.meals.some((m) => m.meal === type.toLowerCase());
    const row = await saveMeal(type, { ...meal, photoPath, planStatus: planned ? 'swapped' : 'extra', ...(session.context ? { context: session.context } : {}) });
    if (!row) {
      setSaving(false);
      setError('Could not log it. Check your connection and try again.');
      return;
    }
    draft.items.forEach((i) => { if (i.foodId !== null) { recordFoodUse(i.foodId).catch(() => {}); rememberQuantity(i.name, i.quantity, i.unit).catch(() => {}); } });
    session.afterSave?.({ photoPath, draft });
    replanToday(userId, [...meals, row]).catch(() => {});
    setEditorSession(null);
    toast.show({ message: loggedNote(goals, eatenProtein + totals.proteinG) });
    router.dismissTo('/(tabs)/nutrition');
  };

  const skipped = editing?.plan_status === 'skipped';
  const isPlate = !!editing && hasPlate(plates, editing.description);
  const togglePlate = async () => {
    if (!userId || !editing) return;
    if (isPlate) {
      const p = plates.find((x) => x.name.trim().toLowerCase() === editing.description.trim().toLowerCase());
      if (p) await deletePlate(userId, p.id);
    } else await saveMealAsPlate(userId, editing);
  };
  const deleteMeal = async () => {
    if (!editing || saving) return;
    if (!confirmDelete) return setConfirmDelete(true);
    setSaving(true);
    const ok = await removeMeal(editing.id);
    if (!ok) {
      setSaving(false);
      setError('Could not delete it. Check your connection and try again.');
      return;
    }
    if (userId) replanToday(userId, meals.filter((m) => m.id !== editing.id)).catch(() => {});
    setEditorSession(null);
    toast.show({ message: skipped ? 'Skip undone' : 'Meal deleted' });
    router.back();
  };

  const when = new Date(draft.at.length > 10 ? draft.at : Date.now());
  const openTime = () => {
    setPendingTime(dateToTimeValue(when));
    setTimeOpen(true);
  };
  const saveTime = () => {
    if (pendingTime) set({ ...draft, at: timeValueToDate(pendingTime, when).toISOString() });
    setTimeOpen(false);
  };
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingTop: insets.top + 6, paddingBottom: 8 }}>
        <BackTile onPress={leave} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.fg, fontSize: 20, fontFamily: BG[800] }}>{editing ? 'Edit your meal' : 'Check your meal'}</Text>
          <Pressable onPress={openTime} accessibilityRole="button" accessibilityLabel="Change the time you ate" hitSlop={6} style={{ alignSelf: 'flex-start', minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[600] }}>
              {when.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })} · {when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </Text>
            <Icon name="chevron-down" size={14} color={COLORS.textMuted} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: BUTTON_H + insets.bottom + 40, gap: 14 }} keyboardShouldPersistTaps="handled">
        {draft.photoUri || signedPhoto ? <Image source={{ uri: (draft.photoUri || signedPhoto) as string }} style={{ marginHorizontal: 16, height: 170, borderRadius: 20 }} resizeMode="cover" accessibilityLabel="Your photo" /> : null}

        <View style={{ paddingHorizontal: 16, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
          <TextInput
            value={draft.name}
            onChangeText={(t) => set({ ...draft, name: t })}
            accessibilityLabel="Meal name"
            placeholder="Name this meal"
            placeholderTextColor={COLORS.textMuted}
            style={{ flex: 1, color: COLORS.fg, fontSize: 18, fontFamily: BG[700], minHeight: 44 }}
          />
          <Icon name="pencil" size={16} color={COLORS.textMuted} />
          </View>
        </View>
        <Pressable onPress={() => setTypeOpen(true)} accessibilityRole="button" accessibilityLabel={`Meal type: ${draft.mealType}. Change it`} style={{ marginHorizontal: 16, alignSelf: 'flex-start', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={{ color: COLORS.fg, fontSize: 16, fontFamily: BG[700] }}>{draft.mealType}</Text>
          <Icon name="chevron-down" size={16} color={COLORS.textMuted} />
        </Pressable>

        <View style={{ paddingHorizontal: 16 }}>
          <Surface padding={16} radius={22}>
            <Text style={{ color: incomplete ? AMBER : COLORS.textMuted, fontSize: 12, fontFamily: BG[700] }}>
              {incomplete ? 'Incomplete' : estimated ? 'Total · estimated' : 'Total'}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 22, marginTop: 2 }}>
              <Text style={{ color: COLORS.fg, fontSize: 36, fontFamily: BG[800] }}>{fmt(totals.kcal)} <Text style={{ fontSize: 16, color: COLORS.textMuted }}>kcal</Text></Text>
              <Text style={{ color: COLORS.fg, fontSize: 36, fontFamily: BG[800] }}>{fmt(totals.proteinG)} <Text style={{ fontSize: 16, color: COLORS.textMuted }}>g protein</Text></Text>
            </View>
            {incomplete ? <Text style={{ color: AMBER, fontSize: 13, fontFamily: BG[600], marginTop: 2 }}>Without {missing.join(', ')}. Pick the food below to count it.</Text> : null}
            {leaves ? <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[600], marginTop: 6 }}>{leaves}</Text> : null}
            <Pressable onPress={() => setMoreOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: moreOpen }} accessibilityLabel="Carbs, fat and micronutrients" style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
              <Text style={{ color: COLORS.textMuted, fontSize: 14, fontFamily: BG[700] }}>Carbs, fat and more</Text>
              <Icon name={moreOpen ? 'chevron-up' : 'chevron-down'} size={14} color={COLORS.textMuted} />
            </Pressable>
            {moreOpen ? (
              <View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 10 }}>
                <Text style={{ color: COLORS.fg, fontSize: 14, fontFamily: BG[700] }}>Carbs {fmt(totals.carbsG)} g</Text>
                <Text style={{ color: COLORS.fg, fontSize: 14, fontFamily: BG[700] }}>Fat {fmt(totals.fatG)} g</Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 8 }}>
                {micros.map((m) => (
                  <Text key={m.key} style={{ color: COLORS.textMuted, fontSize: 12, fontFamily: BG[600] }}>{m.label} {fmt(m.value, 1)} {m.unit}</Text>
                ))}
              </View>
              </View>
            ) : null}
          </Surface>
        </View>

        <View style={{ paddingHorizontal: 16 }}>
          {draft.items.map((i) => (
            <MealEditorRow
              key={i.key}
              item={i}
              food={i.foodId !== null ? foodsById.get(i.foodId) ?? null : null}
              suggestions={suggest[i.key] ?? []}
              lookAlikes={lookAlikesFor(i.choices, i.foodId)}
              onNudge={(d) => set(nudgeGrams(draft, i.key, d))}
              onStep={(dir) => set(stepItem(draft, i.key, dir))}
              onScaleAll={(f) => set(scaleItems(draft, f))}
              onQuantity={(q, u, g) => set(setItemQuantity(draft, i.key, q, u, g))}
              onRemove={() => remove(i.key)}
              onPick={(f) => replaceItem(i.key, f)}
              onSearch={() => setPickFor(i.key)}
            />
          ))}
          <Pressable onPress={() => setPickFor('add')} accessibilityRole="button" style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="plus" size={18} color={G} />
            <Text style={{ color: G, fontSize: 15, fontFamily: BG[700] }}>Add food</Text>
          </Pressable>
        </View>

        {hasSaucy ? (
          <View style={{ paddingHorizontal: 16, gap: 10 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[700], width: 70 }}>Cooked</Text>
              <Chip active={(draft.style ?? 'home') === 'home'} onPress={() => set(applyStyle(draft, 'home', draft.oil ?? 'normal'))}>Home</Chip>
              <Chip active={draft.style === 'restaurant'} onPress={() => set(applyStyle(draft, 'restaurant', draft.oil ?? 'normal'))}>Restaurant</Chip>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[700], width: 70 }}>Oil</Text>
              {(['less', 'normal', 'more'] as const).map((o) => (
                <Chip key={o} active={(draft.oil ?? 'normal') === o} onPress={() => set(applyStyle(draft, draft.style ?? 'home', o))}>{o[0].toUpperCase() + o.slice(1)}</Chip>
              ))}
            </View>
          </View>
        ) : null}

        {firstFood !== null ? (
          <View style={{ paddingHorizontal: 16 }}>
            <ReportWrong foodId={firstFood} />
          </View>
        ) : null}
        {editing ? (
          <View style={{ paddingHorizontal: 16, gap: 10 }}>
            {!skipped ? (
              <Button variant="secondary" fullWidth onPress={togglePlate} icon={<Icon name={isPlate ? 'check' : 'plus'} size={16} color={G} />}>
                {isPlate ? 'Saved as my plate' : 'Save as my plate'}
              </Button>
            ) : null}
            <Button variant="ghost" fullWidth onPress={deleteMeal} accent={COLORS.danger}>
              {confirmDelete ? (skipped ? 'Tap again to undo the skip' : 'Tap again to delete') : skipped ? 'Undo skipped' : 'Delete this meal'}
            </Button>
          </View>
        ) : null}
        {error ? <Text style={{ color: COLORS.danger, paddingHorizontal: 16, fontSize: 14, fontFamily: BG[600] }}>{error}</Text> : null}
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 12, backgroundColor: COLORS.bg }}>
        <Button fullWidth size="lg" accent={G} accentDeep={COLORS.greenDeep} disabled={draft.items.length === 0 || skipped} saving={saving} onPress={save}>
          {incomplete ? `Save without ${missing[0]}${missing.length > 1 ? ` +${missing.length - 1}` : ''}` : editing ? 'Save changes' : 'Log it'}
        </Button>
      </View>

      <BottomSheet visible={timeOpen} onClose={() => setTimeOpen(false)}>
        <View style={{ padding: 20, paddingBottom: 28, gap: 16 }}>
          <Text style={{ color: COLORS.fg, fontSize: 16, fontFamily: BG[800] }}>When did you eat this?</Text>
          {timeOpen && pendingTime ? <TimeWheelPicker initialValue={pendingTime} onChange={setPendingTime} /> : null}
          <Button fullWidth onPress={saveTime}>Done</Button>
        </View>
      </BottomSheet>

      <BottomSheet visible={typeOpen} onClose={() => setTypeOpen(false)}>
        <View style={{ paddingBottom: 24, gap: 12 }}>
          <Text style={{ color: COLORS.fg, fontSize: 16, fontFamily: BG[800], paddingHorizontal: 20 }}>Meal type</Text>
          <MealTypePicker value={draft.mealType as MealType} onChange={(t) => { set({ ...draft, mealType: t }); setTypeOpen(false); }} />
        </View>
      </BottomSheet>

      <FoodSearchSheet
        visible={pickFor !== null}
        mealType={draft.mealType as MealType}
        recent={[]}
        initialQuery={pickFor && pickFor !== 'add' ? searchWordFor(draft.items.find((i) => i.key === pickFor)?.name ?? '') : undefined}
        onPickFood={onPicked}
        onClose={() => setPickFor(null)}
        onLogged={() => setPickFor(null)}
      />
    </View>
  );

}

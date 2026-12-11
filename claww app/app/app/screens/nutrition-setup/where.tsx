import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { COLORS, FONT, BG, bg } from '../../../lib/theme';
import { useAppState } from '../../../lib/appState';
import { dietFromRestrictions } from '../../../lib/resourceDefaults';
import { basicsSummary, hasBasics, profileBasics, useProfile } from '../../../lib/profile';
import { track } from '../../../lib/analytics';
import { COOK_OPTIONS, DIET_OPTIONS, SOURCES } from '../../../lib/resourceDefaults';
import { getDraft, patchDraft, step1Complete, toggleCook, toggleSource, type MealSetupDraft } from '../../../lib/mealSetupDraft';
import { MealSetupHeader } from '../../../components/MealSetupHeader';
import { ProfileBasicsCard } from '../../../components/ProfileBasicsCard';
import { Button } from '../../../components/ui/Button';
import { Chip } from '../../../components/ui/Chip';
import { Icon } from '../../../components/ui/Icon';
import { PressScale } from '../../../components/ui/PressScale';
import { SectionLabel } from '../../../components/ui/SectionLabel';
import { SectionHeader } from '../../../components/ui/SectionHeader';
import { Segmented } from '../../../components/ui/Segmented';
import { FOOD_GOALS } from '../../../lib/mealPlanReset';
import { checkBodyStat, parseBodyNumber } from '../../../lib/bodyStats';

const G = COLORS.green;

// NG PHASE 6, step 1 (screen 11): where the food comes from, what the user can cook with, what they eat.
// Height, weight and age are asked here only when the profile does not have them.

export default function MealSetupWhere() {
  const router = useRouter();
  const { userId } = useAppState();
  const { profile, loading } = useProfile(userId);
  const basics = profileBasics(profile);
  const known = hasBasics(basics, ['heightCm', 'weightKg', 'age']);

  const [draft, setDraft] = useState<MealSetupDraft>(getDraft());
  // Starting over opens your height, weight and age for a check, since the new targets are worked out from them.
  const [editing, setEditing] = useState(getDraft().fresh === true);
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [age, setAge] = useState('');

  useEffect(() => {
    track('nutrition_setup_step_1');
  }, []);

  useEffect(() => {
    if (basics.heightCm && !height) setHeight(String(basics.heightCm));
    if (basics.weightKg && !weight) setWeight(String(basics.weightKg));
    if (basics.age && !age) setAge(String(basics.age));
    // fill once when the profile arrives; never overwrite what is being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basics.heightCm, basics.weightKg, basics.age]);

  // R44: the diet answered in onboarding is already here; the person only changes it if it is wrong.
  useEffect(() => {
    const saved = profile?.personalization_profile?.dietChoice ?? dietFromRestrictions(profile?.personalization_profile?.dietaryRestrictions ?? []);
    if (saved && getDraft().diet === null) setDraft(patchDraft({ diet: saved }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  const update = (patch: Partial<MealSetupDraft>) => setDraft(patchDraft(patch));
  const showInputs = (!known && !loading) || editing;
  const [showBasicsError, setShowBasicsError] = useState(false);
  const basicsError = showInputs
    ? checkBodyStat('heightCm', parseBodyNumber(height)) ?? checkBodyStat('weightKg', parseBodyNumber(weight)) ?? checkBodyStat('age', parseBodyNumber(age))
    : null;
  const ready = step1Complete(draft);

  const next = () => {
    if (!ready) return;
    if (basicsError) { setShowBasicsError(true); return; }
    patchDraft({ basics: showInputs ? { height: parseBodyNumber(height)!, weight: parseBodyNumber(weight)!, age: parseBodyNumber(age)! } : undefined });
    router.push('/screens/nutrition-setup/foods');
  };

  const basicsBlock = (
    known && !editing ? (
            <ProfileBasicsCard summary={basicsSummary(basics, ['heightCm', 'weightKg', 'age'])} accent={G} onEdit={() => setEditing(true)} />
          ) : showInputs ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {[
                ['Height', 'cm', height, setHeight],
                ['Weight', 'kg', weight, setWeight],
                ['Age', 'years', age, setAge],
              ].map(([label, unit, value, set]) => (
                <View key={label as string} style={{ flex: 1, minWidth: 0, gap: 6 }}>
                  <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[500] }}>
                    {label as string} <Text style={{ color: COLORS.textFaint }}>· {unit as string}</Text>
                  </Text>
                  <TextInput
                    value={value as string}
                    onChangeText={(v) => { (set as (v: string) => void)(v); setShowBasicsError(false); }}
                    placeholder={label as string}
                    placeholderTextColor={COLORS.textFaint}
                    keyboardType="numeric"
                    accessibilityLabel={`${label as string} in ${unit as string}`}
                    style={{ height: 52, backgroundColor: COLORS.card, borderWidth: 1, borderColor: (value as string).length > 0 ? COLORS.greenBorder : COLORS.border, borderRadius: 14, color: COLORS.fg, fontSize: 17, paddingHorizontal: 12, fontFamily: BG[700] }}
                  />
                </View>
              ))}
            </View>
          ) : null
  );
  const basicsErrorText = showBasicsError && basicsError
    ? <Text accessibilityLiveRegion="polite" style={{ color: COLORS.danger, fontSize: 13, fontFamily: BG[500] }}>{basicsError}</Text>
    : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <MealSetupHeader step={1} sub="what you can get" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 32, gap: 14 }} keyboardShouldPersistTaps="handled">
          {draft.fresh ? (
            <View style={{ gap: 10 }}>
              <Text style={{ color: COLORS.fg, fontSize: 28, letterSpacing: -0.6, lineHeight: 32, fontFamily: BG[800] }}>Start your meal plan over</Text>
              <Text style={{ color: COLORS.textMuted, fontSize: 15, lineHeight: 21, fontFamily: BG[400] }}>
                New targets from your weight and goal today, and new meals from what you can get now. Meals you've logged stay.
              </Text>
              <SectionHeader>Your goal for food</SectionHeader>
              <Segmented options={FOOD_GOALS} value={draft.foodGoal ?? 'maintain'} onChange={(g) => update({ foodGoal: g })} accent={G} accentDeep={COLORS.greenDeep} accessibilityLabel="Your goal for food" />
            </View>
          ) : null}
          {draft.fresh && showInputs ? (
            <View style={{ gap: 4, marginTop: 6 }}>
              <SectionHeader>Your numbers</SectionHeader>
              <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>Your targets are worked out from these.</Text>
            </View>
          ) : null}
          {draft.fresh ? basicsBlock : null}
          {draft.fresh ? basicsErrorText : null}
          <Text style={{ color: COLORS.fg, fontSize: draft.fresh ? 22 : 28, fontVariant: ['tabular-nums'], letterSpacing: -0.6, lineHeight: draft.fresh ? 28 : 32, marginTop: draft.fresh ? 8 : 0, fontFamily: BG[800] }}>Where does your food come from?</Text>
          {draft.fresh ? null : (
            <Text style={{ color: COLORS.textMuted, fontSize: 15, lineHeight: 21, fontFamily: BG[400] }}>
              Everyone eats differently. Pick all that apply; your plan only uses food you can actually get.
            </Text>
          )}
          {draft.fresh ? null : basicsBlock}
          {draft.fresh ? null : basicsErrorText}


          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {SOURCES.map((s) => {
              const on = draft.sources.includes(s.value);
              return (
                <PressScale
                  key={s.value}
                  onPress={() => update({ sources: toggleSource(draft.sources, s.value) })}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${s.title}. ${s.sub}`}
                  style={{ width: '48.4%' }}
                >
                  <View style={{ minHeight: 100, borderRadius: 18, borderWidth: 1, borderColor: on ? G : COLORS.border, padding: 14, gap: 10, backgroundColor: on ? 'rgba(34,197,94,0.14)' : COLORS.card }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(34,197,94,0.14)' }}>
                        <Icon name={s.icon} size={17} color={G} />
                      </View>
                      <View style={{ width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: on ? G : COLORS.borderStrong, backgroundColor: on ? G : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                        {on ? <Icon name="check" size={14} color="#052e16" /> : null}
                      </View>
                    </View>
                    <View>
                      <Text style={{ color: COLORS.fg, fontSize: 15, fontFamily: BG[800] }}>{s.title}</Text>
                      <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>{s.sub}</Text>
                    </View>
                  </View>
                </PressScale>
              );
            })}
          </View>

          <SectionHeader>What can you cook with?</SectionHeader>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {COOK_OPTIONS.map((c) => (
              <Chip key={c.value} active={draft.cookWith.includes(c.value)} accent={G} accentDeep={COLORS.greenDeep} onPress={() => update({ cookWith: toggleCook(draft.cookWith, c.value) })}>
                {c.label}
              </Chip>
            ))}
          </View>

          <SectionHeader>You eat</SectionHeader>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {DIET_OPTIONS.map((d) => (
              <Chip key={d.value} active={draft.diet === d.value} accent={G} accentDeep={COLORS.greenDeep} onPress={() => update({ diet: d.value })}>
                {d.label}
              </Chip>
            ))}
          </View>

          <Button variant="primary" accent={G} accentDeep={COLORS.greenDeep} size="lg" fullWidth disabled={!ready} onPress={next} >
            Next: what you can get
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

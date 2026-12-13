import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { COLORS, FONT, BG, bg } from '../lib/theme';
import { useAppState } from '../lib/appState';
import { basicsSummary, hasBasics, profileBasics, useProfile } from '../lib/profile';
import { saveWorkoutIntake, type Goal, type SplitPreference, type WorkoutIntensity } from '../lib/data';
import { INJURY_PARTS, SEEK_HELP_LINE, SEVERITIES, SPLIT_BLURBS, SPLIT_DAYS, SPLIT_IDS, SPLIT_LABELS, cleanTrainStyles, equipmentForMode, resolveTrainMode, type Injury, type InjuryPart, type Severity, type Split, type TrainMode } from '../lib/engine';
import { planCard, planBarLine } from '../lib/planCard';
import { knownWorkoutSteps, stepStates, workoutStepIds } from '../lib/journey';
import { checkBodyStat, parseBodyNumber } from '../lib/bodyStats';
import { trainingDaysPerWeek } from '../lib/trainingWeek';
import { Button } from '../components/ui/Button';
import { JourneyList, type JourneyStep } from '../components/ui/JourneyList';
import { Chip } from '../components/ui/Chip';
import { Hero } from '../components/ui/Hero';
import { Icon } from '../components/ui/Icon';
import { Segmented } from '../components/ui/Segmented';
import { SectionLabel } from '../components/ui/SectionLabel';
import { Surface } from '../components/ui/Surface';
import { BottomSheet } from '../components/ui/BottomSheet';
import { ErrorCard } from '../components/ui/ErrorCard';
import { Skeleton } from '../components/ui/Skeleton';
import { SETUP_LOAD_TIMEOUT_MS, setupGate } from '../lib/setupGate';
import { PressScale } from '../components/ui/PressScale';
import { BasicsInputs } from '../components/workouts/BasicsInputs';
import { PlanTile } from '../components/workouts/PlanTile';

// NG PHASE 5.5: the workout setup on one screen (05-workout-setup.jpg). Basic details come from the profile
// and are only asked when missing. The "Your plan" card runs the same pickBlueprint as generate-plan on the same
// inputs, so what it shows is the plan that gets generated. The weekday picker is the next screen.

const A = COLORS.blue;

const GOALS: { value: Goal; title: string; sub: string; icon: string }[] = [
  { value: 'muscle_gain', title: 'Build muscle', sub: 'Look bigger, fuller', icon: 'dumbbell' },
  { value: 'fat_loss', title: 'Lose fat', sub: 'Keep muscle, drop fat', icon: 'flame' },
  { value: 'strength', title: 'Get stronger', sub: 'Lift heavier', icon: 'trophy' },
  { value: 'maintenance', title: 'Stay fit', sub: 'Feel good, move well', icon: 'heart' },
];

// Task 9: one question, five answers. It takes the place of "Where you train"; equipment is written from it for older readers.
const MODES: { value: TrainMode; title: string; sub: string; icon: string }[] = [
  { value: 'gym', title: 'Gym', sub: 'Machines, barbells, everything', icon: 'dumbbell' },
  { value: 'home', title: 'Home', sub: 'With what you own', icon: 'home' },
  { value: 'calisthenics', title: 'Calisthenics', sub: 'Your body, climb harder moves', icon: 'trending-up' },
  { value: 'yoga', title: 'Yoga and mobility', sub: 'Timed holds and flows', icon: 'flower-2' },
  { value: 'mixed', title: 'Mixed', sub: 'Strength days and mobility days', icon: 'repeat' },
];

const HOME_KIT: { value: string; label: string }[] = [
  { value: 'dumbbells', label: 'Dumbbells' },
  { value: 'bands', label: 'Bands' },
  { value: 'pull_up_bar', label: 'Pull-up bar' },
  { value: 'kettlebell', label: 'Kettlebell' },
  { value: 'bench', label: 'Bench' },
];

type Experience = 'new' | 'mid' | 'long';
const EXPERIENCE: { value: Experience; label: string; months: number }[] = [
  { value: 'new', label: 'New', months: 0 },
  { value: 'mid', label: '6 mo – 2 yrs', months: 12 },
  { value: 'long', label: '2 yrs +', months: 36 },
];
const experienceOf = (months: number): Experience => (months < 6 ? 'new' : months < 24 ? 'mid' : 'long');

type Minutes = '30' | '45' | '60' | '75';
const MINUTES: { value: Minutes; label: string }[] = [
  { value: '30', label: '30 min' },
  { value: '45', label: '45 min' },
  { value: '60', label: '60 min' },
  { value: '75', label: '75 min' },
];

const SEVERITY_TEXT: Record<Severity, { label: string; note: string }> = {
  mild: { label: 'Mild', note: 'A niggle. I train around it.' },
  moderate: { label: 'Moderate', note: 'It hurts under load.' },
  severe: { label: 'Severe', note: 'It hurts day to day.' },
};

// The style of week: stored as the older SplitPreference words, shown with the plain names from the blueprints.
const SPLIT_PREF: Record<Split, SplitPreference> = { FB: 'full_body', UL: 'upper_lower', PPL: 'push_pull_legs', BRO: 'body_part' };
const splitFromPref = (p: unknown): Split | null => (SPLIT_IDS.find((id) => SPLIT_PREF[id] === p) ?? null);

const INTENSITY_OPTIONS: { value: WorkoutIntensity; label: string; note: string }[] = [
  { value: 'easy', label: 'Easy', note: 'Fewer sets, more in reserve. Gentle on a busy or low-energy week.' },
  { value: 'standard', label: 'Standard', note: 'The plan as written.' },
  { value: 'hard', label: 'Hard', note: 'One more set on the main lifts, closer to failure.' },
];

/** "Nearest: 4 days" for a style that has no week for the days picked, else null. */
function styleDaysNote(split: Split, days: number): string | null {
  const have = SPLIT_DAYS[split];
  if (have.includes(days)) return null;
  const nearest = [...have].sort((a, b) => Math.abs(a - days) - Math.abs(b - days) || a - b)[0];
  return `Nearest: ${nearest} days`;
}

const goalFromProfile = (g: string | null | undefined): Goal => (g === 'muscle_gain' || g === 'fat_loss' || g === 'strength' ? g : 'maintenance');

export default function WorkoutSetup() {
  const router = useRouter();
  // Polish step 2: during onboarding the goal and how they train were already asked, so this screen asks the rest.
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>();
  const inOnboarding = onboarding === '1';
  const { userId } = useAppState();
  const { profile, loading, refresh } = useProfile(userId);
  // v2 plan 3 (R49): never a blank screen while the details load.
  const [waitedMs, setWaitedMs] = useState(0);
  useEffect(() => {
    setWaitedMs(0);
    if (!loading) return;
    const t = setTimeout(() => setWaitedMs(SETUP_LOAD_TIMEOUT_MS), SETUP_LOAD_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [loading]);
  const gate = setupGate({ loading, waitedMs });
  const basics = profileBasics(profile);
  const known = hasBasics(basics, ['heightCm', 'weightKg']);

  // Plan 4b: one journey list. A step is done when the profile already knows it or the user answered it; the pencil reopens just that step.
  const [answered, setAnswered] = useState<Set<string>>(new Set());
  const [editingStep, setEditingStep] = useState<string | null>(null);
  const [basicsDirty, setBasicsDirty] = useState(false);
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [goal, setGoal] = useState<Goal>('muscle_gain');
  const [days, setDays] = useState(4);
  const [mode, setMode] = useState<TrainMode>('gym');
  const place = equipmentForMode(mode);
  const [ownedKit, setOwnedKit] = useState<string[]>([]);
  const [months, setMonths] = useState(12);
  const [minutes, setMinutes] = useState<Minutes>('60');
  const [injuries, setInjuries] = useState<Injury[]>([]);
  const [split, setSplit] = useState<Split | null>(null);
  const [intensity, setIntensity] = useState<WorkoutIntensity>('standard');
  const styles = useMemo(() => cleanTrainStyles(profile?.personalization_profile?.workoutDefaults?.styles), [profile]);
  const [sheetPart, setSheetPart] = useState<InjuryPart | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seeded, setSeeded] = useState(false);

  // Start from what the profile already knows; fill once, never overwrite what the user is choosing.
  useEffect(() => {
    if (seeded || loading || !profile) return;
    setSeeded(true);
    setAnswered(knownWorkoutSteps(profile));
    setGoal(goalFromProfile(profile.goal));
    if (profile.equipment) setMode(resolveTrainMode(profile.equipment, profile.personalization_profile?.workoutDefaults?.mode));
    setOwnedKit((profile.personalization_profile as { equipment?: string[] } | null)?.equipment ?? []);
    const m = profile.training_months ?? (profile.experience_level === 'beginner' ? 0 : profile.experience_level === 'advanced' ? 36 : 12);
    setMonths(experienceOf(m) === 'new' ? 0 : experienceOf(m) === 'mid' ? 12 : 36);
    if (profile.session_minutes && [30, 45, 60, 75].includes(profile.session_minutes)) setMinutes(String(profile.session_minutes) as Minutes);
    setInjuries(Array.isArray(profile.injuries) ? profile.injuries : []);
    const stored = profile.personalization_profile?.workoutDefaults?.daysPerWeek;
    setDays(stored ?? Math.min(6, Math.max(2, trainingDaysPerWeek(profile.experience_level, profile.personalization_profile?.workoutDefaults?.activityLevel ?? null, profile.age))));
    const wd = profile.personalization_profile?.workoutDefaults;
    setSplit(splitFromPref(wd?.splitPreference));
    if (wd?.intensity === 'easy' || wd?.intensity === 'hard') setIntensity(wd.intensity);
    if (profile.height) setHeight(String(profile.height));
    if (profile.weight) setWeight(String(profile.weight));
  }, [seeded, loading, profile]);

  const card = useMemo(
    () => planCard({ goal, equipment: place, daysPerWeek: days, trainingMonths: months, sessionMinutes: Number(minutes), injuries, styles, split, intensity, mode }),
    [goal, place, mode, days, months, minutes, injuries, styles, split, intensity]
  );

  const showInputs = (!known && !loading) || basicsDirty;
  const [showBasicsError, setShowBasicsError] = useState(false);
  const basicsError = showInputs ? checkBodyStat('heightCm', parseBodyNumber(height)) ?? checkBodyStat('weightKg', parseBodyNumber(weight)) : null;

  const setSeverity = (part: InjuryPart, severity: Severity | null) => {
    setInjuries((prev) => {
      const rest = prev.filter((i) => i.part !== part);
      return severity ? [...rest, { part, severity }] : rest;
    });
    setSheetPart(null);
  };
  const injuryOf = (part: InjuryPart) => injuries.find((i) => i.part === part);

  const ids = workoutStepIds(inOnboarding, place, true);
  const states = stepStates(ids, answered, editingStep);
  const remaining = ids.filter((i) => !answered.has(i)).length;
  const done = (id: string) => {
    setAnswered((prev) => new Set(prev).add(id));
    setEditingStep(null);
  };

  const submit = async () => {
    if (basicsError) { setShowBasicsError(true); return; }
    if (!userId || saving) return;
    setSaving(true);
    setError(null);
    const ok = await saveWorkoutIntake(userId, {
      height: showInputs ? parseBodyNumber(height) ?? undefined : undefined,
      weight: showInputs ? parseBodyNumber(weight) ?? undefined : undefined,
      goal,
      equipment: place,
      mode,
      ownedEquipment: place === 'home' ? ownedKit : mode === 'calisthenics' ? ownedKit.filter((q) => q === 'pull_up_bar') : undefined,
      daysPerWeek: days,
      trainingMonths: months,
      sessionMinutes: Number(minutes),
      injuries,
      splitPreference: split ? SPLIT_PREF[split] : 'auto',
      intensity,
    });
    setSaving(false);
    if (!ok) {
      setError('Could not save your answers. Check your connection and try again.');
      return;
    }
    router.push({ pathname: '/screens/workout-setup/schedule', params: { planDays: String(card.days), ...(inOnboarding ? { onboarding: '1' } : {}) } });
  };

  const submitRef = useRef(submit);
  submitRef.current = submit;
  const useCb = useCallback(() => { void submitRef.current(); }, []);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 }}>
        <PressScale onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={6}>
          <Surface radius={14} padding={0} style={{ width: 44, height: 44 }}>
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="chevron-left" size={20} color={COLORS.fg} />
            </View>
          </Surface>
        </PressScale>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.fg, fontSize: 20, fontFamily: BG[800] }}>Build your workout plan</Text>
          <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>{inOnboarding ? 'Set up your plan · step 3 of 4 · about a minute' : 'Step 1 of 2 · about 1 minute'}</Text>
        </View>
      </View>

      {gate !== 'ready' ? (
        <View style={{ paddingHorizontal: 20, gap: 12 }}>
          {gate === 'failed' ? (
            <ErrorCard message="Couldn't load your details." onRetry={() => { setWaitedMs(0); refresh(); }} />
          ) : (
            <>
              <Skeleton height={96} borderRadius={18} />
              <Skeleton height={160} borderRadius={18} />
              <Skeleton height={160} borderRadius={18} />
            </>
          )}
        </View>
      ) : (
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
          <JourneyList
            progress={{ done: ids.length - remaining, of: ids.length }}
            onEdit={setEditingStep}
            steps={ids.map((id): JourneyStep => {
              const st = states[id];
              const base = { id, state: st, color: A, editable: true } as const;
              switch (id) {
                case 'basics': {
                  const sum = known && !basicsDirty ? basicsSummary(basics, ['heightCm', 'weightKg']) : height && weight ? `${height} cm · ${weight} kg` : null;
                  return { ...base, title: 'Your height and weight', doneTitle: 'Height and weight', summary: sum, body: (
                    <View style={{ gap: 8 }}>
                      <BasicsInputs initialHeight={height} initialWeight={weight} onChange={(h, w) => { setHeight(h); setWeight(w); setBasicsDirty(true); setShowBasicsError(false); }} />
                      {showBasicsError && basicsError ? <Text accessibilityLiveRegion="polite" style={{ color: COLORS.danger, fontSize: 13, fontFamily: BG[500] }}>{basicsError}</Text> : null}
                      <Button variant="primary" accent={A} accentDeep={COLORS.blueDeep} size="md" onPress={() => { if (basicsDirty || !known ? checkBodyStat('heightCm', parseBodyNumber(height)) ?? checkBodyStat('weightKg', parseBodyNumber(weight)) : null) { setShowBasicsError(true); return; } done('basics'); }}>
                        Continue
                      </Button>
                    </View>
                  ) };
                }
                case 'goal':
                  return { ...base, title: 'Your goal', summary: GOALS.find((g) => g.value === goal)?.title ?? null, body: (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                      {GOALS.map((g) => {
                        const on = goal === g.value;
                        return (
                          <PressScale key={g.value} onPress={() => { setGoal(g.value); done('goal'); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${g.title}. ${g.sub}`} style={{ width: '47.5%' }}>
                            <View style={{ minHeight: 100, borderRadius: 18, borderWidth: 1, borderColor: on ? A : COLORS.border, overflow: 'hidden', padding: 14, gap: 10, backgroundColor: COLORS.card }}>
                              {on ? <LinearGradient pointerEvents="none" colors={['rgba(59,130,246,0.30)', 'rgba(29,78,216,0.10)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
                              <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? 'rgba(255,255,255,0.12)' : 'rgba(59,130,246,0.14)' }}>
                                <Icon name={g.icon} size={17} color={on ? '#fff' : A} />
                              </View>
                              <View>
                                <Text style={{ color: COLORS.fg, fontSize: 15, fontFamily: BG[800] }}>{g.title}</Text>
                                <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>{g.sub}</Text>
                              </View>
                            </View>
                          </PressScale>
                        );
                      })}
                    </View>
                  ) };
                case 'place':
                  return { ...base, title: 'How do you train?', doneTitle: 'Train by', summary: MODES.find((m) => m.value === mode)?.title ?? null, body: (
                    <View style={{ gap: 8 }} accessibilityRole="radiogroup">
                      {MODES.map((m) => {
                        const on = mode === m.value;
                        return (
                          <View key={m.value}>
                            <PressScale onPress={() => { setMode(m.value); done('place'); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${m.title}. ${m.sub}`}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderWidth: 1, borderColor: on ? 'rgba(59,130,246,0.30)' : COLORS.border, backgroundColor: on ? 'rgba(59,130,246,0.14)' : COLORS.card }}>
                                <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? 'rgba(59,130,246,0.25)' : '#1f1f24' }}>
                                  <Icon name={m.icon} size={17} color={on ? '#fff' : A} />
                                </View>
                                <View style={{ flex: 1 }}>
                                  <Text style={{ color: COLORS.fg, fontSize: 15, fontFamily: BG[800] }}>{m.title}</Text>
                                  <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>{m.sub}</Text>
                                </View>
                              </View>
                            </PressScale>
                            {on && m.value === 'calisthenics' ? (
                              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8, marginLeft: 46 }}>
                                <Chip active={ownedKit.includes('pull_up_bar')} accent={A} accentDeep={COLORS.blueDeep} onPress={() => setOwnedKit((prev) => (prev.includes('pull_up_bar') ? prev.filter((x) => x !== 'pull_up_bar') : [...prev, 'pull_up_bar']))}>
                                  I have a pull-up bar
                                </Chip>
                              </View>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  ) };
                case 'equipment':
                  return { ...base, title: 'What do you have at home?', summary: ownedKit.length ? HOME_KIT.filter((k) => ownedKit.includes(k.value)).map((k) => k.label).join(', ') : 'Nothing', body: (
                    <View style={{ gap: 12 }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                        <Chip active={ownedKit.length === 0} accent={A} accentDeep={COLORS.blueDeep} onPress={() => setOwnedKit([])}>Nothing</Chip>
                        {HOME_KIT.map((k) => (
                          <Chip key={k.value} active={ownedKit.includes(k.value)} accent={A} accentDeep={COLORS.blueDeep} onPress={() => setOwnedKit((prev) => (prev.includes(k.value) ? prev.filter((x) => x !== k.value) : [...prev, k.value]))}>
                            {k.label}
                          </Chip>
                        ))}
                      </View>
                      <Button variant="primary" accent={A} accentDeep={COLORS.blueDeep} size="md" onPress={() => done('equipment')}>Continue</Button>
                    </View>
                  ) };
                case 'style':
                  return { ...base, title: 'Training style', summary: split ? SPLIT_LABELS[split] : 'Let CLAWW choose', body: (
                    <View style={{ gap: 8 }} accessibilityRole="radiogroup">
                      {([null, ...SPLIT_IDS] as (Split | null)[]).map((sid) => {
                        const on = split === sid;
                        const title = sid ? SPLIT_LABELS[sid] : 'Let CLAWW choose';
                        const blurb = sid ? SPLIT_BLURBS[sid] : 'Picks the gentlest style that fits your days.';
                        const note = sid ? styleDaysNote(sid, days) : null;
                        return (
                          <PressScale key={sid ?? 'auto'} onPress={() => { setSplit(sid); done('style'); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${title}. ${blurb}${note ? ` ${note}.` : ''}`}>
                            <View style={{ borderRadius: 16, borderWidth: 1, borderColor: on ? A : COLORS.border, overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.card }}>
                              {on ? <LinearGradient pointerEvents="none" colors={['rgba(59,130,246,0.26)', 'rgba(29,78,216,0.08)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={{ color: COLORS.fg, fontSize: 15, fontFamily: BG[800] }}>{title}</Text>
                                <Text style={{ color: COLORS.textMuted, fontSize: 13, lineHeight: 17, fontFamily: BG[400] }}>{blurb}</Text>
                                {note ? <Text style={{ color: COLORS.amber, fontSize: 12, fontFamily: BG[700], marginTop: 2 }}>{note}</Text> : null}
                              </View>
                              {on ? <Icon name="check" size={18} color={A} /> : null}
                            </View>
                          </PressScale>
                        );
                      })}
                    </View>
                  ) };
                case 'days':
                  return { ...base, title: 'Days a week you can train', doneTitle: 'Days a week', summary: `${days} days`, body: (
                    <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="radiogroup">
                      {[2, 3, 4, 5, 6].map((n) => {
                        const on = days === n;
                        return (
                          <Pressable key={n} onPress={() => { setDays(n); done('days'); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${n} days a week`} style={{ flex: 1 }}>
                            <View style={{ height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? A : COLORS.border, backgroundColor: on ? 'rgba(59,130,246,0.22)' : COLORS.card }}>
                              <Text style={{ color: on ? '#fff' : COLORS.textMuted, fontSize: 20, fontVariant: ['tabular-nums'], fontFamily: BG[800] }}>{n}</Text>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) };
                case 'experience':
                  return { ...base, title: 'How long have you trained?', doneTitle: 'Experience', summary: EXPERIENCE.find((e) => e.value === experienceOf(months))?.label ?? null, body: (
                    <Segmented options={EXPERIENCE.map((e) => ({ value: e.value, label: e.label }))} value={experienceOf(months)} onChange={(v) => { setMonths(EXPERIENCE.find((e) => e.value === v)!.months); done('experience'); }} accessibilityLabel="How long you have trained" />
                  ) };
                case 'minutes':
                  return { ...base, title: 'Time per session', summary: `${minutes} min`, body: <Segmented options={MINUTES} value={minutes} onChange={(v) => { setMinutes(v); done('minutes'); }} accessibilityLabel="Time per session" /> };
                case 'hard':
                  return { ...base, title: 'How hard should it feel?', summary: INTENSITY_OPTIONS.find((o) => o.value === intensity)?.label ?? null, body: (
                    <View style={{ gap: 8 }}>
                      <Segmented options={INTENSITY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))} value={intensity} onChange={(v) => { setIntensity(v); done('hard'); }} accessibilityLabel="How hard the sessions feel" />
                      <Text style={{ color: COLORS.textMuted, fontSize: 13, lineHeight: 17, fontFamily: BG[400] }}>{INTENSITY_OPTIONS.find((o) => o.value === intensity)!.note}</Text>
                    </View>
                  ) };
                default:
                  return { ...base, title: 'Anything that hurts?', summary: injuries.length ? injuries.map((i) => INJURY_PARTS.find((p) => p.part === i.part)?.label ?? i.part).join(', ') : 'Nothing', body: (
                    <View style={{ gap: 12 }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                        <Chip active={injuries.length === 0} accent={A} accentDeep={COLORS.blueDeep} onPress={() => { setInjuries([]); done('hurts'); }}>
                          Nothing
                        </Chip>
                        {INJURY_PARTS.map((p) => {
                          const inj = injuryOf(p.part);
                          return (
                            <Chip key={p.part} active={!!inj} accent={A} accentDeep={COLORS.blueDeep} onPress={() => setSheetPart(p.part)}>
                              {inj ? `${p.label} · ${SEVERITY_TEXT[inj.severity].label}` : p.label}
                            </Chip>
                          );
                        })}
                      </View>
                      {injuries.length > 0 ? (
                        <>
                          <Text style={{ color: COLORS.textMuted, fontSize: 13, lineHeight: 17, fontFamily: BG[400] }}>
                            Your plan leaves out movements that load these areas. This isn't medical advice: see a doctor or physiotherapist for anything serious.
                          </Text>
                          <Button variant="primary" accent={A} accentDeep={COLORS.blueDeep} size="md" onPress={() => done('hurts')}>
                            That's all
                          </Button>
                        </>
                      ) : null}
                    </View>
                  ) };
              }
            })}
          />
        </ScrollView>
        <PlanTile
          line={planBarLine(card, Number(minutes))}
          nearest={card.nearest}
          reviewed={card.reviewed}
          remaining={remaining}
          error={error}
          saving={saving}
          disabled={!userId || remaining > 0}
          onUse={useCb}
        />
      </KeyboardAvoidingView>
      )}

      <BottomSheet visible={sheetPart !== null} onClose={() => setSheetPart(null)}>
        {sheetPart ? (
          <View style={{ padding: 20, gap: 12 }}>
            <Text style={{ color: COLORS.fg, fontSize: 20, fontFamily: BG[800] }}>
              {INJURY_PARTS.find((p) => p.part === sheetPart)!.label}: how bad is it?
            </Text>
            {SEVERITIES.map((s) => (
              <PressScale key={s} onPress={() => setSeverity(sheetPart, s)} accessibilityRole="button" accessibilityLabel={`${SEVERITY_TEXT[s].label}. ${SEVERITY_TEXT[s].note}`}>
                <Surface padding={14}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: COLORS.fg, fontSize: 17, fontFamily: BG[800] }}>{SEVERITY_TEXT[s].label}</Text>
                      <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>{SEVERITY_TEXT[s].note}</Text>
                    </View>
                    {injuryOf(sheetPart)?.severity === s ? <Icon name="check" size={18} color={A} /> : null}
                  </View>
                </Surface>
              </PressScale>
            ))}
            {injuryOf(sheetPart)?.severity === 'severe' ? (
              <Text style={{ color: COLORS.textMuted, fontSize: 13, lineHeight: 18, fontFamily: BG[400] }}>{SEEK_HELP_LINE}</Text>
            ) : null}
            {injuryOf(sheetPart) ? (
              <Button variant="secondary" size="md" fullWidth onPress={() => setSeverity(sheetPart, null)}>
                Remove {INJURY_PARTS.find((p) => p.part === sheetPart)!.label.toLowerCase()}
              </Button>
            ) : null}
          </View>
        ) : null}
      </BottomSheet>
    </SafeAreaView>
  );
}



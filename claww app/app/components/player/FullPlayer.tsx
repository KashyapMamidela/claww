import React, { useEffect, useState } from 'react';
import { sessionName } from '../../lib/format';
import { EndWorkoutSheet } from './EndWorkoutSheet';
import { Dimensions, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, Keyframe, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { AREA_COLORS, COLORS, FONT, FONT_HAND, SURFACES, BG, bg } from '../../lib/theme';
import { useWorkoutSession } from '../../lib/workoutSession';
import {
  currentSetIndex,
  exerciseProgress,
  exerciseVolume,
  isExerciseComplete,
  lastFor,
  nextExerciseWithWork,
  repsText,
  rowHint,
  stepValue,
  tickTap,
} from '../../lib/sessionPlan';
import { markSetTap, useRenderCount, useSetLatency } from '../../lib/perf';
import { setDone, warning } from '../../lib/haptics';
import { dialTouching } from '../../lib/dialTouch';
import { useAppState } from '../../lib/appState';
import { effortToRir } from '../../lib/sessionPlan';
import { addPainArea } from '../../lib/data';
import { INJURY_PARTS, type InjuryPart } from '../../lib/engine';
import { useProfile } from '../../lib/profile';
import { Icon } from '../ui/Icon';
import { PressScale } from '../ui/PressScale';
import { Button } from '../ui/Button';
import { BottomSheet } from '../ui/BottomSheet';
import { Stepper } from '../ui/Stepper';
import { TickButton } from '../ui/TickButton';
import { SetDots } from './SetDial';
import { DrumDial } from '../ui/DrumDial';
import { BodyMap, viewsFor } from '../BodyMap';
import { formMuscles } from '../ExerciseGuideSheet';
import { workedLine } from '../../lib/exerciseForm';
import { plainReason } from '../../lib/simpleText';
import { useDisplayMode } from '../../lib/useDisplayMode';
import { SessionIntro } from './SessionIntro';
import { DEFAULT_REST_SECONDS, minutesFor } from '../../lib/planStory';
import { ElapsedClock, KcalText } from './clocks';
import { TargetCard } from './TargetCard';
import { SwapSheet } from './SwapSheet';
import { TimedBlock } from './TimedBlock';
import { doseText } from '../../lib/trainingModes';
import { isTimedModality, targetMinutes, usesDistance } from '../../lib/timedExercise';
import { Chip } from '../ui/Chip';
import { isBarbellLift, targetDiffers, warmupSets } from '../../lib/plateMath';
import { RestSheet } from './RestView';
import { ExerciseGuideSheet } from '../ExerciseGuideSheet';
import { ValuePickerSheet, type PickerKind } from './ValuePickerSheet';
import { setsLabel } from '../../lib/plural';

// The live player, v3 layout (NG PHASE 3.1, screen 07). Ticking the current set's row logs it
// exactly as planned; the bottom sheet's steppers change the current set first, then Done
// logs it. Swipe left to skip an exercise, right to go back (kept from V2 2.3).

const A = COLORS.blue;
/** V2 PHASE 6.3: optional reps-left-in-the-tank chip, saved with the set for the engine. */
const RIR_CHIP_ENABLED = true;
const SWIPE_DISTANCE = 90;
const SWIPE_VELOCITY = 800;
const DEFAULT_KG_STEP = 2.5;

function setText(weight: number, reps: string): string {
  return weight > 0 ? `${weight} kg × ${reps}` : `${reps} reps`;
}

interface PickerTarget {
  kind: PickerKind;
  exIdx: number;
  setIdx: number;
}

export interface FullPlayerProps {
  visible: boolean;
  onMinimize: () => void;
  /** One-line reason for today's numbers, filled by the adaptive engine in V2 PHASE 7. */
  reason?: string | null;
  /** Show the start intro over the player; the clock starts when it ends. */
  intro?: boolean;
  onIntroDone?: () => void;
  /** Vertical offset of the player: 0 is fully open, PLAYER_HIDDEN is out of sight below the screen. Shared with the bar,
   * so dragging the bar up pulls the player up under the finger and dragging the player down hands it back to the bar. */
  y?: SharedValue<number>;
  /** Keep the window mounted while the bar is being dragged up, before the player counts as open. */
  peek?: boolean;
}

export const PLAYER_HIDDEN = Dimensions.get('window').height + 120;
const OPEN_SPRING = { duration: 340, dampingRatio: 1 } as const;
const CLOSE_MS = 240;
const CLOSE_DISTANCE = 130;
const CLOSE_VELOCITY = 800;

/** 150 → "2:30", 45 → "45 s". */
function restText(sec: number): string {
  return sec >= 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : `${sec} s`;
}

// Set done: the next set's numbers rise 8 pt into place as they fade in (180 ms, strong ease-out), so logging a set
// visibly moves you on. The tick and the light haptic come from the Done path.
const SET_IN = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 8 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: Easing.bezier(0.23, 1, 0.32, 1) },
}).duration(180);

export function FullPlayer({ visible, onMinimize, reason, intro = false, onIntroDone, y: yProp, peek = false }: FullPlayerProps) {
  useRenderCount('FullPlayer');
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { userId } = useAppState();
  const { profile } = useProfile(userId);
  const simple = useDisplayMode().mode === 'simple';
  const {
    status,
    workout,
    dayIndex,
    exerciseIndex,
    setIndex,
    plan,
    lastTime,
    forms,
    lastTimeLoaded,
    clock,
    isPaused,
    togglePause,
    updateSetRow,
    logSet,
    skipExercise,
    goToExercise,
    previousExercise,
    endSession,
    prescriptionFor,
    restSecondsForExercise,
    swapExercise,
    modalityFor,
    logTimedExercise,
  } = useWorkoutSession();
  useSetLatency(`${exerciseIndex}:${setIndex}`);

  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [guideName, setGuideName] = useState<string | null>(null);
  const [swapOpen, setSwapOpen] = useState(false);
  // v2 plan 4: "Something hurts": pick the area first, then the swap sheet shows only exercises that spare it.
  const [hurtPickOpen, setHurtPickOpen] = useState(false);
  const [hurtPart, setHurtPart] = useState<InjuryPart | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [rir, setRir] = useState<number | null>(null);
  // While a finger is on the exercise deck the exercise area does not scroll, so a swipe on the deck is never a scroll.
  // A weighted lift with no weight set asks once before it logs 0 kg (a set at 0 kg tracks nothing and stalls progress).
  const [zeroAsked, setZeroAsked] = useState<string | null>(null);
  // Warm-up ticks are only a reminder for the lifter: they are never logged as work sets.
  const [warmDone, setWarmDone] = useState<Record<string, boolean[]>>({});
  const translateX = useSharedValue(0);

  // The window opens and closes by moving one shared value, so the same motion serves the bar's drag, a tap and a
  // swipe down on the header. It stays mounted until the slide down has finished, then goes.
  const ownY = useSharedValue(PLAYER_HIDDEN);
  const y = yProp ?? ownY;
  const [mounted, setMounted] = useState(visible);
  useEffect(() => {
    if (visible) {
      setMounted(true);
      y.set(reduced ? 0 : withSpring(0, OPEN_SPRING));
      return;
    }
    y.set(reduced ? PLAYER_HIDDEN : withTiming(PLAYER_HIDDEN, { duration: CLOSE_MS }));
    const t = setTimeout(() => setMounted(false), CLOSE_MS + 60);
    return () => clearTimeout(t);
  }, [visible, reduced, y]);
  const showWindow = mounted || peek;
  const playerStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  // Swipe down on the header to put the player away; it follows the finger and a flick is enough.
  const dragDown = Gesture.Pan()
    .activeOffsetY(12)
    .failOffsetX([-24, 24])
    .onUpdate((e) => {
      y.set(Math.max(0, e.translationY));
    })
    .onEnd((e) => {
      if (e.translationY > CLOSE_DISTANCE || e.velocityY > CLOSE_VELOCITY) {
        y.set(withTiming(PLAYER_HIDDEN, { duration: CLOSE_MS }));
        scheduleOnRN(onMinimize);
      } else {
        y.set(withSpring(0, { duration: 340, dampingRatio: 0.8, velocity: e.velocityY }));
      }
    });

  const onSwipeLeft = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    skipExercise();
  };
  const onSwipeRight = () => {
    if (exerciseIndex === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    previousExercise();
  };

  const swipe = Gesture.Pan()
    .activeOffsetX([-24, 24])
    .failOffsetY([-14, 14])
    .onUpdate((e) => {
      if (!reduced && !dialTouching.get()) translateX.set(e.translationX * 0.55);
    })
    .onEnd((e) => {
      if (dialTouching.get()) {
        translateX.set(withSpring(0, { duration: 300, dampingRatio: 1 }));
        return;
      }
      if (e.translationX < -SWIPE_DISTANCE || e.velocityX < -SWIPE_VELOCITY) scheduleOnRN(onSwipeLeft);
      else if (e.translationX > SWIPE_DISTANCE || e.velocityX > SWIPE_VELOCITY) scheduleOnRN(onSwipeRight);
      translateX.set(withSpring(0, { duration: 400, dampingRatio: 0.8, velocity: e.velocityX }));
    });

  const contentStyle = useAnimatedStyle(() => ({ transform: [{ translateX: translateX.get() }] }));

  const today = workout?.plan.days[dayIndex];
  const exercises = today?.exercises ?? [];
  const exercise = exercises[exerciseIndex];
  const state = plan[exerciseIndex];
  if (!workout || !today || !exercise || !state) return null;

  const rx = prescriptionFor(exercise.name);
  const repMin = rx?.repMin ?? null;
  const repMax = rx?.repMax ?? null;
  const kgStep = rx?.incrementKg && rx.incrementKg > 0 ? rx.incrementKg : DEFAULT_KG_STEP;
  const muscle = forms[exercise.name]?.primaryMuscle ?? null;
  const plannedReps = exercise.doseType === 'seconds' ? `${exercise.reps} s` : repsText(exercise.reps, repMin, repMax);
  // NG PHASE 3.6: cardio, yoga and mobility are done against a clock, not in sets of reps.
  const modality = modalityFor(exercise.name);
  const timed = isTimedModality(modality);
  const timedTarget = timed ? targetMinutes(modality, exercise.sets, exercise.reps) : 0;
  const metaLine = timed
    ? [muscle, `${timedTarget} min`, modality === 'cardio' ? 'cardio' : modality].filter(Boolean).join(' · ')
    : [muscle ? muscle.charAt(0).toUpperCase() + muscle.slice(1) : null, simple ? setsLabel(state.rows.length) : `${state.rows.length} × ${plannedReps}`, simple ? null : `${restText(restSecondsForExercise(exercise.name))} rest`].filter(Boolean).join(' · ');
  const formNow = forms[exercise.name];
  const workedText = workedLine(formNow);
  const figure = formNow ? formMuscles(formNow) : [];
  const barbell = isBarbellLift(exercise.name);
  const barKg = profile?.bar_weight_kg && profile.bar_weight_kg > 0 ? profile.bar_weight_kg : 20;
  const markShown = !!rx && targetDiffers(rx.planWeightKg, rx.todayWeightKg);
  // The pen mark carries the engine's reason; without a mark, the reason stays as a line under the meta.
  const rawReason = markShown ? null : reason || rx?.reason || (simple && !timed ? 'Same as last time' : null);
  const reasonLine = rawReason && simple ? plainReason(rawReason) : rawReason;
  const workDoneAny = state.rows.some((r) => r.done);
  const firstWorkKg = state.rows[0]?.weight ?? 0;
  const warmups = rx?.role === 'main' && !workDoneAny && !state.skipped ? warmupSets(firstWorkKg, barbell ? barKg : 0) : [];
  const warmTicks = warmDone[exercise.name] ?? [];

  // The start briefing: today in three numbers (sets include every row, minutes are work at about 40 s a set plus the rests).
  const introStats = {
    exercises: exercises.length,
    sets: plan.reduce((n, ex) => n + ex.rows.length, 0),
    // v2 plan 3b: the same formula as Home and Train (it used to leave out the 5 minute warm-up, so it read 43 where Train read 48).
    minutes: Math.max(1, minutesFor(plan.map((ex, i) => ({ sets: ex.rows.length, restSec: exercises[i] ? restSecondsForExercise(exercises[i].name) : DEFAULT_REST_SECONDS })))),
  };

  const currentRow = setIndex >= 0 ? state.rows[setIndex] : null;
  const exerciseDone = isExerciseComplete(state);
  const upNextIdx = nextExerciseWithWork(plan, exerciseIndex);
  const upNext = upNextIdx >= 0 && upNextIdx !== exerciseIndex ? exercises[upNextIdx] : null;
  const upNextRow = upNextIdx >= 0 ? plan[upNextIdx]?.rows[Math.max(0, currentSetIndex(plan[upNextIdx]))] : null;
  const showKgStepper = !!currentRow && (currentRow.weight > 0 || currentRow.prescribedWeight > 0 || (rx?.incrementKg ?? 0) > 0);
  const lastSet = currentRow ? lastFor(lastTime, exercise.name, setIndex) : null;
  // The first press on + from 0 kg jumps to something real: last time's weight, the empty bar, or a light start.
  const firstKg = lastSet && lastSet.weight > 0 ? lastSet.weight : barbell ? barKg : Math.max(kgStep, 5);
  const stepWeight = (dir: 1 | -1) => updateSetRow(exerciseIndex, setIndex, (row) => ({ weight: row.weight <= 0 && dir > 0 ? firstKg : stepValue(row.weight, dir, kgStep) }));
  const stepReps = (dir: 1 | -1) => updateSetRow(exerciseIndex, setIndex, (row) => ({ reps: stepValue(row.reps, dir, 1, 1) }));
  const lastDiffers = !!lastSet && !!currentRow && (lastSet.weight !== currentRow.weight || lastSet.reps !== currentRow.reps);

  const zeroKey = `${exerciseIndex}:${setIndex}`;
  const needsWeight = showKgStepper && !!currentRow && currentRow.weight <= 0;
  const askingZero = needsWeight && zeroAsked === zeroKey;
  const logCurrent = () => {
    if (!currentRow) return;
    if (needsWeight && zeroAsked !== zeroKey) {
      setZeroAsked(zeroKey);
      warning();
      return;
    }
    markSetTap();
    setDone();
    logSet(undefined, undefined, rir);
    setRir(null);
  };

  // Screen 07: a tick logs that row exactly as planned, current row only (lib/sessionPlan.ts tickTap).
  const onTick = (s: number) => {
    if (tickTap(plan, exerciseIndex, s) !== 'log') return;
    logCurrent();
  };

  const pickerRow = picker ? plan[picker.exIdx]?.rows[picker.setIdx] : null;
  const pickerLast = picker ? lastFor(lastTime, exercises[picker.exIdx]?.name ?? '', picker.setIdx) : null;

  return (
    <Modal visible={showWindow} transparent animationType="none" onRequestClose={onMinimize} statusBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1 }}>
      <Animated.View style={[{ flex: 1, backgroundColor: COLORS.bg }, playerStyle]}>
        <View style={{ flex: 1, paddingTop: insets.top + 6 }}>
          <GestureDetector gesture={dragDown}>
          <View collapsable={false}>
          {/* Header: close, session, exercise n of N with the elapsed clock, kcal, and the exercise list */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10 }}>
            <PressScale onPress={onMinimize} accessibilityRole="button" accessibilityLabel="Close the player (the workout keeps running)">
              <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="x" size={22} color={COLORS.fgGray} strokeWidth={2} />
              </View>
            </PressScale>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ color: COLORS.fg, fontSize: 17, fontFamily: BG[800] }}>
                {sessionName(today.focus) || today.day}
              </Text>
              <View style={{ flexDirection: 'row' }}>
                <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>
                  Exercise {exerciseIndex + 1} of {exercises.length} ·{' '}
                </Text>
                {clock && !isPaused ? (
                  <ElapsedClock clock={clock} style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400], fontVariant: ['tabular-nums'] }} />
                ) : (
                  <Text style={{ color: COLORS.amber, fontSize: 13, fontFamily: BG[700] }}>Paused</Text>
                )}
              </View>
            </View>
            <PressScale onPress={() => setListOpen(true)} accessibilityRole="button" accessibilityLabel="All exercises, pause or end the workout">
              <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="layout-grid" size={19} color={COLORS.fgGray} />
              </View>
            </PressScale>
          </View>

          {/* Segmented progress, one segment per exercise */}
          <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 16, marginTop: 8 }} accessibilityLabel={`Exercise ${exerciseIndex + 1} of ${exercises.length}`}>
            {exercises.map((ex, i) => (
              <View key={`${ex.name}-${i}`} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.10)', overflow: 'hidden' }}>
                <View style={{ width: `${Math.round(exerciseProgress(plan[i]) * 100)}%`, height: '100%', backgroundColor: A }} />
              </View>
            ))}
          </View>
          </View>
          </GestureDetector>

          {/* NG PHASE 3.2: rest no longer replaces the screen; the rows stay and the sheet shows the rest. */}
          <>
              <GestureDetector gesture={swipe}>
                <Animated.View style={[{ flex: 1 }, contentStyle]}>
                  <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24, gap: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: COLORS.fg, fontSize: 28, fontVariant: ['tabular-nums'], letterSpacing: -0.6, lineHeight: 32, fontFamily: BG[800] }}>{exercise.name}</Text>
                        <Text style={{ color: COLORS.textMuted, fontSize: 13, marginTop: 4, fontFamily: BG[400] }}>{metaLine}</Text>
                        {workedText ? <Text style={{ color: COLORS.textMuted, fontSize: 13, marginTop: 2, fontFamily: BG[400] }}>{workedText}</Text> : null}
                        {reasonLine ? <Text style={{ color: COLORS.fg, fontSize: 20, lineHeight: 24, marginTop: 6, fontFamily: FONT_HAND, fontWeight: '700' }}>{reasonLine}</Text> : null}
                      </View>
                      {figure.length > 0 && !timed ? (
                        <View style={{ width: 46, height: 58, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                          <BodyMap muscles={figure} height={58} views={viewsFor(figure.map((m) => m.muscle))} />
                        </View>
                      ) : null}
                      {/* Premium X5: How to, Swap and editing the numbers sit behind one button so the screen has one job. */}
                      <PressScale onPress={() => setMoreOpen(true)} accessibilityRole="button" accessibilityLabel="More for this exercise: how to, swap, change numbers" hitSlop={4}>
                        <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.07)' }}>
                          <Icon name="more-horizontal" size={20} color={COLORS.fgGray} />
                        </View>
                      </PressScale>
                    </View>

                    {timed ? (
                      state.rows.every((r) => r.done) ? null : (
                        <TimedBlock
                          key={`${exerciseIndex}-${exercise.name}`}
                          exerciseName={exercise.name}
                          targetMinutes={timedTarget}
                          withDistance={usesDistance(exercise.name)}
                          doseLabel={exercise.doseType === 'seconds' ? doseText(exercise, exercise.sets, exercise.seconds ?? exercise.reps, exercise.seconds ?? exercise.reps) : undefined}
                          onDone={(input) => logTimedExercise(exerciseIndex, input)}
                        />
                      )
                    ) : (
                      <>
                    {currentRow || markShown ? (
                      <TargetCard
                        currentKg={currentRow?.weight ?? firstWorkKg}
                        planKg={rx?.planWeightKg ?? null}
                        todayKg={rx?.todayWeightKg ?? null}
                        note={rx?.pill ?? ''}
                        reason={reason || rx?.reason || ''}
                        barKg={barKg}
                        barbell={barbell}
                        onUsePlan={() => {
                          if (rx?.planWeightKg && setIndex >= 0) updateSetRow(exerciseIndex, setIndex, { weight: rx.planWeightKg });
                        }}
                      />
                    ) : null}


                    {/* One thumb zone: the set's two numbers are the controls, one dot per set above them. */}
                    {warmups.length > 0 ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        {warmups.map((w, i) => {
                          const done = !!warmTicks[i];
                          return (
                            <Pressable
                              key={`warm-${i}`}
                              onPress={() => setWarmDone((m) => ({ ...m, [exercise.name]: Object.assign([...(m[exercise.name] ?? [])], { [i]: true }) }))}
                              accessibilityRole="button"
                              accessibilityLabel={done ? `Warm-up ${i + 1} done` : `Mark warm-up ${i + 1} done, ${setText(w.weight, `${w.reps}`)}. Not logged as a work set`}
                              style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: done ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.08)', opacity: done ? 0.55 : 1 }}
                            >
                              {done ? <Icon name="check" size={13} color={COLORS.green} strokeWidth={3} /> : null}
                              <Text style={{ color: COLORS.fgGray, fontSize: 13, fontVariant: ['tabular-nums'], fontFamily: BG[700] }}>Warm-up {setText(w.weight, `${w.reps}`)}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}
                      </>
                    )}

                    {/* The session as a deck: this exercise in front, the ones to come behind it. Swipe up to skip to the next
                        one, down to go back; the same as the swipe sideways, with the stack to show where you are. */}
                    {exercises.length > 1 ? (
                      <View style={{ marginTop: 6, gap: 8 }}>
                        <Text style={{ color: COLORS.textMuted, fontSize: 11, letterSpacing: 0.8, fontFamily: BG[700] }}>THE SESSION</Text>
                        {exercises.map((ex, i) => {
                          const st = plan[i];
                          const done = st ? st.rows.filter((r) => r.done).length : 0;
                          const total = st ? st.rows.length : 0;
                          const front = i === exerciseIndex;
                          return (
                            <Pressable key={`${ex.name}-${i}`} onPress={() => goToExercise(i)} accessibilityRole="button" accessibilityLabel={`${ex.name}, ${done} of ${total} sets`} style={{ minHeight: 56, borderRadius: 16, borderWidth: 1, borderColor: front ? 'rgba(59,130,246,0.45)' : COLORS.border, backgroundColor: '#15151A', paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: front ? 1 : 0.85 }}>
                              <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(59,130,246,0.16)' }}>
                                <Text style={{ color: A, fontSize: 14, fontFamily: BG[800] }}>{i + 1}</Text>
                              </View>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text numberOfLines={1} style={{ color: COLORS.fg, fontSize: 15, fontFamily: BG[800] }}>{ex.name}</Text>
                                <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>{front ? 'Now · ' : ''}{done} of {total} sets</Text>
                              </View>
                              {done === total && total > 0 ? <Icon name="check" size={16} color={COLORS.green} strokeWidth={3} /> : null}
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}
                  </ScrollView>
                  {/* Content that scrolls under the dial fades out instead of being cut in a hard line. */}
                  <LinearGradient pointerEvents="none" colors={['rgba(5,5,5,0)', COLORS.bg]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 28 }} />
                </Animated.View>
              </GestureDetector>

              {/* The dial lives outside the swiped area and above the Done bar, so a ruler can never also change exercise and never moves. */}
              {!timed ? (
                <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
                    {currentRow ? (
                      <Animated.View key={`${exerciseIndex}-${setIndex}`} entering={reduced ? undefined : SET_IN} style={{ gap: 14 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <SetDots
                            rows={state.rows}
                            current={setIndex}
                            onPick={(i) => setPicker({ kind: state.rows[i].weight > 0 ? 'kg' : 'reps', exIdx: exerciseIndex, setIdx: i })}
                          />
                          <Text style={{ color: COLORS.textMuted, fontSize: 15, fontFamily: BG[700] }}>
                            {`Set ${setIndex + 1} of ${state.rows.length}`}
                            {rowHint(currentRow, true, simple ? null : repMax) ? ` \u00b7 ${rowHint(currentRow, true, simple ? null : repMax)}` : ''}
                          </Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                          {showKgStepper ? (
                            <DrumDial label="kg" noun="Weight" unit="kilograms" value={currentRow.weight} min={0} max={300} step={kgStep} plan={currentRow.prescribedWeight > 0 ? currentRow.prescribedWeight : null} onChange={(v) => updateSetRow(exerciseIndex, setIndex, { weight: v })} />
                          ) : null}
                          <DrumDial
                            label={exercise.doseType === 'seconds' ? 'sec' : 'reps'}
                            noun={exercise.doseType === 'seconds' ? 'Hold time' : 'Reps'}
                            unit={exercise.doseType === 'seconds' ? 'seconds' : 'reps'}
                            value={currentRow.reps}
                            min={exercise.doseType === 'seconds' ? 5 : 1}
                            max={exercise.doseType === 'seconds' ? 300 : 40}
                            step={exercise.doseType === 'seconds' ? 5 : 1}
                            plan={exercise.reps}
                            onChange={(v) => updateSetRow(exerciseIndex, setIndex, { reps: Math.round(v) })}
                          />
                        </View>
                        {lastSet ? (
                          <PressScale
                            disabled={!lastDiffers}
                            onPress={() => updateSetRow(exerciseIndex, setIndex, { weight: lastSet.weight, reps: lastSet.reps })}
                            accessibilityRole="button"
                            accessibilityLabel={`Last time ${setText(lastSet.weight, `${lastSet.reps}`)}${lastDiffers ? '. Use it' : ''}`}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
                              <Icon name="clock" size={15} color={COLORS.textMuted} />
                              <Text style={{ color: COLORS.textMuted, fontSize: 15, fontFamily: BG[500] }}>
                                Last time <Text style={{ color: COLORS.fgGray, fontFamily: BG[700], fontVariant: ['tabular-nums'] }}>{setText(lastSet.weight, `${lastSet.reps}`)}</Text>
                              </Text>
                              {lastDiffers ? <Text style={{ color: A, fontSize: 15, fontFamily: BG[800] }}>Use</Text> : null}
                            </View>
                          </PressScale>
                        ) : null}
                        {RIR_CHIP_ENABLED && !simple ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[500], flexShrink: 1 }}>How did it feel?</Text>
                            {(['easy', 'good', 'hard'] as const).map((v) => (
                              <PressScale
                                key={v}
                                onPress={() => {
                                  Haptics.selectionAsync().catch(() => {});
                                  setRir((cur) => (cur === effortToRir(v) ? null : effortToRir(v)));
                                }}
                                accessibilityRole="button"
                                accessibilityLabel={`${v}, effort for this set`}
                                accessibilityState={{ selected: rir === effortToRir(v) }}
                              >
                                <View style={{ minWidth: 64, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: rir === effortToRir(v) ? A : 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' }}>
                                  <Text style={{ color: COLORS.fg, fontSize: 15, fontFamily: BG[700] }}>{v === 'easy' ? 'Easy' : v === 'good' ? 'Good' : 'Hard'}</Text>
                                </View>
                              </PressScale>
                            ))}
                          </View>
                        ) : null}
                      </Animated.View>
                    ) : (
                      <View style={{ alignItems: 'flex-start', paddingVertical: 4 }}>
                        <SetDots rows={state.rows} current={-1} onPick={(i) => setPicker({ kind: state.rows[i].weight > 0 ? 'kg' : 'reps', exIdx: exerciseIndex, setIdx: i })} />
                      </View>
                    )}
                </View>
              ) : null}

              {/* Bottom sheet: the current set's steppers and Done, or "Exercise done" with Next */}
              {timed && !exerciseDone ? null : (
              <LinearGradient
                colors={[SURFACES.sheetTop, SURFACES.sheetBottom]}
                style={{
                  borderTopLeftRadius: 26,
                  borderTopRightRadius: 26,
                  borderTopWidth: 1,
                  borderColor: COLORS.border,
                  paddingHorizontal: 16,
                  paddingTop: 10,
                  paddingBottom: Math.max(insets.bottom, 16) + 4,
                  gap: 12,
                  boxShadow: '0px -10px 30px rgba(0,0,0,0.45)',
                }}
              >
                <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)' }} />
                {status === 'resting' ? (
                  <RestSheet />
                ) : currentRow ? (
                  <Button size="lg" fullWidth accent={A} accentDeep={COLORS.blueDeep} onPress={logCurrent} icon={<Icon name="check" size={18} color="#fff" strokeWidth={3} />}>
                    {askingZero ? 'No weight set \u00b7 tap to log anyway' : `Done \u00b7 set ${setIndex + 1}`}
                  </Button>
                ) : exerciseDone ? (
                  <>
                    <Text style={{ color: COLORS.fg, fontSize: 15, fontFamily: BG[800] }}>
                      Exercise done
                      <Text style={{ color: COLORS.textMuted, fontWeight: '600' }}>
                        {exerciseVolume(state) > 0 ? ` · ${exerciseVolume(state).toLocaleString('en-IN')} kg volume` : ` · ${setsLabel(state.rows.length)}`}
                      </Text>
                    </Text>
                    {upNext ? (
                      <Button size="lg" fullWidth accent={A} accentDeep={COLORS.blueDeep} onPress={() => goToExercise(upNextIdx)} icon={<Icon name="chevron-right" size={18} color="#fff" strokeWidth={2.6} />}>
                        {`Next · ${upNext.name}`}
                      </Button>
                    ) : null}
                  </>
                ) : null}
              </LinearGradient>
              )}
          </>
        </View>

        {picker && pickerRow ? (
          <ValuePickerSheet
            kind={picker.kind}
            title={`${picker.kind === 'kg' ? 'Weight' : 'Reps'} · set ${picker.setIdx + 1}`}
            value={picker.kind === 'kg' ? pickerRow.weight : pickerRow.reps}
            prescribed={picker.kind === 'kg' ? pickerRow.prescribedWeight : exercises[picker.exIdx]?.reps ?? pickerRow.reps}
            last={pickerLast ? (picker.kind === 'kg' ? pickerLast.weight : pickerLast.reps) : null}
            onPick={(v) => {
              updateSetRow(picker.exIdx, picker.setIdx, picker.kind === 'kg' ? { weight: v } : { reps: Math.round(v) });
              setPicker(null);
            }}
            onClose={() => setPicker(null)}
          />
        ) : null}

        <BottomSheet visible={moreOpen} onClose={() => setMoreOpen(false)} maxHeightFraction={0.5}>
          <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 8 }}>
            <Text style={{ color: COLORS.fg, fontSize: 22, fontFamily: BG[800], marginBottom: 6 }} numberOfLines={1}>{exercise.name}</Text>
            {forms[exercise.name] ? (
              <Button variant="secondary" size="lg" fullWidth accent={A} icon={<Icon name="play" size={14} color={A} />} onPress={() => { setMoreOpen(false); setGuideName(exercise.name); }}>
                How to do it
              </Button>
            ) : null}
            {!timed && !workDoneAny && !state.skipped ? (
              <Button variant="secondary" size="lg" fullWidth accent={A} icon={<Icon name="repeat" size={15} color={A} />} onPress={() => { setMoreOpen(false); setSwapOpen(true); }}>
                Swap, equipment taken
              </Button>
            ) : null}
            {!timed && !workDoneAny && !state.skipped ? (
              <Button variant="secondary" size="lg" fullWidth accent={A} icon={<Icon name="alert-triangle" size={15} color={A} />} onPress={() => { setMoreOpen(false); setHurtPickOpen(true); }}>
                Something hurts
              </Button>
            ) : null}
            {currentRow ? (
              <Button variant="secondary" size="lg" fullWidth accent={A} icon={<Icon name="pencil" size={15} color={A} />} onPress={() => { setMoreOpen(false); setPicker({ kind: currentRow.weight > 0 ? 'kg' : 'reps', exIdx: exerciseIndex, setIdx: setIndex }); }}>
                Change the numbers
              </Button>
            ) : null}
            {/* Skipping was only possible by swiping left, which nobody finds. Swipe right or the list brings it back. */}
            {!state.skipped && currentRow ? (
              <Button variant="ghost" size="lg" fullWidth icon={<Icon name="skip-forward" size={15} color={COLORS.textMuted} />} onPress={() => { setMoreOpen(false); onSwipeLeft(); }}>
                Skip this exercise
              </Button>
            ) : null}
          </View>
        </BottomSheet>
        <BottomSheet visible={hurtPickOpen} onClose={() => setHurtPickOpen(false)} maxHeightFraction={0.8}>
          <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 8 }}>
            <Text style={{ color: COLORS.fg, fontSize: 22, fontFamily: BG[800] }}>What hurts?</Text>
            <Text style={{ color: COLORS.textMuted, fontSize: 14, lineHeight: 19, fontFamily: BG[400], marginBottom: 4 }}>We'll swap this exercise for one that spares it.</Text>
            {INJURY_PARTS.map((p) => (
              <Button
                key={p.part}
                variant="secondary"
                size="lg"
                fullWidth
                accent={A}
                onPress={() => {
                  setHurtPickOpen(false);
                  if (userId) addPainArea(userId, p.part).catch(() => {});
                  setHurtPart(p.part);
                  setSwapOpen(true);
                }}
              >
                {p.label}
              </Button>
            ))}
            <Button variant="ghost" size="lg" fullWidth onPress={() => setHurtPickOpen(false)}>
              Cancel
            </Button>
          </View>
        </BottomSheet>
        <SwapSheet
          avoidPart={hurtPart}
          onSkip={() => { setSwapOpen(false); setHurtPart(null); onSwipeLeft(); }}
          visible={swapOpen}
          exerciseName={exercise.name}
          todayNames={exercises.map((x) => x.name)}
          onClose={() => { setSwapOpen(false); setHurtPart(null); }}
          onPick={(entry) => {
            setSwapOpen(false);
            setHurtPart(null);
            setWarmDone((m) => {
              const { [exercise.name]: _dropped, ...rest } = m;
              return rest;
            });
            swapExercise(exerciseIndex, entry);
          }}
        />

        {guideName && forms[guideName] ? <ExerciseGuideSheet name={guideName} form={forms[guideName]} onClose={() => setGuideName(null)} /> : null}

        {listOpen ? (
          <Modal visible transparent animationType="fade" onRequestClose={() => setListOpen(false)} statusBarTranslucent>
            <Pressable onPress={() => setListOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
              <Pressable onPress={() => {}} style={{ backgroundColor: COLORS.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28, gap: 8, maxHeight: '80%' }}>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
                  <View style={{ flex: 1 }}>
                    <Button
                      variant="secondary"
                      size="md"
                      fullWidth
                      accent={COLORS.amber}
                      onPress={() => {
                        togglePause();
                        setListOpen(false);
                      }}
                      icon={<Icon name={isPaused ? 'play' : 'pause'} size={16} color={COLORS.amber} />}
                    >
                      {isPaused ? 'Resume' : 'Pause'}
                    </Button>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      variant="ghost"
                      size="md"
                      fullWidth
                      onPress={() => {
                        setListOpen(false);
                        setEndOpen(true);
                      }}
                      icon={<Icon name="x" size={16} color={COLORS.fgGray} />}
                    >
                      End workout
                    </Button>
                  </View>
                </View>
                <Text style={{ color: COLORS.fg, fontSize: 15, marginBottom: 4, fontFamily: BG[800] }}>Exercises</Text>
                <ScrollView contentContainerStyle={{ gap: 6 }}>
                  {exercises.map((ex, i) => {
                    const st = plan[i];
                    const done = st ? isExerciseComplete(st) : false;
                    const logged = st ? st.rows.filter((r) => r.done).length : 0;
                    return (
                      <PressScale
                        key={`${ex.name}-${i}`}
                        onPress={() => {
                          goToExercise(i);
                          setListOpen(false);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`${ex.name}, ${st?.skipped ? 'skipped' : `${logged} of ${st?.rows.length ?? ex.sets} sets`}`}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, borderRadius: 12, backgroundColor: i === exerciseIndex ? 'rgba(59,130,246,0.14)' : 'rgba(255,255,255,0.04)' }}>
                          <Icon name={done ? 'check-circle-2' : st?.skipped ? 'skip-forward' : 'circle'} size={18} color={done ? COLORS.green : st?.skipped ? '#71717A' : '#A1A1AA'} />
                          <Text numberOfLines={1} style={{ flex: 1, color: COLORS.fg, fontSize: 15, fontFamily: BG[700] }}>
                            {ex.name}
                          </Text>
                          <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>{st?.skipped ? 'Skipped' : `${logged}/${st?.rows.length ?? ex.sets}`}</Text>
                        </View>
                      </PressScale>
                    );
                  })}
                </ScrollView>
              </Pressable>
            </Pressable>
          </Modal>
        ) : null}
        {intro ? (
          <SessionIntro
            title={sessionName(today.focus) || today.day}
            focus={today.focus}
            muscles={exercises.map((e) => forms[e.name]?.primaryMuscle)}
            stats={introStats}
            ready={lastTimeLoaded}
            onDone={() => onIntroDone?.()}
          />
        ) : null}
      </Animated.View>
      </GestureHandlerRootView>
      <EndWorkoutSheet visible={endOpen} onClose={() => setEndOpen(false)} />
    </Modal>
  );
}

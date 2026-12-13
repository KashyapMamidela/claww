import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { cancelAnimation, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { COLORS, BG } from '../../lib/theme';
import { dialGrab, dialTick } from '../../lib/haptics';
import { dialTouching } from '../../lib/dialTouch';
import { crossesPlan, fromIndex, PX_PER_STEP, pxToSteps, settleIndex, tapIndex, toIndex } from '../../lib/drumDial';

// Task 10: the drum dial for kg and reps (mockup docs/mockups/simple-detailed.html). The label, the big number and
// a recessed slot holding a ribbed drum. The drum follows the finger 1:1 on the UI thread; every 18 px is one step with
// a tick; a flick adds at most 4 steps and settles on a whole one; a tap on the left or right half is one step.
// The session hears about the value once per gesture (the player re-renders in full on every change, which is slow).

const RIB = 9;
const RIB_COUNT = 40;
const SETTLE = { duration: 300, dampingRatio: 1, overshootClamping: true } as const;

export interface DrumDialProps {
  /** Small label above the number ("kg", "reps", "sec"). */
  label: string;
  /** What screen readers call it: "Weight" with unit "kilograms". */
  noun: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  /** Value change per step: 2.5, the exercise's load increment, or 1. */
  step: number;
  /** The plan's prescribed value: rolling onto or past it gives a stronger tick. */
  plan?: number | null;
  onChange: (v: number) => void;
}

export function DrumDial({ label, noun, unit, value, min, max, step, plan, onChange }: DrumDialProps) {
  const reduced = useReducedMotion();
  const minIdx = toIndex(min, step, min, max);
  const maxIdx = toIndex(max, step, min, max);
  const planIdx = plan === null || plan === undefined ? null : toIndex(plan, step, min, max);
  const idx0 = toIndex(value, step, min, max);

  const pos = useSharedValue(idx0); // continuous position in steps
  const startPos = useSharedValue(idx0);
  const lastIdx = useSharedValue(idx0);
  const width = useSharedValue(0);
  const dragging = useSharedValue(false);
  const touching = useSharedValue(0);
  const lift = useSharedValue(0);
  const [live, setLive] = useState(idx0); // the number shown follows the drum at once
  const liveRef = useRef(idx0);
  const emitted = useRef(idx0);

  // The value moved from outside (the wheel, "Last time"): follow it. Our own echoes are ignored.
  useEffect(() => {
    const i = toIndex(value, step, min, max);
    if (i === emitted.current || dragging.get()) return;
    emitted.current = i;
    liveRef.current = i;
    lastIdx.set(i);
    setLive(i);
    pos.set(withTiming(i, { duration: 220 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, step, min, max]);

  const tick = (i: number) => {
    dialTick(crossesPlan(liveRef.current, i, planIdx));
    liveRef.current = i;
    setLive(i);
  };
  const settle = (i: number) => {
    emitted.current = i;
    const v = fromIndex(i, step);
    if (v !== value) onChange(v);
  };

  useAnimatedReaction(
    () => Math.round(pos.get()),
    (i, prev) => {
      if (prev === null || i === prev || i === lastIdx.get()) return;
      lastIdx.set(i);
      if (!reduced) lift.set(withSequence(withTiming(-2, { duration: 60 }), withTiming(0, { duration: 100 })));
      scheduleOnRN(tick, i);
    }
  );

  const pan = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-18, 18])
    .onBegin(() => {
      dialTouching.set(1);
      touching.set(withTiming(1, { duration: 80 }));
      cancelAnimation(pos);
      startPos.set(pos.get());
    })
    .onStart(() => {
      dragging.set(true);
      scheduleOnRN(dialGrab);
    })
    .onUpdate((e) => {
      pos.set(Math.max(minIdx, Math.min(maxIdx, startPos.get() + pxToSteps(e.translationX))));
    })
    .onEnd((e) => {
      const target = settleIndex(pos.get(), e.velocityX, minIdx, maxIdx, reduced);
      scheduleOnRN(settle, target); // the final value is committed now, so a quick Done can't log the old one
      pos.set(withSpring(target, { ...SETTLE, velocity: reduced ? 0 : pxToSteps(e.velocityX) }));
    })
    .onFinalize(() => {
      dragging.set(false);
      touching.set(withTiming(0, { duration: 160 }));
      // Released a beat later, so the player's own sideways swipe, which ends in the same frame, still sees it.
      dialTouching.set(withDelay(250, withTiming(0, { duration: 0 })));
    });

  const tap = Gesture.Tap()
    .maxDistance(8)
    .onEnd((e, ok) => {
      if (!ok) return;
      const target = tapIndex(lastIdx.get(), e.x, width.get(), minIdx, maxIdx);
      scheduleOnRN(settle, target);
      pos.set(withTiming(target, { duration: 140 })); // a timing, not a spring: nothing to carry over from the last drag
    });

  const step1 = (dir: 1 | -1) => {
    const t = Math.max(minIdx, Math.min(maxIdx, liveRef.current + dir));
    settle(t);
    pos.set(withTiming(t, { duration: 150 }));
  };

  const drumStyle = useAnimatedStyle(() => ({ transform: [{ translateX: (((pos.get() * PX_PER_STEP) % RIB) + RIB) % RIB - RIB }] }));
  const numStyle = useAnimatedStyle(() => ({ transform: [{ translateY: lift.get() }] }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: touching.get() }));
  const ribs = useMemo(
    () => Array.from({ length: RIB_COUNT }, (_, i) => <View key={i} style={{ position: 'absolute', left: i * RIB, top: 0, bottom: 0, width: 2, backgroundColor: '#3a3a42' }} />),
    []
  );
  const shown = fromIndex(live, step);

  return (
    <GestureDetector gesture={Gesture.Race(pan, tap)}>
      <View
        onLayout={(e) => width.set(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`${noun}, ${shown} ${unit}`}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step1(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        style={{ flex: 1, backgroundColor: '#1a1a1e', borderRadius: 16, paddingHorizontal: 8, paddingTop: 8, paddingBottom: 9, alignItems: 'center' }}
      >
        <Text style={{ color: COLORS.textMuted, fontSize: 11, fontFamily: BG[600] }}>{label}</Text>
        <Animated.Text style={[{ color: COLORS.fg, fontSize: 24, lineHeight: 28, fontVariant: ['tabular-nums'], fontFamily: BG[800] }, numStyle]}>{shown}</Animated.Text>
        <View style={{ alignSelf: 'stretch', height: 30, marginTop: 6, borderRadius: 15, backgroundColor: '#050506', paddingHorizontal: 6, paddingVertical: 3, overflow: 'hidden', boxShadow: 'inset 0px 2px 5px rgba(0,0,0,0.9)' }}>
          <View style={{ flex: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: '#17171b' }}>
            <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: RIB_COUNT * RIB }, drumStyle]}>{ribs}</Animated.View>
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(0,0,0,0.92)', 'rgba(0,0,0,0.35)', 'rgba(255,255,255,0.10)', 'rgba(0,0,0,0.35)', 'rgba(0,0,0,0.92)']}
              locations={[0, 0.18, 0.5, 0.82, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
            />
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.18)' }} />
          </View>
          <View pointerEvents="none" style={{ position: 'absolute', left: '50%', marginLeft: -1, top: 3, bottom: 3, width: 2, borderRadius: 1, backgroundColor: COLORS.blue, boxShadow: `0px 0px 8px ${COLORS.blue}` }} />
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 15, borderWidth: 1.5, borderColor: COLORS.blueBorder }, ringStyle]} />
        </View>
      </View>
    </GestureDetector>
  );
}

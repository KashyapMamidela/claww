import React, { useState } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useDisplayMode } from '../../lib/useDisplayMode';

// Task 10, "hold to peek". In Simple, a long press (350 ms) shows the Detailed content in place; let go and it returns.
// While held the card scales to 0.97 (Reduce motion: a cross-fade instead). In Detailed it just shows `detailed`.
// A long press only: taps and scrolls on the content are left alone.

const HOLD_MS = 350;

export function PeekCard({ simple, detailed, style }: { simple: React.ReactNode; detailed: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { mode } = useDisplayMode();
  const reduced = useReducedMotion();
  const [peek, setPeek] = useState(false);
  const held = useSharedValue(0);

  const hold = Gesture.LongPress()
    .minDuration(HOLD_MS)
    .maxDistance(12)
    .onStart(() => {
      held.set(withTiming(1, { duration: 150, easing: Easing.bezier(0.23, 1, 0.32, 1) }));
      scheduleOnRN(setPeek, true);
    })
    .onFinalize(() => {
      held.set(withTiming(0, { duration: 150, easing: Easing.bezier(0.23, 1, 0.32, 1) }));
      scheduleOnRN(setPeek, false);
    });

  const scaleStyle = useAnimatedStyle(() => ({ transform: [{ scale: reduced ? 1 : 1 - 0.03 * held.get() }] }));

  if (mode === 'detailed') return <Animated.View style={style}>{detailed}</Animated.View>;
  return (
    <GestureDetector gesture={hold}>
      <Animated.View
        style={[style, scaleStyle]}
        accessibilityActions={[{ name: 'peek', label: peek ? 'Hide the detailed numbers' : 'Show the detailed numbers' }]}
        onAccessibilityAction={() => setPeek((p) => !p)}
      >
        <Animated.View key={peek ? 'detailed' : 'simple'} entering={reduced ? FadeIn.duration(150) : undefined}>
          {peek ? detailed : simple}
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

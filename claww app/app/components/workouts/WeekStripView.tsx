import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { AREA_COLORS, COLORS, FONT, FONT_HAND, BG, bg } from '../../lib/theme';
import type { StripCell, WeekStrip } from '../../lib/weekStrip';
import { Icon } from '../ui/Icon';
import { Surface } from '../ui/Surface';

// NG PHASE 12 (screen 06): the week as seven tappable days. Done days carry a check, missed days a struck name,
// rest days are dim and not tappable, today is marked by its glowing dot only, and the selected day is filled.

const A = COLORS.blue;
const TEAL = AREA_COLORS.recovery; // mobility days in a mixed week

/** Task 8: in edit mode the day pills wiggle a little, like icons on a home screen. Reduce motion turns it off. */
function Wiggle({ on, index, children }: { on: boolean; index: number; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const r = useSharedValue(0);
  React.useEffect(() => {
    if (!on || reduced) {
      cancelAnimation(r);
      r.value = 0;
      return;
    }
    r.value = withSequence(withTiming(index % 2 ? -1.2 : 1.2, { duration: 80 + (index % 3) * 30 }), withRepeat(withTiming(index % 2 ? 1.2 : -1.2, { duration: 160 }), -1, true));
    return () => cancelAnimation(r);
  }, [on, reduced, index, r]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={[{ flex: 1 }, style]}>{children}</Animated.View>;
}

/** Part 2: the weekday pill a dragged row hovers over grows and lights up. */
function Drop({ hover, weekday, children }: { hover?: SharedValue<number>; weekday: number; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: hover && hover.value === weekday ? withTiming(1.14, { duration: reduced ? 0 : 140 }) : withTiming(1, { duration: reduced ? 0 : 140 }) }], zIndex: hover && hover.value === weekday ? 5 : 0 }));
  const glow = useAnimatedStyle(() => ({ opacity: hover && hover.value === weekday ? withTiming(1, { duration: reduced ? 0 : 140 }) : withTiming(0, { duration: reduced ? 0 : 140 }) }));
  return (
    <Animated.View style={[{ flex: 1 }, grow]}>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: 22, borderWidth: 2, borderColor: A, backgroundColor: 'rgba(59,130,246,0.38)', boxShadow: `0px 0px 14px ${A}` }, glow]} />
      {children}
    </Animated.View>
  );
}

function Cell({ cell, selected, onPress, editing, onLongPress }: { cell: StripCell; selected: boolean; onPress: () => void; editing?: boolean; onLongPress?: () => void }) {
  const rest = cell.planIndex === null;
  const missed = cell.state === 'missed';
  const done = cell.state === 'done';
  const today = cell.state === 'today';
  const tone = cell.kind === 'mobility' ? TEAL : A;
  const fg = selected ? '#fff' : rest ? COLORS.textFaint : COLORS.fg;
  const a11y = `${cell.letter === 'T' || cell.letter === 'S' ? '' : ''}${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][cell.weekday]} ${cell.dateNumber}: ${rest ? 'rest day' : cell.label}${done ? ', done' : ''}${missed ? ', missed' : ''}${today ? ', today' : ''}${cell.kind === 'mobility' ? ', mobility' : cell.kind === 'strength' ? ', strength' : ''}`;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={rest && !onLongPress}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: rest }}
      accessibilityLabel={a11y}
      accessibilityHint={onLongPress ? 'Hold to edit your week' : undefined}
      style={{ flex: 1 }}
    >
      <View
        style={{
          minHeight: 76,
          borderRadius: 22,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
          borderWidth: 1,
          borderStyle: editing && !selected && !rest ? 'dashed' : 'solid',
          borderColor: selected ? A : editing && !rest ? COLORS.borderStrong : 'transparent',
          backgroundColor: selected ? 'rgba(59,130,246,0.30)' : 'transparent',
        }}
      >
        <Text style={{ color: selected ? '#fff' : COLORS.textMuted, fontSize: 13, fontFamily: BG[700] }}>{cell.letter}</Text>
        <Text style={{ color: fg, fontSize: 20, fontVariant: ['tabular-nums'], fontFamily: BG[800] }}>{cell.dateNumber}</Text>
        {/* Premium W2: a dot says what the day is: filled = done, ring = planned, small ring in amber = missed, dash = rest. */}
        {rest ? (
          <View style={{ width: 10, height: 2, borderRadius: 1, backgroundColor: COLORS.textFaint }} />
        ) : done ? (
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.green }} />
        ) : missed ? (
          <View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: COLORS.amber }} />
        ) : (
          <View style={[{ width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: selected ? '#fff' : tone }, today ? ({ boxShadow: `0px 0px 8px ${tone}` } as object) : null]} />
        )}
      </View>
    </Pressable>
  );
}

export function WeekStripView({ strip, selectedPlanIndex, onSelect, editing, onLongPress, hover }: { strip: WeekStrip; selectedPlanIndex: number; onSelect: (planIndex: number) => void; editing?: boolean; onLongPress?: () => void; hover?: SharedValue<number> }) {
  return (
    <Surface padding={10}>
      <View style={{ flexDirection: 'row', gap: 2 }}>
        {strip.cells.map((c, i) => (
          <Wiggle key={c.weekday} on={!!editing && c.planIndex !== null} index={i}>
            <Drop hover={hover} weekday={c.weekday}>
              <Cell cell={c} selected={c.planIndex !== null && c.planIndex === selectedPlanIndex} onPress={() => c.planIndex !== null && onSelect(c.planIndex)} editing={editing} onLongPress={editing ? undefined : onLongPress} />
            </Drop>
          </Wiggle>
        ))}
      </View>
      {strip.mixed ? (
        <View style={{ flexDirection: 'row', gap: 16, paddingHorizontal: 6, paddingTop: 8 }} accessible accessibilityLabel="Blue is a strength day, teal is a mobility day">
          {([['Strength', A], ['Mobility', TEAL]] as const).map(([t, c]) => (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} />
              <Text style={{ color: COLORS.textMuted, fontSize: 12, fontFamily: BG[700] }}>{t}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {strip.note ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6, paddingTop: 8 }}>
          <Icon name="arrow-up-right" size={14} color={COLORS.textMuted} />
          <Text style={{ color: COLORS.textMuted, fontSize: 17, fontFamily: FONT_HAND, flex: 1 }}>{strip.note}</Text>
        </View>
      ) : null}
    </Surface>
  );
}

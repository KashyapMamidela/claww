import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { FadeInDown, interpolateColor, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { COLORS, BG } from '../../lib/theme';
import { drop, pickUp } from '../../lib/haptics';

// Task 8: the exercise rows of one day in edit mode. A grip handle drags a row inside its day: the row follows the
// finger exactly, the rows it passes slide aside, and on release it settles with a short ease, no bounce. A swipe
// left shows Remove. Every row also has Move up / Move down / Remove as screen-reader actions.
// Part 2: a long press on the row lifts it; it follows the finger exactly (the others stay put, so a gap is left),
// the weekday pill under the finger lights up and grows, the row's own line previews the result, and on release the row
// settles into that day (or back, with no bounce). Pick up and drop are the only haptics.

export const ROW_H = 64;
export const ROW_GAP = 6;
const STEP = ROW_H + ROW_GAP;

export interface StripRect { x: number; y: number; w: number; h: number }
export interface DayTarget { weekday: number; name: string }

export interface EditRow {
  key: string;
  name: string;
  sub: string;
  setsText: string;
}

function Grip() {
  return (
    <View style={{ flexDirection: 'row', gap: 3, width: 28, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      {[0, 1].map((c) => (
        <View key={c} style={{ gap: 3 }}>
          {[0, 1, 2].map((r) => <View key={r} style={{ width: 3.5, height: 3.5, borderRadius: 2, backgroundColor: COLORS.textFaint }} />)}
        </View>
      ))}
    </View>
  );
}

interface RowProps {
  row: EditRow;
  i: number;
  count: number;
  isNew: boolean;
  active: SharedValue<number>;
  dy: SharedValue<number>;
  over: SharedValue<number>;
  onMove: (from: number, to: number) => void;
  onRemove: (i: number) => void;
  setDragging: (v: boolean) => void;
  dayDrag: DayDrag | null;
}

/** What a row needs to be dragged to another weekday; null for a plan without weekdays. */
export interface DayDrag {
  /** Weekday under the finger (Monday 0) when a drop there would change the plan, else -1. The week strip reads it. */
  target: SharedValue<number>;
  /** The week strip in window coordinates; w is 0 until measured. */
  stripRect: SharedValue<StripRect>;
  /** Measures the strip into stripRect. */
  measureStrip: () => void;
  targets: DayTarget[];
  previewFor: (i: number, weekday: number) => string | null;
  onMoveToDay: (i: number, weekday: number) => void;
}

function Row({ row, i, count, isNew, active, dy, over, onMove, onRemove, setDragging, dayDrag }: RowProps) {
  const reduced = useReducedMotion();
  const rowRef = useRef<View>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const mActive = useSharedValue(0); // 1 while this row is lifted for a day drag
  const mDx = useSharedValue(0);
  const mDy = useSharedValue(0);
  const mOp = useSharedValue(1);
  const origin = useSharedValue({ x: 0, y: 0, ok: 0 });
  const hover = useSharedValue(-1);
  const canDrop = useSharedValue(0);
  const wash = useSharedValue(isNew && !reduced ? 1 : 0);
  useEffect(() => {
    if (isNew && !reduced) wash.value = withTiming(0, { duration: 1500 });
  }, [isNew, reduced, wash]);

  const finish = (from: number, to: number) => {
    drop();
    setDragging(false);
    if (from !== to) onMove(from, to);
    // Reset one frame later, so the reordered list is on screen before the drag offset goes away.
    requestAnimationFrame(() => {
      active.value = -1;
      dy.value = 0;
      over.value = -1;
    });
  };

  const onHover = (h: number) => {
    const text = dayDrag && h >= 0 ? dayDrag.previewFor(i, h) : null;
    setPreview(text);
    canDrop.value = text ? 1 : 0;
    if (dayDrag) dayDrag.target.value = text ? h : -1;
  };
  useAnimatedReaction(() => (mActive.value ? hover.value : -2), (h, prev) => {
    if (h !== prev && h > -2) scheduleOnRN(onHover, h);
  });

  const beginDayDrag = (ex: number, ey: number) => {
    dayDrag?.measureStrip();
    rowRef.current?.measureInWindow((x, y) => { origin.value = { x: x + ex, y: y + ey, ok: 1 }; });
  };
  const finishDayDrag = (h: number) => {
    drop();
    setDragging(false);
    setPreview(null);
    if (dayDrag) dayDrag.target.value = -1;
    if (h >= 0 && dayDrag) dayDrag.onMoveToDay(i, h);
    requestAnimationFrame(() => {
      mActive.value = 0;
      mDx.value = 0;
      mDy.value = 0;
      mOp.value = 1;
      hover.value = -1;
      origin.value = { x: 0, y: 0, ok: 0 };
      if (dayDrag) dayDrag.stripRect.value = { x: 0, y: 0, w: 0, h: 0 };
    });
  };
  const ms = reduced ? 0 : 140;
  // Only shared values go into the gesture's worklets, never the whole dayDrag object (it holds plain functions).
  const stripRect = dayDrag?.stripRect;
  const dropTarget = dayDrag?.target;
  const dayPan = Gesture.Pan()
    .enabled(!!dayDrag)
    .activateAfterLongPress(350)
    .onStart((e) => {
      mActive.value = 1;
      mDx.value = 0;
      mDy.value = 0;
      hover.value = -1;
      scheduleOnRN(pickUp);
      scheduleOnRN(setDragging, true);
      scheduleOnRN(beginDayDrag, e.x, e.y);
    })
    .onUpdate((e) => {
      mDx.value = e.translationX;
      mDy.value = e.translationY;
      const r = stripRect ? stripRect.value : { x: 0, y: 0, w: 0, h: 0 };
      const o = origin.value;
      if (r.w > 0 && o.ok) {
        const px = o.x + e.translationX;
        const py = o.y + e.translationY;
        if (py >= r.y - 8 && py <= r.y + r.h + 8) {
          const cw = (r.w - 20) / 7;
          hover.value = Math.max(0, Math.min(6, Math.floor((px - (r.x + 10)) / cw)));
        } else hover.value = -1;
      }
    })
    .onEnd(() => {
      const h = hover.value;
      if (h >= 0 && canDrop.value) {
        mOp.value = withTiming(0, { duration: ms }, (done) => {
          if (done) scheduleOnRN(finishDayDrag, h);
        });
      } else {
        mDx.value = withTiming(0, { duration: ms });
        mDy.value = withTiming(0, { duration: ms }, (done) => {
          if (done) scheduleOnRN(finishDayDrag, -1);
        });
      }
    })
    .onFinalize((_e, success) => {
      if (!success && mActive.value) {
        mActive.value = 0;
        mDx.value = 0;
        mDy.value = 0;
        mOp.value = 1;
        if (dropTarget) dropTarget.value = -1;
        scheduleOnRN(setPreview, null);
        scheduleOnRN(setDragging, false);
      }
    });

  const pan = Gesture.Pan()
    .onStart(() => {
      active.value = i;
      over.value = i;
      dy.value = 0;
      scheduleOnRN(pickUp);
      scheduleOnRN(setDragging, true);
    })
    .onUpdate((e) => {
      dy.value = e.translationY;
      over.value = Math.max(0, Math.min(count - 1, Math.round(i + e.translationY / STEP)));
    })
    .onEnd(() => {
      const target = over.value;
      dy.value = withTiming((target - i) * STEP, { duration: reduced ? 0 : 140 }, (done) => {
        if (done) scheduleOnRN(finish, i, target);
      });
    })
    .onFinalize((_e, success) => {
      if (!success) {
        active.value = -1;
        dy.value = 0;
        over.value = -1;
        scheduleOnRN(setDragging, false);
      }
    });

  const moveStyle = useAnimatedStyle(() => {
    if (mActive.value) return { transform: [{ translateX: mDx.value }, { translateY: mDy.value }, { scale: 1.03 }], zIndex: 20, opacity: mOp.value };
    const a = active.value;
    if (a < 0) return { transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }], zIndex: 0, opacity: 1 };
    if (a === i) return { transform: [{ translateX: 0 }, { translateY: dy.value }, { scale: 1.03 }], zIndex: 10, opacity: 1 };
    const o = over.value;
    const shift = a < o && i > a && i <= o ? -STEP : a > o && i < a && i >= o ? STEP : 0;
    return { transform: [{ translateX: 0 }, { translateY: withTiming(shift, { duration: reduced ? 0 : 120 }) }, { scale: 1 }], zIndex: 0, opacity: 1 };
  });
  const liftStyle = useAnimatedStyle(() => (active.value === i || mActive.value ? { boxShadow: '0px 12px 28px rgba(0,0,0,0.7)' } : { boxShadow: '0px 0px 0px rgba(0,0,0,0)' }));
  const washStyle = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(wash.value, [0, 1], ['#151517', 'rgba(59,130,246,0.30)']) }));

  return (
    <Animated.View entering={isNew && !reduced ? FadeInDown.duration(220) : undefined} style={[{ height: ROW_H, marginBottom: ROW_GAP }, moveStyle]}>
      <ReanimatedSwipeable
        friction={1.5}
        rightThreshold={40}
        overshootRight={false}
        renderRightActions={() => (
          <Pressable onPress={() => onRemove(i)} accessibilityRole="button" accessibilityLabel={`Remove ${row.name}`} style={{ width: 82, height: ROW_H, borderRadius: 16, backgroundColor: COLORS.danger, alignItems: 'center', justifyContent: 'center', marginLeft: 6 }}>
            <Text style={{ color: '#fff', fontSize: 14, fontFamily: BG[700] }}>Remove</Text>
          </Pressable>
        )}
      >
        <Animated.View
          accessible
          accessibilityLabel={`${row.name}, ${row.sub}, ${row.setsText}`}
          accessibilityActions={[{ name: 'moveUp', label: 'Move up' }, { name: 'moveDown', label: 'Move down' }, { name: 'remove', label: 'Remove' }, ...(dayDrag?.targets ?? []).map((t) => ({ name: `moveTo:${t.weekday}`, label: `Move to ${t.name}` }))]}
          onAccessibilityAction={(e) => {
            const a = e.nativeEvent.actionName;
            if (a === 'moveUp' && i > 0) onMove(i, i - 1);
            else if (a === 'moveDown' && i < count - 1) onMove(i, i + 1);
            else if (a === 'remove') onRemove(i);
            else if (a.startsWith('moveTo:') && dayDrag) dayDrag.onMoveToDay(i, Number(a.slice(7)));
          }}
          style={[{ height: ROW_H, borderRadius: 16, borderWidth: 1, borderColor: isNew ? 'rgba(59,130,246,0.30)' : 'rgba(255,255,255,0.08)', flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 12, paddingLeft: 4 }, washStyle, liftStyle]}
        >
          <GestureDetector gesture={pan}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}>
              <Grip />
            </View>
          </GestureDetector>
          <GestureDetector gesture={dayPan}>
            <View ref={rowRef} collapsable={false} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, height: ROW_H }}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: COLORS.fg, fontSize: 15, fontFamily: BG[700] }}>{row.name}</Text>
                <Text numberOfLines={1} style={{ color: preview ? '#93C5FD' : COLORS.textMuted, fontSize: 12, fontFamily: preview ? BG[700] : BG[400] }}>{preview ?? row.sub}</Text>
              </View>
              <View style={{ borderRadius: 999, borderWidth: 1, borderColor: COLORS.borderStrong, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={{ color: '#E5E5EA', fontSize: 13, fontVariant: ['tabular-nums'], fontFamily: BG[700] }}>{row.setsText}</Text>
              </View>
            </View>
          </GestureDetector>
        </Animated.View>
      </ReanimatedSwipeable>
    </Animated.View>
  );
}

export function EditRows({ rows, newKey, onMove, onRemove, setDragging, dayDrag }: { rows: EditRow[]; newKey: string | null; onMove: (from: number, to: number) => void; onRemove: (i: number) => void; setDragging: (v: boolean) => void; dayDrag: DayDrag | null }) {
  const active = useSharedValue(-1);
  const dy = useSharedValue(0);
  const over = useSharedValue(-1);
  return (
    <View>
      {rows.map((r, i) => (
        <Row key={r.key} row={r} i={i} count={rows.length} isNew={r.key === newKey} active={active} dy={dy} over={over} onMove={onMove} onRemove={onRemove} setDragging={setDragging} dayDrag={dayDrag} />
      ))}
    </View>
  );
}

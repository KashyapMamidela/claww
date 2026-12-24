import React from 'react';
import { Pressable, View } from 'react-native';
import { COLORS } from '../../lib/theme';

// The set dots under the exercise. (The kg and reps rulers that used to live here are now the DrumDial, components/ui/DrumDial.tsx.)

const BLUE = COLORS.blue;

/** One dot per set: logged, now and still to do. Tapping a logged dot opens its numbers to fix them. */
export function SetDots({ rows, current, onPick }: { rows: { done: boolean }[]; current: number; onPick: (i: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityLabel={`${rows.filter((r) => r.done).length} of ${rows.length} sets done`}>
      {rows.map((r, i) => {
        const now = i === current;
        return (
          <Pressable key={i} onPress={() => onPick(i)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Set ${i + 1}${r.done ? ', logged' : now ? ', now' : ''}`}>
            <View style={{ width: now ? 26 : 14, height: 14, borderRadius: 7, backgroundColor: r.done ? BLUE : now ? 'transparent' : 'rgba(255,255,255,0.14)', borderWidth: now ? 2 : 0, borderColor: BLUE }} />
          </Pressable>
        );
      })}
    </View>
  );
}

import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { COLORS, BG } from '../../lib/theme';
import { useAppState } from '../../lib/appState';
import { reportFood } from '../../lib/foodReports';

/** A quiet "This looks wrong" row for a food's numbers. One tap sends it; it says thanks. */
export function ReportWrong({ foodId }: { foodId: number }) {
  const { userId } = useAppState();
  const [sent, setSent] = useState(false);
  if (sent) return <Text style={{ color: COLORS.green, fontSize: 13, fontFamily: BG[700] }}>Thanks, we will check it.</Text>;
  return (
    <Pressable
      onPress={() => {
        setSent(true);
        reportFood(userId, foodId).catch(() => {});
      }}
      accessibilityRole="button"
      accessibilityLabel="This looks wrong. Report these values."
      hitSlop={8}
      style={{ minHeight: 44, justifyContent: 'center' }}
    >
      <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[600] }}>This looks wrong</Text>
    </Pressable>
  );
}

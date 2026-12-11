import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { COLORS, BG } from '../../lib/theme';
import { useAppState } from '../../lib/appState';
import { reportFood } from '../../lib/foodReports';

/** A small outlined "Report a wrong value" button for a food's numbers. One tap sends it; it says thanks. */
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
      accessibilityLabel="Report a wrong value"
      hitSlop={8}
      style={{ minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border }}
    >
      <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[600] }}>Report a wrong value</Text>
    </Pressable>
  );
}

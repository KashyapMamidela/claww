import React, { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { COLORS, BG } from '../lib/theme';
import { getWeightLogs, logWeight, type WeightLog } from '../lib/data';
import { parseWeight, smoothedWeights } from '../lib/trackerToday';
import { LineChart } from './charts/LineChart';
import { BottomSheet } from './ui/BottomSheet';
import { Button } from './ui/Button';

// The weight log sheet: Progress's Weight card and the + sheet's Weight tile both open this one.
export function WeightSheet({ visible, userId, latestKg, onClose, onSaved }: { visible: boolean; userId: string | null; latestKg: number | null; onClose: () => void; onSaved?: (kg: number) => void }) {
  const [weights, setWeights] = useState<WeightLog[]>([]);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (visible && userId) getWeightLogs(userId).then(setWeights).catch(() => {});
  }, [visible, userId]);
  const smoothed = smoothedWeights(weights.map((w) => ({ weightKg: w.weightKg, loggedAt: w.loggedAt })));
  const latest = weights.length ? weights[weights.length - 1].weightKg : latestKg;

  const save = async () => {
    const v = parseWeight(text);
    if (!userId || v === null || saving) return;
    setSaving(true);
    const ok = await logWeight(userId, v);
    setSaving(false);
    if (ok) {
      setText('');
      onSaved?.(v);
      onClose();
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={{ padding: 20, gap: 14 }}>
        <Text style={{ color: COLORS.fg, fontSize: 20, fontFamily: BG[800] }}>Log your weight</Text>
        {/* Premium F8: the 7-day average (solid) over each day's weight (faint), so one salty day does not look like a change. */}
        {smoothed.length >= 2 ? (
          <View style={{ gap: 6 }}>
            <LineChart
              height={110}
              series={[
                { values: smoothed.map((p) => p.raw), color: 'rgba(255,255,255,0.28)' },
                { values: smoothed.map((p) => p.avg), color: COLORS.fg },
              ]}
              labels={[smoothed[0].day.slice(5).replace('-', '/'), smoothed[smoothed.length - 1].day.slice(5).replace('-', '/')]}
            />
            <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>7-day average {smoothed[smoothed.length - 1].avg} kg</Text>
          </View>
        ) : null}
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={latest ? String(latest) : 'e.g. 68.4'}
          placeholderTextColor={COLORS.textFaint}
          keyboardType="decimal-pad"
          autoFocus
          accessibilityLabel="Weight in kilograms"
          style={{ height: 48, borderRadius: 12, borderWidth: 1, borderColor: text ? COLORS.borderStrong : COLORS.border, backgroundColor: COLORS.card, color: COLORS.fg, fontSize: 22, paddingHorizontal: 16, fontFamily: BG[800] }}
        />
        <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>Weigh yourself at the same time each week for a clean trend.</Text>
        <Button variant="primary" size="lg" fullWidth saving={saving} disabled={parseWeight(text) === null} onPress={save}>
          Save weight
        </Button>
      </View>
    </BottomSheet>
  );
}

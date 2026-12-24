import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { COLORS, FONT_HAND, BG } from '../lib/theme';
import { getProfile, getLatestWorkout, setInjuries } from '../lib/data';
import { getCatalog } from '../lib/adaptiveData';
import { INJURY_PARTS, SEVERITIES, parseInjuries, type InjuryPart, type Severity } from '../lib/engine';
import { injuryNote, withInjury } from '../lib/fivePlaces';
import { BottomSheet } from './ui/BottomSheet';
import { Button } from './ui/Button';
import { Chip } from './ui/Chip';
import { Segmented } from './ui/Segmented';

// Task 11: "Something hurts", from the + sheet. Body part, how bad (Moderate preselected), Save. It writes the same
// `{ part, severity }` list workout setup writes to profiles.injuries, so the same injury rules apply to later sessions.
// It never diagnoses. Removing a pain area is done in You > What your coach knows > Pain areas (workout setup).

export function HurtSheet({ visible, userId, onClose }: { visible: boolean; userId: string | null; onClose: () => void }) {
  const [part, setPart] = useState<InjuryPart | null>(null);
  const [severity, setSeverity] = useState<Severity>('moderate');
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (visible) {
      setPart(null);
      setSeverity('moderate');
      setNote(null);
      setError(false);
    }
  }, [visible]);

  const save = async () => {
    if (!userId || !part || saving) return;
    setSaving(true);
    setError(false);
    try {
      const [profile, workout] = await Promise.all([getProfile(userId), getLatestWorkout(userId)]);
      const before = parseInjuries(profile?.injuries);
      const after = withInjury(before, part, severity);
      await setInjuries(userId, after);
      const names = [...new Set((workout?.plan.days ?? []).flatMap((d) => d.exercises.map((e) => e.name)))];
      setNote(injuryNote(workout?.plan ?? null, names.length ? await getCatalog(names) : {}, before, after, new Date()));
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} maxHeightFraction={0.9}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={{ color: COLORS.fg, fontSize: 22, fontFamily: BG[800] }}>Something hurts?</Text>
        {note === null ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {INJURY_PARTS.map((p) => (
                <Chip key={p.part} active={part === p.part} onPress={() => setPart(p.part)}>
                  {p.label}
                </Chip>
              ))}
            </View>
            <Text style={{ color: COLORS.textMuted, fontSize: 11, fontFamily: BG[700] }}>HOW BAD?</Text>
            <Segmented
              accessibilityLabel="How bad"
              options={SEVERITIES.map((s) => ({ value: s, label: s.charAt(0).toUpperCase() + s.slice(1) }))}
              value={severity}
              onChange={(v) => setSeverity(v)}
            />
            {error ? <Text style={{ color: COLORS.danger, fontSize: 13, fontFamily: BG[400] }}>Could not save. Check your connection and try again.</Text> : null}
            <Button variant="primary" size="lg" fullWidth saving={saving} disabled={!part} onPress={save}>
              Save
            </Button>
          </>
        ) : (
          <>
            <Text style={{ color: COLORS.pen, fontSize: 24, lineHeight: 28, fontFamily: FONT_HAND, fontWeight: '700' }}>{note}</Text>
            <Text style={{ color: COLORS.textMuted, fontSize: 13, lineHeight: 19, fontFamily: BG[400] }}>Your plan avoids loading it until you clear it in You, then What your coach knows.</Text>
            <Button variant="primary" size="lg" fullWidth onPress={onClose}>
              Done
            </Button>
          </>
        )}
        <Text style={{ color: COLORS.textMuted, fontSize: 13, lineHeight: 19, fontFamily: BG[400] }}>Sharp pain, swelling or numbness: see a doctor or physio.</Text>
      </ScrollView>
    </BottomSheet>
  );
}

import React, { memo } from 'react';
import { Text, View } from 'react-native';
import { COLORS, BG } from '../../lib/theme';
import { Button } from '../ui/Button';
import { Surface } from '../ui/Surface';
import { planOriginLine } from '../../lib/planCard';

// Plan 4b: the "Your plan" card on the workout setup is a sticky bottom bar: one line about the plan and the button.
// Memoised: typing in the height and weight fields above must not redraw it.
export interface PlanTileProps {
  /** "Upper / Lower · gym · 6 days · 55 / 60 min" */
  line: string;
  nearest: string | null;
  reviewed: boolean;
  /** Questions still to answer; the button waits for them. */
  remaining: number;
  error: string | null;
  saving: boolean;
  disabled: boolean;
  onUse: () => void;
}

function PlanTileBase({ line, nearest, reviewed, remaining, error, saving, disabled, onUse }: PlanTileProps) {
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 12, paddingTop: 4 }}>
      <Surface padding={14} radius={22}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} accessibilityLabel={`Your plan: ${line}`} style={{ color: COLORS.fg, fontSize: 16, lineHeight: 22, fontVariant: ['tabular-nums'], fontFamily: BG[800] }}>{line}</Text>
        <Text style={{ color: COLORS.textMuted, fontSize: 13, lineHeight: 17, marginTop: 2, fontFamily: BG[400] }}>{nearest ?? planOriginLine(reviewed)}</Text>
        {error ? <Text accessibilityLiveRegion="polite" style={{ color: COLORS.danger, fontSize: 13, marginTop: 6, fontFamily: BG[500] }}>{error}</Text> : null}
        <View style={{ marginTop: 10 }}>
          <Button variant="primary" accent={COLORS.blue} accentDeep={COLORS.blueDeep} size="lg" fullWidth saving={saving} disabled={disabled} onPress={onUse}>
            {remaining > 0 ? `${remaining} to answer` : 'Use this plan'}
          </Button>
        </View>
      </Surface>
    </View>
  );
}

export const PlanTile = memo(PlanTileBase, (a, b) => a.line === b.line && a.nearest === b.nearest && a.reviewed === b.reviewed && a.remaining === b.remaining && a.error === b.error && a.saving === b.saving && a.disabled === b.disabled);

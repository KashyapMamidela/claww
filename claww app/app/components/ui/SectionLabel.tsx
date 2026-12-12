import React from 'react';
import { Text, View } from 'react-native';
import { FONT, BG, bg } from '../../lib/theme';

export interface SectionLabelProps {
  children: React.ReactNode;
  color?: string;
  dot?: boolean;
}

// shortcut: only plain-string labels are re-cased; acronyms inside them go lowercase, pass a node to keep them.
export const sentenceCase = (t: React.ReactNode) =>
  typeof t === 'string' && t === t.toUpperCase() ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : t;

export function SectionLabel({ children, color = '#22C55E', dot = true }: SectionLabelProps) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {dot && (
        <View
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: color,
            boxShadow: `0 0 4px ${color}E6`,
          }}
        />
      )}
      <Text style={{ color, fontSize: 12, fontFamily: BG[700] }}>{sentenceCase(children)}</Text>
    </View>
  );
}

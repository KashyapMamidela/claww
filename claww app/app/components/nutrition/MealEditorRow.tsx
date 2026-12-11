import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { COLORS, BG } from '../../lib/theme';
import { Chip } from '../ui/Chip';
import { Icon } from '../ui/Icon';
import { quickQuantities, unitLabel, unitsFor, type Food } from '../../lib/foodLookup';
import { itemNutrients, type DraftItem } from '../../lib/mealDraft';
import { looksLikeHerb } from '../../lib/draftBuild';

// Plan 6 task 3: one food in the meal editor. Matched: name, quantity and unit (opens the unit picker with grams per
// unit), -10 g / +10 g, delete. Unmatched: "Pick the food" with the closest foods and "Herb or spice, skip it" (D2, R24).

const AMBER = COLORS.amber;

export interface MealEditorRowProps {
  item: DraftItem;
  food: Food | null;
  suggestions: Food[];
  /** Other foods the scanner thought this could be; one tap switches. */
  lookAlikes?: Food[];
  onNudge: (delta: number) => void;
  onQuantity: (quantity: number, unit?: string, gramsPerUnit?: number) => void;
  onRemove: () => void;
  onPick: (food: Food) => void;
  onSearch: () => void;
}

const fmt = (q: number) => (Number.isInteger(q) ? String(q) : String(Math.round(q * 10) / 10));

export function MealEditorRow({ item, food, suggestions, lookAlikes = [], onNudge, onQuantity, onRemove, onPick, onSearch }: MealEditorRowProps) {
  const [open, setOpen] = useState(false);
  const n = itemNutrients(item);
  const unmatched = !item.per100;

  if (unmatched) {
    return (
      <View style={{ gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: COLORS.fg, fontSize: 16, fontFamily: BG[700] }}>{item.name}</Text>
            <Text style={{ color: AMBER, fontSize: 13, fontFamily: BG[600] }}>Not in our foods yet. Pick the food.</Text>
          </View>
          <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`} hitSlop={8} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={18} color={COLORS.textMuted} />
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {suggestions.slice(0, 5).map((f) => (
            <Chip key={f.id} accent={AMBER} onPress={() => onPick(f)}>{f.name}</Chip>
          ))}
          <Chip accent={AMBER} onPress={onSearch}>Search</Chip>
          {looksLikeHerb(item.name) ? <Chip accent={AMBER} onPress={onRemove}>Herb or spice, skip it</Chip> : null}
        </View>
        {!looksLikeHerb(item.name) ? (
          <Pressable onPress={onRemove} accessibilityRole="button" hitSlop={8}>
            <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[600] }}>Herb or spice, skip it</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  const units = food ? unitsFor(food) : [];
  return (
    <View style={{ gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.fg, fontSize: 16, fontFamily: BG[700] }}>{item.name}</Text>
          {item.check ? <Text style={{ color: AMBER, fontSize: 13, fontFamily: BG[600] }}>Check this: swapped for a food that fits your diet</Text> : null}
          <Pressable onPress={() => food && setOpen((o) => !o)} accessibilityRole="button" accessibilityLabel={`${fmt(item.quantity)} ${item.unit}, ${Math.round(item.grams)} grams. Change the unit`} hitSlop={6} style={{ minHeight: 32, justifyContent: 'center' }}>
            <Text style={{ color: COLORS.textMuted, fontSize: 14, fontFamily: BG[600] }}>
              {fmt(item.quantity)} {item.unit} · {Math.round(item.grams)} g · {Math.round(n?.kcal ?? 0)} kcal{item.estimated ? ' (estimated)' : ''}
            </Text>
          </Pressable>
        </View>
        <Pressable onPress={() => onNudge(-10)} accessibilityRole="button" accessibilityLabel="10 grams less" style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: COLORS.border }}>
          <Text style={{ color: COLORS.fg, fontSize: 13, fontFamily: BG[700] }}>−10 g</Text>
        </Pressable>
        <Pressable onPress={() => onNudge(10)} accessibilityRole="button" accessibilityLabel="10 grams more" style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: COLORS.border }}>
          <Text style={{ color: COLORS.fg, fontSize: 13, fontFamily: BG[700] }}>+10 g</Text>
        </Pressable>
        <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`} hitSlop={8} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="trash-2" size={18} color={COLORS.textMuted} />
        </Pressable>
      </View>
      {lookAlikes.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[600] }}>Or was it</Text>
          {lookAlikes.map((f) => (<Chip key={f.id} accent={AMBER} onPress={() => onPick(f)}>{f.name}</Chip>))}
        </View>
      ) : null}
      {open && food ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {units.map((u) => (
              <Chip key={u.unit} active={u.unit === item.unit} onPress={() => onQuantity(u.unit === 'g' ? Math.max(10, Math.round(item.grams)) : 1, u.unit, u.grams)}>{unitLabel(u)}</Chip>
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {quickQuantities(item.unit).map((q) => (
              <Chip key={q.label} active={q.qty === item.quantity} onPress={() => onQuantity(q.qty)}>{q.label}</Chip>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { COLORS, BG } from '../../lib/theme';
import { Chip } from '../ui/Chip';
import { Icon } from '../ui/Icon';
import { unitLabel, unitsFor, type Food } from '../../lib/foodLookup';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { itemNutrients, stepFor, type DraftItem } from '../../lib/mealDraft';
import { looksLikeHerb } from '../../lib/draftBuild';

// Plan 6 task 3: one food in the meal editor. Matched: name, quantity and unit (opens the unit picker with grams per
// unit), a [-] count [+] stepper in the food's own unit, a tappable grams chip that opens the unit picker (with -10 / +10 g inside), a ... menu and swipe left to remove. Unmatched: "Pick the food" with the closest foods and "Herb or spice, skip it" (D2, R24).

const AMBER = COLORS.amber;

export interface MealEditorRowProps {
  item: DraftItem;
  food: Food | null;
  suggestions: Food[];
  /** Other foods the scanner thought this could be; one tap switches. */
  lookAlikes?: Food[];
  onNudge: (delta: number) => void;
  /** One tap of the + or - stepper, in the item's own unit. */
  onStep: (dir: 1 | -1) => void;
  /** "I ate half" and friends: scales every item in the meal. */
  onScaleAll: (factor: number) => void;
  onQuantity: (quantity: number, unit?: string, gramsPerUnit?: number) => void;
  onRemove: () => void;
  onPick: (food: Food) => void;
  onSearch: () => void;
}

const fmt = (q: number) => (Number.isInteger(q) ? String(q) : String(Math.round(q * 10) / 10));

export function MealEditorRow({ item, food, suggestions, lookAlikes = [], onNudge, onStep, onScaleAll, onQuantity, onRemove, onPick, onSearch }: MealEditorRowProps) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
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
  const step = stepFor(item.unit);
  const dim = { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: COLORS.border } as const;
  const body = (
    <View style={{ gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border, backgroundColor: COLORS.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.fg, fontSize: 16, fontFamily: BG[700] }}>{item.name}</Text>
          {item.check ? <Text style={{ color: AMBER, fontSize: 13, fontFamily: BG[600] }}>Check this: swapped for a food that fits your diet</Text> : null}
        </View>
        <Text style={{ color: COLORS.fg, fontSize: 15, fontFamily: BG[700] }}>{Math.round(n?.kcal ?? 0)} kcal{item.estimated ? ' · est.' : ''}</Text>
        <Pressable onPress={() => setMenu((m) => !m)} accessibilityRole="button" accessibilityLabel={`More for ${item.name}`} hitSlop={6} style={{ minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="more-horizontal" size={20} color={COLORS.textMuted} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable onPress={() => onStep(-1)} disabled={item.quantity <= step} accessibilityRole="button" accessibilityLabel={`One ${item.unit} less`} style={[dim, { opacity: item.quantity <= step ? 0.4 : 1 }]}>
          <Icon name="minus" size={18} color={COLORS.fg} />
        </Pressable>
        <Text style={{ color: COLORS.fg, fontSize: 20, fontFamily: BG[800], minWidth: 48, textAlign: 'center' }}>{fmt(item.quantity)}</Text>
        <Pressable onPress={() => onStep(1)} accessibilityRole="button" accessibilityLabel={`One ${item.unit} more`} style={dim}>
          <Icon name="plus" size={18} color={COLORS.fg} />
        </Pressable>
        <Text style={{ color: COLORS.textMuted, fontSize: 14, fontFamily: BG[600], flexShrink: 1 }} numberOfLines={1}>{item.unit === 'g' ? '' : item.unit}</Text>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => food && setOpen((o) => !o)} accessibilityRole="button" accessibilityLabel={`${Math.round(item.grams)} grams. Change the unit`} hitSlop={6} style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border }}>
          <Text style={{ color: COLORS.fg, fontSize: 14, fontFamily: BG[700] }}>{Math.round(item.grams)} g {food ? '▾' : ''}</Text>
        </Pressable>
      </View>
      {lookAlikes.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[600] }}>Or was it</Text>
          {lookAlikes.map((f) => (<Chip key={f.id} accent={AMBER} onPress={() => onPick(f)}>{f.name}</Chip>))}
        </View>
      ) : null}
      {menu ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip onPress={() => { setMenu(false); onScaleAll(0.5); }}>I ate half</Chip>
          <Chip onPress={() => { setMenu(false); onScaleAll(1 / 3); }}>Shared 3 ways</Chip>
          <Chip accent={COLORS.danger} onPress={() => { setMenu(false); onRemove(); }}>Remove</Chip>
        </View>
      ) : null}
      {open && food ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {units.map((u) => (
              <Chip key={u.unit} active={u.unit === item.unit} onPress={() => onQuantity(u.unit === 'g' ? Math.max(10, Math.round(item.grams)) : 1, u.unit, u.grams)}>{unitLabel(u)}</Chip>
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[700] }}>Fine-tune</Text>
            <Chip onPress={() => onNudge(-10)}>−10 g</Chip>
            <Chip onPress={() => onNudge(10)}>+10 g</Chip>
          </View>
        </View>
      ) : null}
    </View>
  );

  // Swipe left to remove (the same as Remove in the menu); the editor offers Undo for 5 seconds.
  return (
    <Swipeable
      overshootRight={false}
      rightThreshold={60}
      renderRightActions={() => (
        <View style={{ width: 88, backgroundColor: COLORS.danger, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 14, fontFamily: BG[700] }}>Remove</Text>
        </View>
      )}
      onSwipeableOpen={(dir) => dir === 'right' && onRemove()}
    >
      {body}
    </Swipeable>
  );
}

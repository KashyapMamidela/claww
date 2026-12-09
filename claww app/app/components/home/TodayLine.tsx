import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AREA_COLORS, COLORS, BG } from '../../lib/theme';
import type { TodayItem } from '../../lib/todayLine';
import type { MealSlot } from '../../lib/mealPlanView';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { JourneyList, type JourneyStep } from '../ui/JourneyList';

// Polish step 4: Home's Today line (board "Home"). The day as one list in time order on a rail. Done items shrink to a
// tick, the current item carries its buttons, a missed meal keeps As planned / Something else / Skipped.

const G = AREA_COLORS.nutrition;
const B = AREA_COLORS.workouts;

export interface TodayLineProps {
  items: TodayItem[];
  logging: boolean;
  onAteAsPlanned: (slot: MealSlot) => void;
  onSomethingElse: (slot: MealSlot) => void;
  onSkipped: (slot: MealSlot) => void;
  onStart: () => void;
  onPlan: () => void;
}

/** Premium B6: "Now" only within an hour of the meal's time; earlier it is "Next". */
function mealLead(at: number): string {
  const d = new Date();
  const now = d.getHours() * 60 + d.getMinutes();
  return at - now > 60 ? 'Next' : 'Now';
}

export function TodayLine({ items, logging, onAteAsPlanned, onSomethingElse, onSkipped, onStart, onPlan }: TodayLineProps) {
  // Closed by default: only what needs you now (the current item, else the first missed one, else the next one). The
  // arrow opens the whole day. Several missed meals plus buttons made this card taller than a screen.
  const [expanded, setExpanded] = useState(false);
  const focus = items.find((i) => i.state === 'current') ?? items.find((i) => i.state === 'missed') ?? items.find((i) => i.state === 'upcoming') ?? items[items.length - 1];
  const all = items;
  items = expanded || !focus ? all : [focus];
  // What is hidden and still to do: a logged meal is not "more in your day".
  const hidden = all.filter((i) => i.state !== 'done' && !items.includes(i)).length;
  const missedHidden = !expanded ? all.filter((i) => i.state === 'missed' && i.id !== focus?.id).length : 0;
  const mealOrSessionButtons = (it: TodayItem) => (
    <>
      {it.kind === 'meal' && it.slot && it.state === 'current' ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
          {it.hasPlan ? (
            <View style={{ flex: 1 }}>
              <Button variant="primary" accent={G} accentDeep={COLORS.greenDeep} size="md" fullWidth disabled={logging} onPress={() => onAteAsPlanned(it.slot!)}>
                As planned
              </Button>
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <Button variant="secondary" accent={G} size="md" fullWidth onPress={() => onSomethingElse(it.slot!)}>
              Different
            </Button>
          </View>
        </View>
      ) : null}
  
      {it.kind === 'meal' && it.slot && it.state === 'missed' ? (
        <View style={{ gap: 8, marginTop: 4 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {it.hasPlan ? (
              <View style={{ flex: 1 }}>
                <Button variant="primary" accent={G} accentDeep={COLORS.greenDeep} size="md" fullWidth disabled={logging} onPress={() => onAteAsPlanned(it.slot!)}>
                  As planned
                </Button>
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <Button variant="secondary" accent={G} size="md" fullWidth onPress={() => onSomethingElse(it.slot!)}>
                Different
              </Button>
            </View>
          </View>
          <Button variant="ghost" size="sm" fullWidth disabled={logging} onPress={() => onSkipped(it.slot!)}>
            I skipped it
          </Button>
        </View>
      ) : null}
  
      {it.kind === 'session' && (it.state === 'current' || it.state === 'missed') ? (
        <View style={{ flexDirection: 'row', marginTop: 4 }}>
          <Button variant="primary" size="md" onPress={onStart} icon={<Icon name="play" size={14} color="#fff" />}>
            Start
          </Button>
        </View>
      ) : null}
    </>
  );
  return (
    <View style={{ gap: 4 }}>
    {/* Premium H7: the heading sits outside the card with a Plan link, the time has its own column, nodes follow the item's kind. */}
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 4 }}>
      <Text accessibilityRole="header" style={{ color: COLORS.fg, fontSize: 22, lineHeight: 28, letterSpacing: -0.3, fontFamily: BG[800] }}>Today</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Pressable onPress={onPlan} accessibilityRole="button" accessibilityLabel="Open your plan" hitSlop={8} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}>
          <Text style={{ color: COLORS.textMuted, fontSize: 15, fontFamily: BG[700] }}>Plan {'›'}</Text>
        </Pressable>
        <Pressable
          onPress={() => setExpanded((e) => !e)}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={expanded ? 'Show less of today' : 'Show the whole day'}
          hitSlop={4}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={COLORS.textMuted} />
        </Pressable>
      </View>
    </View>
    <JourneyList
      steps={items.map((it): JourneyStep => {
        const color = it.kind === 'meal' ? G : it.kind === 'session' ? B : AREA_COLORS.sleep;
        const missed = it.state === 'missed';
        const open = it.state === 'current' || missed;
        return {
          id: it.id,
          time: it.timeLabel,
          title: it.title,
          color,
          summaryColor: G,
          summary: it.line ? (it.state === 'current' && it.kind === 'meal' ? `${mealLead(it.at)} · ${it.line}` : it.line) : null,
          state: it.state === 'done' ? 'done' : it.state === 'current' ? 'current' : 'upcoming',
          missed,
          dim: it.state === 'done' || (it.state === 'upcoming' && it.kind !== 'sleep'),
          body: open ? mealOrSessionButtons(it) : undefined,
        };
      })}
      footer={
        !expanded && hidden > 0 ? (
          <Pressable onPress={() => setExpanded(true)} accessibilityRole="button" style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' }}>
            <Text style={{ flex: 1, color: COLORS.textMuted, fontSize: 15, fontFamily: BG[400] }}>
              {missedHidden > 0 ? `${missedHidden} more to answer · ${hidden} in the day` : `${hidden} more in your day`}
            </Text>
            <Icon name="chevron-down" size={18} color={COLORS.textMuted} />
          </Pressable>
        ) : null
      }
    />
    </View>
  );
}

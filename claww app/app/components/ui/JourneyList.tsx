import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { COLORS, BG, bg, tint } from '../../lib/theme';
import type { StepState } from '../../lib/journey';
import { Icon } from './Icon';
import { Rise } from './Rise';
import { Surface } from './Surface';

// v2 plan 4b task 2: one list for every "answer these in turn" screen, the rail from Home's Today line.
// Done steps shrink to one line with a pencil, the current step is open with its answer buttons, upcoming steps are one dim line.

export interface JourneyStep {
  id: string;
  title: string;
  /** The one line when done or upcoming (the answer, or what is coming). */
  summary: string | null;
  state: StepState;
  color?: string;
  /** Shown only while the step is open. */
  body?: React.ReactNode;
  editable?: boolean;
  /** Left time column (Home's day list). */
  time?: string;
  /** Open and ringed like the current step, but not "current" (a meal that was missed). */
  missed?: boolean;
  /** Shorter label for the one-line done row. */
  doneTitle?: string;
  /** Colour of the one-line summary when the step is done (defaults to the step colour). */
  summaryColor?: string;
  /** Override the default dimming of done and upcoming steps. */
  dim?: boolean;
}

export interface JourneyListProps {
  steps: JourneyStep[];
  onEdit?: (id: string) => void;
  progress?: { done: number; of: number };
  /** Drawn under the rail inside the card. */
  footer?: React.ReactNode;
  /** Animate the open step in (off when the list re-renders from the outside). */
  rise?: boolean;
}

const DEFAULT = COLORS.blue;

function Node({ state, color, missed }: { state: StepState; color: string; missed?: boolean }) {
  if (state === 'done') {
    return (
      <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="check" size={10} color={COLORS.bg} strokeWidth={3.5} />
      </View>
    );
  }
  if (state === 'current') return <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: color, backgroundColor: tint(color, 0.3), boxShadow: `0px 0px 8px ${tint(color, 0.7)}` } as object} />;
  if (missed) return <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: color }} />;
  return <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: 'rgba(255,255,255,0.22)' }} />;
}

function label(s: JourneyStep): string {
  const t = s.time ? `${s.time} ` : '';
  const tail = s.state === 'done' ? ', done' : s.missed ? ', not done yet' : s.state === 'current' ? ', current' : s.state === 'skipped' ? ', skipped' : '';
  return `${t}${s.title}${s.summary ? `, ${s.summary}` : ''}${tail}`;
}

export function JourneyList({ steps, onEdit, progress, footer, rise = false }: JourneyListProps) {
  return (
    <Surface padding={16}>
      {progress ? (
        <Text accessibilityLabel={`${progress.done} of ${progress.of} answered`} style={{ color: COLORS.textMuted, fontSize: 13, letterSpacing: 0.6, marginBottom: 10, fontVariant: ['tabular-nums'], fontFamily: BG[700] }}>
          {progress.done} of {progress.of}
        </Text>
      ) : null}
      <View accessibilityRole="list">
        {steps.map((s, idx) => {
          const color = s.color ?? DEFAULT;
          const last = idx === steps.length - 1;
          const open = s.state === 'current' || !!s.missed;
          const dim = s.dim ?? (s.state === 'done' || s.state === 'skipped' || (s.state === 'upcoming' && !s.missed));
          // Done rows are one line: "label · value" with the pencil at the end.
          const oneLine = s.state === 'done' && !!s.summary && s.time === undefined;
          const canEdit = !!onEdit && !!s.editable && s.state === 'done';
          const body = open && s.body ? (rise ? <Rise i={0}>{s.body}</Rise> : s.body) : null;
          return (
            <View key={s.id} style={{ flexDirection: 'row', gap: 10 }} accessibilityLabel={label(s)}>
              {s.time !== undefined ? <Text style={{ width: 44, color: COLORS.textMuted, fontSize: 13, lineHeight: 20, paddingTop: 2, fontVariant: ['tabular-nums'], fontFamily: BG[400] }}>{s.time}</Text> : null}
              <View style={{ alignItems: 'center', width: 16 }}>
                <View style={{ marginTop: 3 }}>
                  <Node state={s.state} color={color} missed={s.missed} />
                </View>
                {!last ? <View style={{ flex: 1, width: 2, marginTop: 4, backgroundColor: 'rgba(255,255,255,0.10)', minHeight: 14 }} /> : null}
              </View>
              <View style={{ flex: 1, paddingBottom: last ? 0 : 16, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text numberOfLines={oneLine ? 1 : undefined} style={{ color: dim ? COLORS.textMuted : COLORS.fg, fontSize: open ? 17 : 15, flexShrink: 1, flexGrow: oneLine ? 1 : 0, fontFamily: bg(open ? '800' : '600') }}>{oneLine ? s.doneTitle ?? s.title : s.title}</Text>
                  {oneLine ? <Text numberOfLines={1} style={{ flexShrink: 0, maxWidth: '55%', textAlign: 'right', color: s.summaryColor ?? color, fontSize: 15, fontFamily: BG[600] }}>{s.summary}</Text> : null}
                  {canEdit ? (
                    <Pressable onPress={() => onEdit!(s.id)} accessibilityRole="button" accessibilityLabel={`Change ${s.title}`} hitSlop={6} style={{ minWidth: 44, minHeight: 44, marginVertical: -12, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="pencil" size={16} color={COLORS.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
                {s.summary && !oneLine ? (
                  <Text style={{ color: s.state === 'done' ? s.summaryColor ?? color : s.state === 'current' ? '#C4C4CC' : COLORS.textMuted, fontSize: 15, lineHeight: 20, fontFamily: BG[400] }} numberOfLines={open ? 3 : 1}>
                    {s.summary}
                  </Text>
                ) : null}
                {body}
              </View>
            </View>
          );
        })}
      </View>
      {footer}
    </Surface>
  );
}

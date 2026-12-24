import { PeekCard } from './ui/PeekCard';
import React, { useEffect, useState } from 'react';
import { localDateKey } from '../lib/sessionPrescription';
import { sessionNumbers, type FinishedSession } from '../lib/finishedSessionMath';
import { getFinishedSession } from '../lib/finishedSessions';
import { sessionName } from '../lib/format';
import { Surface } from './ui/Surface';
import { Text, TouchableOpacity, View } from 'react-native';
import { AREA_COLORS, COLORS, FONT, BG, bg } from '../lib/theme';
import { getDaySessionLogs, type PlanDay, type WorkoutDayEvent } from '../lib/data';
import { summarizeSession, type LoggedSetRow } from '../lib/workoutDayState';
import { getNextTimeDecisions, type NextTimeDecision } from '../lib/adaptiveData';
import { nextTimeMark } from '../lib/nextTimeMarks';
import { PenMark } from './ui/PenMark';
import { SectionHeader } from './ui/SectionHeader';
import { Icon } from './ui/Icon';
import { Button } from './ui/Button';
import { Skeleton } from './ui/Skeleton';
import { SessionDetailModal } from './SessionDetailModal';

function formatWhen(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `${date} · ${time}`;
}

function formatVolume(kg: number): string {
  return kg >= 1000 ? `${(kg / 1000).toFixed(1)}K` : String(Math.round(kg));
}

export interface CompletedDayCardProps {
  userId: string;
  day: PlanDay;
  event: WorkoutDayEvent;
  /** The day's planned sets from today's prescription; the plan's own numbers when absent. */
  plannedSets?: number;
}

/** Shown instead of Begin Workout when the selected day was completed. */
export function CompletedDayCard({ userId, day, event, plannedSets: plannedOverride }: CompletedDayCardProps) {
  const [rows, setRows] = useState<LoggedSetRow[] | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [decisions, setDecisions] = useState<NextTimeDecision[]>([]);

  // V2 PHASE 7.3: what the engine decided for next time, saved when this session ended.
  useEffect(() => {
    let cancelled = false;
    const from = new Date(event.createdAt);
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(to.getDate() + 1);
    getNextTimeDecisions(userId, from.toISOString(), to.toISOString(), day.exercises.map((ex) => ex.name)).then((d) => {
      if (!cancelled) setDecisions(d);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, event.createdAt, day]);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    getDaySessionLogs(userId, event.createdAt, day.exercises.map((ex) => ex.name)).then((r) => {
      if (!cancelled) setRows(r);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, event.createdAt, day]);

  const summary = rows ? summarizeSession(rows) : null;
  const plannedSets = plannedOverride ?? day.exercises.reduce((s, ex) => s + ex.sets, 0);
  // v2 plan 2 (B2, R35, R36): the Done card's recorded numbers win over ones computed from today's plan.
  const [finished, setFinished] = useState<FinishedSession | null>(null);
  useEffect(() => {
    let cancelled = false;
    getFinishedSession(userId, localDateKey(new Date(event.createdAt)), day.focus).then((f) => {
      if (!cancelled) setFinished(f);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, event.createdAt, day.focus]);
  const nums = summary ? sessionNumbers(finished, { minutes: summary.durationMinutes, setsDone: summary.setsDone, setsPlanned: plannedSets }) : null;
  const marks = summary
    ? decisions.flatMap((d) => {
        const m = nextTimeMark(d, summary.exercises.find((ex) => ex.name === d.exerciseName)?.sets ?? []);
        return m ? [m] : [];
      })
    : [];

  return (
    <Surface radius={20} padding={16} borderColor={COLORS.greenBorder}>
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="check-circle-2" size={18} color={COLORS.green} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.green, fontSize: 15, fontFamily: BG[800] }}>Completed</Text>
          <Text style={{ color: COLORS.textMuted, fontSize: 11, marginTop: 1, fontFamily: BG[400] }}>{formatWhen(event.createdAt)}</Text>
        </View>
      </View>

      {!summary ? (
        <View style={{ gap: 8 }}>
          <Skeleton height={44} borderRadius={12} />
          <Skeleton height={60} borderRadius={12} />
        </View>
      ) : (
        <>
          {(() => {
            const tiles = [
              { label: 'SETS', value: `${nums!.setsDone}`, sub: `of ${nums!.setsPlanned} planned` },
              { label: 'VOLUME', value: formatVolume(summary.totalVolumeKg), sub: 'kg' },
              {
                label: 'DURATION',
                value: nums!.minutes !== null ? `${nums!.minutes}` : '—',
                sub: nums!.minutes === null ? 'not enough sets' : finished ? 'min' : 'min, first to last set',
              },
            ];
            const row = (list: typeof tiles) => (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {list.map((s) => (
                  <View key={s.label} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 9 }}>
                    <Text style={{ color: COLORS.textMuted, fontSize: 11, letterSpacing: 0.6, fontFamily: BG[700] }}>{s.label}</Text>
                    <Text style={{ color: '#fff', fontSize: 17, fontVariant: ['tabular-nums'], marginTop: 2, fontFamily: BG[800] }}>{s.value}</Text>
                    <Text style={{ color: COLORS.textFaint, fontSize: 11, marginTop: 1, fontFamily: BG[400] }}>{s.sub}</Text>
                  </View>
                ))}
              </View>
            );
            // Simple hides the VOLUME tile; hold the stats to peek at it.
            return <PeekCard simple={row(tiles.filter((t) => t.label !== 'VOLUME'))} detailed={row(tiles)} />;
          })()}

          {summary.exercises.length === 0 ? (
            <Text style={{ color: COLORS.textMuted, fontSize: 13, lineHeight: 18, fontFamily: BG[400] }}>
              No sets were found for this day's exercises on that date.
            </Text>
          ) : (
            <View style={{ gap: 6 }}>
              {summary.exercises.map((ex) => (
                <View key={ex.name} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                  <Text style={{ color: '#fff', fontSize: 13, flex: 1, fontFamily: BG[700] }} numberOfLines={1}>
                    {ex.name}
                  </Text>
                  <Text style={{ color: '#A1A1AA', fontSize: 13, fontFamily: BG[400] }} numberOfLines={1}>
                    {ex.sets.map((s) => (s.weight > 0 ? `${s.reps}×${s.weight}` : `${s.reps}`)).join(', ')}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {marks.length > 0 ? (
            <View style={{ gap: 14, paddingTop: 4 }}>
              <SectionHeader>Next time</SectionHeader>
              {marks.map((m, i) => (
                <View key={m.item} style={i > 0 ? { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 12 } : undefined}>
                  <PenMark area="workout" item={m.item} oldValue={m.oldValue} newValue={m.newValue} note={m.note} reason={m.reason} showLabel={false} actions={false} />
                </View>
              ))}
            </View>
          ) : null}

          <Button variant="ghost" fullWidth onPress={() => setDetailOpen(true)} icon={<Icon name="layout-grid" size={14} color="#A1A1AA" />}>
            View full session
          </Button>
        </>
      )}

      <SessionDetailModal visible={detailOpen} title={`${day.day} · ${sessionName(day.focus)}`} rows={rows ?? []} onClose={() => setDetailOpen(false)} />
    </View>
    </Surface>
  );
}

export interface SkippedDayCardProps {
  day: PlanDay;
  event: WorkoutDayEvent;
  onDoToday: () => void;
  onKeepToday: () => void;
}

/** Shown instead of Begin Workout when the selected day was skipped. */
export function SkippedDayCard({ day, event, onDoToday, onKeepToday }: SkippedDayCardProps) {
  return (
    <Surface radius={20} padding={16} borderColor={COLORS.dangerBorder}>
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="x" size={18} color={COLORS.danger} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.danger, fontSize: 15, fontFamily: BG[800] }}>Skipped</Text>
          <Text style={{ color: COLORS.textMuted, fontSize: 11, marginTop: 1, fontFamily: BG[400] }}>{formatWhen(event.createdAt)}</Text>
        </View>
      </View>
      <Text style={{ color: '#A1A1AA', fontSize: 13, lineHeight: 18, fontFamily: BG[400] }}>
        {sessionName(day.focus)} · {day.exercises.length} exercise{day.exercises.length === 1 ? '' : 's'}
      </Text>
      <View style={{ gap: 8 }}>
        <Button variant="primary" accent={COLORS.blue} accentDeep={COLORS.blueDeep} fullWidth onPress={onDoToday} icon={<Icon name="play" size={14} color="#fff" />}>
          Do it today
        </Button>
        <Button variant="ghost" fullWidth onPress={onKeepToday}>
          Keep today's plan
        </Button>
      </View>
    </View>
    </Surface>
  );
}

export interface MissedDayCardProps {
  day: PlanDay;
  /** The date this plan day was scheduled for (this week). */
  date: Date;
  onDoToday: () => void;
  onKeepToday: () => void;
}

/** Shown instead of Begin Workout when a planned weekday passed with nothing logged. It never pretends the past day can still be begun. */
export function MissedDayCard({ day, date, onDoToday, onKeepToday }: MissedDayCardProps) {
  return (
    <Surface radius={20} padding={16} borderColor={COLORS.dangerBorder}>
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="x" size={18} color={COLORS.danger} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.danger, fontSize: 15, fontFamily: BG[800] }}>Missed</Text>
          <Text style={{ color: COLORS.textMuted, fontSize: 11, marginTop: 1, fontFamily: BG[400] }}>
            {date.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}
          </Text>
        </View>
      </View>
      <Text style={{ color: '#A1A1AA', fontSize: 13, lineHeight: 18, fontFamily: BG[400] }}>
        {sessionName(day.focus)} · {day.exercises.length} exercise{day.exercises.length === 1 ? '' : 's'}. Nothing was logged for this day.
      </Text>
      {/* Premium B4: "Do it today" lives on the session card above, so this card only offers the other choice. */}
      <Button variant="ghost" fullWidth onPress={onKeepToday}>
        Keep today's plan
      </Button>
      <Text style={{ color: COLORS.textFaint, fontSize: 13, fontFamily: BG[400] }}>Either way, {day.day} stays marked as missed.</Text>
    </View>
    </Surface>
  );
}

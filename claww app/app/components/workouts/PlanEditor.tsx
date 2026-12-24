import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BodyMap, type Muscle, type MuscleIntensity } from '../BodyMap';
import { BottomSheet } from '../ui/BottomSheet';
import { Icon } from '../ui/Icon';
import { Surface } from '../ui/Surface';
import { useToast } from '../ui/Toast';
import { WeekStripView } from './WeekStripView';
import { EditRows, type DayDrag, type EditRow } from './EditRows';
import { COLORS, BG, FONT_HAND } from '../../lib/theme';
import { HEADER_CONTENT_HEIGHT } from '../../lib/theme';
import { setDone } from '../../lib/haptics';
import { getProfile, type Profile, type WorkoutDayEvent, type WorkoutRow } from '../../lib/data';
import { weekStrip } from '../../lib/weekStrip';
import { sessionName } from '../../lib/format';
import { daySummary } from '../../lib/sessionPrescription';
import { WEEKDAY_NAMES, weekdayIndex } from '../../lib/trainingWeek';
import { beginEdit, change, clearDay, insertExercise, isChanged, movePreview, moveExercise, moveToDay, removeExercise, undo, type EditState } from '../../lib/planEditState';
import { fixExercise, lostMuscles, scoreProfileFrom, toFilled } from '../../lib/planEditModel';
import { clearDraft, loadDraft, loadEditCatalog, saveDraft, saveEditedPlan } from '../../lib/planEditData';
import { planVerdict, type BodyMuscle } from '../../../supabase/functions/_shared/planEdit';
import { fixesForMuscle, type MuscleFix } from '../../../supabase/functions/_shared/planFixes';
import { planScore } from '../../../supabase/functions/_shared/planScore';
import type { CatalogRow } from '../../../supabase/functions/_shared/planTree';

// Task 8 (Part 1): the Train week, editable in place. The body map is the verdict (blue covered, amber light), a tap on
// an amber muscle gives one ready-made fix, rows reorder and swipe away, every change saves a local draft at once and can
// be undone one step at a time, and Done writes the plan as a new row (the old one stays as history).

const BLUE = COLORS.blue;
const AMBER = COLORS.amber;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

interface Props {
  userId: string;
  workout: WorkoutRow;
  events: WorkoutDayEvent[];
  selectedDay: number;
  onSelectDay: (i: number) => void;
  /** Leaves edit mode; the saved row when Done wrote one. */
  onExit: (saved?: WorkoutRow) => void;
}

// A gap muscle that only shows on the back view: the headline says so and the Back button gets a dot.
const BACK_ONLY: BodyMuscle[] = ['hamstrings', 'glutes', 'calves'];
// Where the bubble's pointer sits, from the figure's centre (px): arms and shoulders are off to the side.
const POINTER_X: Partial<Record<BodyMuscle, number>> = { biceps: -58, triceps: -58, shoulders: -42, chest: -18, back: -18, calves: -20, quads: -20, hamstrings: -20, glutes: -16 };

interface Bubble {
  muscle: BodyMuscle;
  line: string;
  fixes: MuscleFix[];
  others: boolean;
}

export function PlanEditor({ userId, workout, events, selectedDay, onSelectDay, onExit }: Props) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [es, setEs] = useState<EditState | null>(null);
  const esRef = useRef<EditState | null>(null);
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [back, setBack] = useState(false);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [lastEdited, setLastEdited] = useState(selectedDay);
  const [saving, setSaving] = useState(false);
  const lastMusclePress = useRef(0);
  const [bodyBox, setBodyBox] = useState({ y: 0, h: 236 });
  const [width, setWidth] = useState(0);
  const stripRef = useRef<View>(null);
  const stripRect = useSharedValue({ x: 0, y: 0, w: 0, h: 0 });
  const dropTarget = useSharedValue(-1);

  useEffect(() => {
    let live = true;
    (async () => {
      const [draft, cat, prof] = await Promise.all([loadDraft(userId, workout.id), loadEditCatalog(), getProfile(userId)]);
      if (!live) return;
      const start = draft && isChanged(draft) ? draft : beginEdit(workout.plan);
      esRef.current = start;
      setEs(start);
      setCatalog(cat);
      setProfile(prof);
    })();
    return () => { live = false; };
  }, [userId, workout.id, workout.plan]);

  const commit = useCallback((s: EditState) => {
    esRef.current = s;
    setEs(s);
    saveDraft(userId, workout.id, s);
  }, [userId, workout.id]);

  const doUndo = useCallback(() => {
    const cur = esRef.current;
    const u = cur && undo(cur);
    if (u) { commit(u.state); setNewKey(null); }
  }, [commit]);

  const edit = useCallback((next: Parameters<typeof change>[1], label: string, day: number, undoable = true) => {
    const cur = esRef.current;
    if (!cur) return;
    const s = change(cur, next, label);
    if (s === cur) return;
    commit(s);
    setLastEdited(day);
    setBubble(null);
    if (undoable) toast.show({ message: label, actionLabel: 'Undo', onAction: doUndo, silent: true });
  }, [commit, doUndo, toast]);

  const plan = es?.plan ?? workout.plan;
  const { profile: sp, goal } = useMemo(() => scoreProfileFrom(profile), [profile]);
  const filled = useMemo(() => toFilled(plan, workout.blueprint_id, catalog), [plan, workout.blueprint_id, catalog]);
  const verdict = useMemo(() => planVerdict(filled, sp, goal, catalog), [filled, sp, goal, catalog]);
  const startVerdict = useMemo(() => planVerdict(toFilled(es?.start ?? workout.plan, workout.blueprint_id, catalog), sp, goal, catalog), [es?.start, workout, sp, goal, catalog]);
  const lost = useMemo(() => lostMuscles(startVerdict, verdict), [startVerdict, verdict]);
  const dayLabels = plan.days.map((d) => d.day);
  const day = Math.min(selectedDay, plan.days.length - 1);
  const dayPlan = plan.days[day];

  const intensities: MuscleIntensity[] = verdict.muscles.map((m) =>
    m.state === 'gap' ? { muscle: m.muscle as Muscle, intensity: 1, color: AMBER, glow: true } : m.state === 'covered' ? { muscle: m.muscle as Muscle, intensity: 0.75, color: BLUE } : { muscle: m.muscle as Muscle, intensity: 0 },
  );

  const hiddenGap = !back && verdict.gaps.some((g) => BACK_ONLY.includes(g));
  const headline = hiddenGap ? `${verdict.headline} · see the back` : verdict.headline;
  const flip = () => { setBubble(null); setBack((b) => !b); };

  const onMuscle = (muscle: Muscle) => {
    lastMusclePress.current = Date.now();
    const v = verdict.muscles.find((m) => m.muscle === muscle);
    if (!v) return;
    const numbers = v.target === null ? `${cap(muscle)} · ${v.sets} sets` : v.state === 'gap' && v.sets >= v.target ? `${cap(muscle)} · ${v.sets} sets on ${v.days} day${v.days === 1 ? '' : 's'}` : `${cap(muscle)} · ${v.sets} of ${v.target} sets`;
    if (v.state !== 'gap') {
      setBubble({ muscle, line: `${numbers} · ${v.state === 'covered' ? 'covered' : 'not trained yet'}`, fixes: [], others: false });
      return;
    }
    const fixes = fixesForMuscle(filled, muscle, sp, goal, catalog, dayLabels);
    setBubble({ muscle, line: `${numbers} this week`, fixes, others: false });
  };

  const applyFix = (fix: MuscleFix) => {
    const label = `Added ${fix.exercise.name} to ${dayLabels[fix.dayIndex] ?? 'the plan'}`;
    onSelectDay(fix.dayIndex);
    setNewKey(`${fix.exercise.name}#0`);
    setDone();
    edit(insertExercise(plan, fix.dayIndex, fix.position, fixExercise(fix)), label, fix.dayIndex);
  };

  const strip = useMemo(() => weekStrip(plan.days, events, new Date()), [plan.days, events]);
  // Part 2: dragging a row onto another weekday of the week strip (only for a plan whose days are weekdays).
  const muscleOf = useMemo(() => { const m = new Map(catalog.map((e) => [e.name, e.primary_muscle ?? null])); return (n: string) => m.get(n) ?? null; }, [catalog]);
  const moveRowToDay = (i: number, weekday: number) => {
    const name = dayPlan?.exercises[i]?.name;
    if (!name) return;
    const muscle = muscleOf(name);
    const m = moveToDay(plan, day, i, weekday, muscle ? cap(muscle) : undefined);
    if (!m) return;
    const before = m.plan.days[m.dayIndex].exercises.slice(0, m.position).filter((e) => e.name === name).length;
    onSelectDay(m.dayIndex);
    setNewKey(`${name}#${before}`);
    edit(m.plan, `Moved ${name} to ${WEEKDAY_NAMES[weekday]}`, m.dayIndex);
  };
  const here = dayPlan ? weekdayIndex(dayPlan.day) : null;
  const dayDrag: DayDrag | null = strip
    ? {
        target: dropTarget,
        stripRect,
        measureStrip: () => stripRef.current?.measureInWindow((x, y, w, h) => { stripRect.value = { x, y, w, h: Math.min(h, 96) }; }),
        targets: strip.cells.filter((c) => c.weekday !== here).map((c) => ({ weekday: c.weekday, name: WEEKDAY_NAMES[c.weekday] })),
        previewFor: (i, w) => movePreview(plan, day, i, w, muscleOf),
        onMoveToDay: moveRowToDay,
      }
    : null;

  const rows: EditRow[] = useMemo(() => {
    const seen: Record<string, number> = {};
    const byName = new Map(catalog.map((e) => [e.name, e]));
    return (dayPlan?.exercises ?? []).map((e) => {
      const n = seen[e.name] ?? 0;
      seen[e.name] = n + 1;
      const row = byName.get(e.name);
      const role = (e as { role?: string }).role ?? row?.role;
      return { key: `${e.name}#${n}`, name: e.name, sub: [row?.primary_muscle ? cap(row.primary_muscle) : null, role === 'main' ? 'big lift' : null].filter(Boolean).join(' · ') || 'Exercise', setsText: `${e.sets} sets` };
    });
  }, [dayPlan, catalog]);

  // The same name and the same minutes formula as the Train hero (sessionName, daySummary).
  const minutes = dayPlan ? daySummary(dayPlan.exercises, null).minutes : 0;

  const done = async () => {
    const cur = esRef.current;
    if (!cur || saving) return;
    if (!isChanged(cur)) {
      clearDraft(userId, workout.id);
      onExit();
      return;
    }
    setSaving(true);
    const { outcome, workout: saved } = await saveEditedPlan(userId, cur.plan, workout);
    setSaving(false);
    if (outcome === 'failed') {
      toast.show({ message: 'Could not save the plan. Your edits are still here.', silent: true });
      return;
    }
    clearDraft(userId, workout.id);
    toast.show({ message: 'Plan updated · old one kept in Plan history', silent: true });
    onExit(saved);
  };

  const score = useMemo(() => {
    if (!balanceOpen) return null;
    const now = planScore(filled, sp, goal, catalog);
    const before = planScore(toFilled(es?.start ?? workout.plan, workout.blueprint_id, catalog), sp, goal, catalog).score;
    return { ...now, before };
  }, [balanceOpen, filled, es?.start, workout, sp, goal, catalog]);

  if (!es) return <View style={{ flex: 1, backgroundColor: '#050505' }} />;
  const lostNote = lost[0] && lastEdited === day ? verdict.muscles.find((m) => m.muscle === lost[0]) : null;

  return (
    <View style={{ flex: 1, backgroundColor: '#050505' }}>
      <ScrollView scrollEnabled={!dragging} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: insets.top + HEADER_CONTENT_HEIGHT + 8, paddingBottom: 140 }}>
       <View style={{ gap: 12 }} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        {/* A light scrim behind the bubble; a tap anywhere outside closes it. The body stays above it, so a muscle tap still works. */}
        {bubble ? <Pressable onPress={() => setBubble(null)} accessibilityRole="button" accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.38)', zIndex: 1, margin: -16, marginTop: -400, marginBottom: -140 }]} /> : null}
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={{ color: COLORS.fg, fontSize: 22, fontFamily: BG[800] }}>Your week</Text>
            <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[500] }}>Editing · changes save as you go</Text>
          </View>
          {es.past.length > 0 ? (
            <Pressable onPress={doUndo} accessibilityRole="button" accessibilityLabel="Undo the last change" style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' }}>
              <Text style={{ color: '#93C5FD', fontSize: 15, fontFamily: BG[700] }}>Undo</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={done} disabled={saving} accessibilityRole="button" accessibilityLabel="Done editing" style={{ minHeight: 44, paddingHorizontal: 20, borderRadius: 999, backgroundColor: BLUE, justifyContent: 'center', opacity: saving ? 0.6 : 1 }}>
            <Text style={{ color: '#fff', fontSize: 15, fontFamily: BG[800] }}>Done</Text>
          </Pressable>
        </View>

        {/* The body is the verdict */}
        <View onLayout={(e: LayoutChangeEvent) => setBodyBox({ y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height })} style={{ flexDirection: 'row', alignItems: 'flex-start', minHeight: 236, zIndex: 2 }}>
          <View style={{ flex: 1, paddingTop: 4 }}>
            <Pressable onPress={() => setBalanceOpen(true)} accessibilityRole="button" accessibilityLabel={`${headline}. Open plan balance`} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ color: COLORS.fg, fontSize: 18, fontFamily: BG[800] }}>{headline}</Text>
              <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[500] }}>{verdict.sub}</Text>
            </Pressable>
          </View>
          <Pressable
            onPress={() => setTimeout(() => { if (Date.now() - lastMusclePress.current > 150) flip(); }, 60)}
            accessibilityRole="button"
            accessibilityLabel={back ? 'Body, back view. Tap to show the front' : 'Body, front view. Tap to show the back'}
          >
            <BodyMap muscles={intensities} height={236} views={back ? 'back' : 'front'} onMusclePress={onMuscle} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'flex-end', paddingTop: 4 }}>
            <Pressable onPress={flip} accessibilityRole="button" accessibilityLabel={back ? 'Show front' : hiddenGap ? 'Show back. A light muscle is on the back' : 'Show back'} style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: COLORS.borderStrong, justifyContent: 'center' }}>
              <Text style={{ color: COLORS.textMuted, fontSize: 12, fontFamily: BG[700] }}>{back ? 'Front ⇄' : 'Back ⇄'}</Text>
              {hiddenGap ? <View style={{ position: 'absolute', top: 4, right: 4, width: 8, height: 8, borderRadius: 4, backgroundColor: AMBER }} /> : null}
            </Pressable>
          </View>
        </View>
        {/* Each muscle as a button for screen readers: "Quads, 3 of 10 sets, light" */}
        <View style={{ height: 0 }}>
          {verdict.muscles.map((m) => (
            <Pressable key={m.muscle} onPress={() => onMuscle(m.muscle as Muscle)} accessibilityRole="button" accessibilityLabel={m.label} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
          ))}
        </View>

        {/* The week */}
        {strip ? (
          <View ref={stripRef} collapsable={false}>
            <WeekStripView strip={strip} selectedPlanIndex={day} onSelect={(i) => { setMenuOpen(false); onSelectDay(i); }} editing hover={dropTarget} />
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
            {plan.days.map((d, i) => (
              <Pressable key={`${d.day}-${i}`} onPress={() => onSelectDay(i)} accessibilityRole="button" accessibilityState={{ selected: i === day }} style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 100, justifyContent: 'center', backgroundColor: i === day ? BLUE : '#151517', borderWidth: 1, borderColor: i === day ? BLUE : COLORS.borderStrong }}>
                <Text style={{ color: '#fff', fontSize: 14, fontFamily: BG[700] }}>{d.day}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {/* The selected day */}
        {dayPlan ? (
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: COLORS.fg, fontSize: 15, fontFamily: BG[800] }}>{dayPlan.day} · {sessionName(dayPlan.focus)}</Text>
                <Text style={{ color: COLORS.textMuted, fontSize: 12, fontFamily: BG[500] }}>{dayPlan.exercises.length} exercise{dayPlan.exercises.length === 1 ? '' : 's'} · ~{minutes} min</Text>
              </View>
              <Pressable onPress={() => setMenuOpen((v) => !v)} accessibilityRole="button" accessibilityLabel={`${dayPlan.day} options`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="more-horizontal" size={20} color={COLORS.textMuted} />
              </Pressable>
            </View>
            {menuOpen ? (
              <Pressable
                onPress={() => { setMenuOpen(false); edit(clearDay(plan, day), `Cleared ${dayPlan.day}`, day); }}
                accessibilityRole="button"
                style={{ alignSelf: 'flex-end', minHeight: 44, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: COLORS.borderStrong, justifyContent: 'center', marginBottom: 8 }}
              >
                <Text style={{ color: COLORS.fg, fontSize: 14, fontFamily: BG[700] }}>Clear this day</Text>
              </Pressable>
            ) : null}
            <EditRows
              rows={rows}
              newKey={newKey}
              setDragging={setDragging}
              dayDrag={dayDrag}
              onMove={(from, to) => edit(moveExercise(plan, day, from, to), `Moved ${dayPlan.exercises[from]?.name ?? 'exercise'}`, day, false)}
              onRemove={(i) => edit(removeExercise(plan, day, i), `Removed ${dayPlan.exercises[i]?.name ?? 'exercise'}`, day)}
            />
            {dayPlan.exercises.length === 0 ? <Text style={{ color: COLORS.textMuted, fontSize: 14, fontFamily: BG[500], paddingVertical: 12 }}>Nothing on this day yet. Tap an amber muscle to add something.</Text> : null}
            {lostNote ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, marginLeft: 2 }}>
                <Text style={{ color: COLORS.pen, fontSize: 19, fontFamily: FONT_HAND, textDecorationLine: 'underline', textDecorationColor: AMBER }}>{lostNote.muscle} {lostNote.sets} of {lostNote.target} sets</Text>
                <Text style={{ color: COLORS.textMuted, fontSize: 19, fontFamily: FONT_HAND }}>· tap the body</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        {/* The fix, or one line of facts: anchored under the body, over the page (it never pushes the week down) */}
        {bubble ? (
          <View style={{ position: 'absolute', left: 0, right: 0, top: bodyBox.y + bodyBox.h - 2, zIndex: 3 }}>
            <View style={{ position: 'absolute', top: -2, left: Math.max(14, Math.min(width - 28, width / 2 + (POINTER_X[bubble.muscle] ?? 0) - 7)), width: 14, height: 14, backgroundColor: '#17171A', borderTopWidth: 1, borderLeftWidth: 1, borderColor: COLORS.borderStrong, transform: [{ rotate: '45deg' }], zIndex: 2 }} />
            <Surface radius={22} padding={14}>
            <View style={{ gap: 4 }}>
              <Text style={{ color: bubble.fixes.length ? AMBER : COLORS.textMuted, fontSize: 12, fontFamily: BG[700] }}>{bubble.line}</Text>
              {bubble.fixes.length > 0 ? (
                <>
                  <Text style={{ color: COLORS.fg, fontSize: 17, fontFamily: BG[800] }}>{bubble.fixes[0].title}</Text>
                  <Text style={{ color: COLORS.textMuted, fontSize: 13, lineHeight: 18, fontFamily: BG[400] }}>{bubble.fixes[0].detail}</Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                    <Pressable onPress={() => applyFix(bubble.fixes[0])} accessibilityRole="button" style={{ flex: 1, minHeight: 46, borderRadius: 999, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: '#fff', fontSize: 15, fontFamily: BG[800] }}>Add it</Text>
                    </Pressable>
                    {bubble.fixes.length > 1 ? (
                      <Pressable onPress={() => setBubble({ ...bubble, others: !bubble.others })} accessibilityRole="button" style={{ minHeight: 46, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: COLORS.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: '#E5E5EA', fontSize: 15, fontFamily: BG[700] }}>Other options</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {bubble.others ? bubble.fixes.slice(1, 4).map((f) => (
                    <Pressable key={f.exercise.name} onPress={() => applyFix(f)} accessibilityRole="button" accessibilityLabel={`${f.title}. ${f.detail}`} style={{ minHeight: 48, paddingVertical: 8, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', marginTop: 8 }}>
                      <Text style={{ color: COLORS.fg, fontSize: 15, fontFamily: BG[700] }}>{f.title}</Text>
                      <Text style={{ color: COLORS.textMuted, fontSize: 12, fontFamily: BG[400] }}>{f.detail}</Text>
                    </Pressable>
                  )) : null}
                </>
              ) : bubble.line.includes('this week') ? (
                <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>No exercise fits your equipment and injuries for this one. You can still add one by hand.</Text>
              ) : null}
              <Pressable onPress={() => setBubble(null)} accessibilityRole="button" accessibilityLabel="Close" style={{ alignSelf: 'flex-end', minHeight: 36, justifyContent: 'center' }}>
                <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[600] }}>Close</Text>
              </Pressable>
            </View>
          </Surface>
          </View>
        ) : null}
       </View>
      </ScrollView>

      <BottomSheet visible={balanceOpen} onClose={() => setBalanceOpen(false)}>
        {score ? (
          <View style={{ padding: 20, gap: 14 }}>
            <Text accessibilityRole="header" style={{ color: COLORS.fg, fontSize: 22, fontFamily: BG[800] }}>Plan balance</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
              <Text style={{ color: COLORS.fg, fontSize: 44, fontVariant: ['tabular-nums'], fontFamily: BG[800] }}>{score.score}</Text>
              <Text style={{ color: COLORS.textMuted, fontSize: 13, paddingBottom: 6, fontFamily: BG[500] }}>of 100{score.before !== score.score ? ` · ${score.score > score.before ? 'up' : 'down'} from ${score.before}` : ''}</Text>
            </View>
            {score.parts.map((p) => (
              <View key={p.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', paddingTop: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: COLORS.fg, fontSize: 14, fontFamily: BG[700] }}>{cap(p.name)}</Text>
                  <Text style={{ color: COLORS.textMuted, fontSize: 12, fontFamily: BG[400] }}>{p.problem ?? 'On track'}</Text>
                </View>
                <View style={{ width: 86, height: 6, borderRadius: 9, backgroundColor: '#222227', overflow: 'hidden' }}>
                  <View style={{ width: `${Math.round((p.points / p.max) * 100)}%`, height: 6, backgroundColor: p.points / p.max >= 0.9 ? BLUE : AMBER }} />
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </BottomSheet>
    </View>
  );
}

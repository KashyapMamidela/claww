import React, { memo, useEffect, useId, useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import Animated, { useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { SHAPES, type Shape } from './muscle-map/shapes';
import { COLORS } from '../lib/theme';
import { MUSCLE_IDS, type Muscle } from './muscle-map/muscleIds';

export { MUSCLES, type Muscle } from './muscle-map/muscleIds';

export interface MuscleIntensity {
  muscle: Muscle;
  /** 0..1 — how strongly this muscle is lit. */
  intensity: number;
  /** Task 8: this muscle's own colour (blue for covered, amber for light); falls back to the map's `color`. */
  color?: string;
  /** Task 8: a soft halo around the lit muscle, for the one that needs attention. */
  glow?: boolean;
}

export interface BodyMapProps {
  muscles: MuscleIntensity[];
  /** Height in px; width follows the 2-figure aspect ratio. */
  height?: number;
  color?: string;
  /** Show only the side(s) that contain lit muscles. Default shows both. */
  views?: 'both' | 'front' | 'back';
  /** Which body to draw. Default male. */
  sex?: 'male' | 'female';
  /** Task 8: makes every muscle tappable. Small muscles get a wider hit area than they are drawn. */
  onMusclePress?: (muscle: Muscle) => void;
}

// Open Muscle Map (MIT) drawn on our dark theme: the silhouette shows as thin grooves between muscles.
const SILHOUETTE = '#24252D';
const UNLIT = '#3A3C47';
// At small sizes there are no grooves to show, so the body outline itself must read on dark tiles.
const SILHOUETTE_SMALL = '#3A3C47';

/** Lit muscles ease in over this long when their intensity changes. */
const FADE_MS = 300;
/** Below this height the sculpt gradient is made stronger so lit muscles still look shaded. */
const SCULPT_STRONG_PX = 120;
const AnimatedPath = Animated.createAnimatedComponent(Path);

const VIEWBOX = { both: '0 0 1254 1254', front: '0 0 627 1254', back: '627 0 627 1254' } as const;

/** Which side of the body each muscle is drawn on. */
const FRONT: Muscle[] = ['shoulders', 'chest', 'biceps', 'core', 'quads', 'calves'];
const BACK: Muscle[] = ['shoulders', 'back', 'triceps', 'glutes', 'hamstrings', 'calves'];

/** Below this height the 114 paths turn to mush: draw only the silhouette and the lit muscles. */
const SMALL_PX = 60;

/** Extra hit area (viewBox units, about 6 px on Train) around the muscles that are too small to tap by their drawing. */
const HIT_SLOP: Partial<Record<Muscle, number>> = { biceps: 44, triceps: 44, calves: 44, shoulders: 24, core: 16, glutes: 16, hamstrings: 16, quads: 12 };
const BIG_FIRST: Muscle[] = ['back', 'chest', 'quads', 'hamstrings', 'glutes', 'core', 'shoulders', 'biceps', 'triceps', 'calves'];
const MUSCLE_OF: Record<string, Muscle> = {};
for (const m of Object.keys(MUSCLE_IDS) as Muscle[]) for (const id of MUSCLE_IDS[m]) MUSCLE_OF[id] = m;

const shapeCache = new Map<string, Shape[]>();
function shapesFor(sex: 'male' | 'female', views: 'both' | 'front' | 'back'): Shape[] {
  const key = `${sex}:${views}`;
  let list = shapeCache.get(key);
  if (!list) {
    list = SHAPES[sex].filter((s) => views === 'both' || s.v === (views === 'back' ? 'r' : 'f'));
    shapeCache.set(key, list);
  }
  return list;
}


/** One muscle: a grey base with the lit colour fading in on top. */
function MuscleShape({ shape, alpha, color, glow, gradId, reduced }: { shape: Shape; alpha: number; color: string; glow?: boolean; gradId?: string; reduced: boolean }) {
  const p = useSharedValue(alpha); // starts at its value, so first paint doesn't fade
  useEffect(() => {
    p.set(reduced ? alpha : withTiming(alpha, { duration: FADE_MS }));
  }, [alpha, reduced, p]);
  const litProps = useAnimatedProps(() => ({ fillOpacity: p.get() }));
  const gradProps = useAnimatedProps(() => ({ fillOpacity: Math.min(1, p.get() / 0.35) }));
  return (
    <G transform={shape.t}>
      {shape.p.map(([d, t], j) => <Path key={j} d={d} transform={t} fill={UNLIT} />)}
      {/* A light muscle has to read at a glance: a wide halo, a tighter one, and a crisp edge. */}
      {glow && shape.p.map(([d, t], j) => <Path key={`h${j}`} d={d} transform={t} fill="none" stroke={color} strokeWidth={40} strokeOpacity={0.2} strokeLinejoin="round" />)}
      {glow && shape.p.map(([d, t], j) => <Path key={`i${j}`} d={d} transform={t} fill="none" stroke={color} strokeWidth={20} strokeOpacity={0.42} strokeLinejoin="round" />)}
      {shape.p.map(([d, t], j) => <AnimatedPath key={`l${j}`} d={d} transform={t} fill={color} animatedProps={litProps} />)}
      {glow && shape.p.map(([d, t], j) => <Path key={`e${j}`} d={d} transform={t} fill="none" stroke="#FFD58A" strokeWidth={3} strokeOpacity={0.9} strokeLinejoin="round" />)}
      {gradId && shape.p.map(([d, t], j) => <AnimatedPath key={`g${j}`} d={d} transform={t} fill={`url(#${gradId})`} animatedProps={gradProps} />)}
    </G>
  );
}

/**
 * Front-and-back body map with each major muscle lit by intensity. One component for the
 * player's form strip, the exercise guide, Train and the Tracker's recovery map. Artwork:
 * Open Muscle Map (MIT, components/muscle-map/LICENSE); a rendered realistic body replaces it later.
 */
function BodyMapBase({ muscles, height = 64, color = COLORS.blue, views = 'both', sex = 'male', onMusclePress }: BodyMapProps) {
  const gradId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const fills = useMemo(() => {
    // id -> fill opacity (0 = not lit). Every muscle the caller passes is listed, so it can fade in later.
    const byId = new Map<string, { a: number; color: string; glow: boolean }>();
    for (const m of muscles) {
      const i = Math.max(0, Math.min(1, m.intensity));
      const a = i <= 0 ? 0 : 0.35 + 0.65 * i;
      for (const id of MUSCLE_IDS[m.muscle]) {
        if (!byId.has(id) || a > (byId.get(id)?.a ?? 0)) byId.set(id, { a, color: m.color ?? color, glow: !!m.glow && a > 0 });
      }
    }
    return byId;
  }, [muscles, color]);
  const reduced = useReducedMotion();
  const strong = height < SCULPT_STRONG_PX;

  const small = height < SMALL_PX;
  const width = views === 'both' ? height : height / 2;
  const shapes = shapesFor(sex, views);
  const label = useMemo(() => {
    const lit = muscles.filter((m) => m.intensity > 0).map((m) => m.muscle);
    return lit.length ? `Body map, ${lit.join(', ')} highlighted` : 'Body map';
  }, [muscles]);

  return (
    <View style={{ width, height }} accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={width} height={height} viewBox={VIEWBOX[views]}>
        <Defs>
          {/* Sculpted look: each lit muscle fades light to dark top to bottom. */}
          <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#fff" stopOpacity={strong ? 0.3 : 0.18} />
            <Stop offset="1" stopColor="#000" stopOpacity={strong ? 0.6 : 0.4} />
          </LinearGradient>
        </Defs>
        {shapes.map((s, i) => {
          const f = s.m ? fills.get(s.m) : undefined;
          if (s.m && f !== undefined) {
            if (small && f.a === 0) return null;
            return <MuscleShape key={i} shape={s} alpha={f.a} color={f.color} glow={f.glow} gradId={small ? undefined : gradId} reduced={reduced} />;
          }
          if (small && s.m) return null;
          // Silhouette, head, hands and feet share one colour so they don't draw the eye.
          const fill = s.m ? UNLIT : small ? SILHOUETTE_SMALL : SILHOUETTE;
          return (
            <G key={i} transform={s.t}>
              {s.p.map(([d, t], j) => <Path key={j} d={d} transform={t} fill={fill} />)}
            </G>
          );
        })}
        {onMusclePress && hitOrder(shapes).map(({ s, i, muscle }) => (
          <G key={`hit${i}`} transform={s.t}>
            {s.p.map(([d, t], j) => (
              <Path key={j} d={d} transform={t} fill="#000" fillOpacity={0.003} stroke="#000" strokeOpacity={0.003} strokeWidth={HIT_SLOP[muscle] ?? 0} strokeLinejoin="round" onPress={() => onMusclePress(muscle)} />
            ))}
          </G>
        ))}
      </Svg>
    </View>
  );
}

/** The tappable shapes, big muscles first so a small one drawn on top of a big one wins the tap. */
function hitOrder(shapes: Shape[]): { s: Shape; i: number; muscle: Muscle }[] {
  return shapes
    .map((s, i) => ({ s, i, muscle: s.m ? MUSCLE_OF[s.m] : undefined }))
    .filter((x): x is { s: Shape; i: number; muscle: Muscle } => !!x.muscle)
    .sort((a, b) => BIG_FIRST.indexOf(a.muscle) - BIG_FIRST.indexOf(b.muscle));
}

export const BodyMap = memo(BodyMapBase);

/** Which body-map views are worth showing for a set of muscles (only the side(s) they're on). */
export function viewsFor(muscles: Muscle[]): 'both' | 'front' | 'back' {
  const onFront = muscles.some((m) => FRONT.includes(m) && m !== 'shoulders' && m !== 'calves');
  const onBack = muscles.some((m) => BACK.includes(m) && m !== 'shoulders' && m !== 'calves');
  if (onFront && !onBack) return 'front';
  if (onBack && !onFront) return 'back';
  return 'both';
}

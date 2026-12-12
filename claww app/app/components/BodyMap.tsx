import React, { memo, useId, useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { SHAPES, type Shape } from './muscle-map/shapes';
import { COLORS } from '../lib/theme';
import { MUSCLE_IDS, type Muscle } from './muscle-map/muscleIds';

export { MUSCLES, type Muscle } from './muscle-map/muscleIds';

export interface MuscleIntensity {
  muscle: Muscle;
  /** 0..1 — how strongly this muscle is lit. */
  intensity: number;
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
}

// Open Muscle Map (MIT) drawn on our dark theme: the silhouette shows as thin grooves between muscles.
const SILHOUETTE = '#24252D';
const UNLIT = '#3A3C47';
const PANEL = '#31333C';
// At small sizes there are no grooves to show, so the body outline itself must read on dark tiles.
const SILHOUETTE_SMALL = '#3A3C47';

const VIEWBOX = { both: '0 0 1254 1254', front: '0 0 627 1254', back: '627 0 627 1254' } as const;

function hexToRgba(hex: string, alpha: number): string {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Which side of the body each muscle is drawn on. */
const FRONT: Muscle[] = ['shoulders', 'chest', 'biceps', 'core', 'quads', 'calves'];
const BACK: Muscle[] = ['shoulders', 'back', 'triceps', 'glutes', 'hamstrings', 'calves'];

/** Below this height the 114 paths turn to mush: draw only the silhouette and the lit muscles. */
const SMALL_PX = 60;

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

/**
 * Front-and-back body map with each major muscle lit by intensity. One component for the
 * player's form strip, the exercise guide, Train and the Tracker's recovery map. Artwork:
 * Open Muscle Map (MIT, components/muscle-map/LICENSE); a rendered realistic body replaces it later.
 */
function BodyMapBase({ muscles, height = 64, color = COLORS.blue, views = 'both', sex = 'male' }: BodyMapProps) {
  const gradId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const fills = useMemo(() => {
    const byId = new Map<string, string>();
    for (const m of muscles) {
      const i = Math.max(0, Math.min(1, m.intensity));
      if (i <= 0) continue;
      const next = hexToRgba(color, 0.35 + 0.65 * i);
      for (const id of MUSCLE_IDS[m.muscle]) {
        if (!byId.has(id) || i >= 0.5) byId.set(id, next);
      }
    }
    return byId;
  }, [muscles, color]);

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
            <Stop offset="0" stopColor="#fff" stopOpacity="0.18" />
            <Stop offset="1" stopColor="#000" stopOpacity="0.4" />
          </LinearGradient>
        </Defs>
        {shapes.map((s, i) => {
          const lit = s.m ? fills.get(s.m) : undefined;
          if (small && s.m !== null && !lit) return null;
          const fill = s.m === null ? (small ? SILHOUETTE_SMALL : SILHOUETTE) : s.m === '' ? PANEL : lit ?? UNLIT;
          return (
            <G key={i} transform={s.t}>
              {s.p.map(([d, t], j) => <Path key={j} d={d} transform={t} fill={fill} />)}
              {lit && !small && s.p.map(([d, t], j) => <Path key={`g${j}`} d={d} transform={t} fill={`url(#${gradId})`} />)}
            </G>
          );
        })}
      </Svg>
    </View>
  );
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

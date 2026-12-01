// NG PHASE 2: pure helpers over a profile row's basic details (no Supabase import, so they're testable).
import { checkBodyStat, type BodyField } from './bodyStats';

interface BasicsRow {
  height: number | null;
  weight: number | null;
  age: number | null;
  gender: string | null;
}

export interface ProfileBasics {
  heightCm: number | null;
  weightKg: number | null;
  age: number | null;
  gender: string | null;
}

export function profileBasics(p: BasicsRow | null): ProfileBasics {
  // v2 plan 1: a stored value outside BODY_LIMITS (old test data, the old 13+ picker) counts as unknown, so setup asks again.
  const ok = (field: BodyField, v: number | null | undefined) => (typeof v === 'number' && checkBodyStat(field, v) === null ? v : null);
  return { heightCm: ok('heightCm', p?.height), weightKg: ok('weightKg', p?.weight), age: ok('age', p?.age), gender: p?.gender ?? null };
}

/** Whether the profile already holds every field a setup step needs, so it can skip asking. */
export function hasBasics(b: ProfileBasics, needs: (keyof ProfileBasics)[]): boolean {
  return needs.every((k) => b[k] !== null);
}

/** "175 cm · 70 kg · 28 yrs" for the fields given, skipping any that are missing. */
export function basicsSummary(b: ProfileBasics, fields: ('heightCm' | 'weightKg' | 'age')[]): string {
  const parts: string[] = [];
  for (const f of fields) {
    const v = b[f];
    if (v === null) continue;
    if (f === 'heightCm') parts.push(`${Math.round(v)} cm`);
    if (f === 'weightKg') parts.push(`${Math.round(v * 10) / 10} kg`);
    if (f === 'age') parts.push(`${v} yrs`);
  }
  return parts.join(' · ');
}

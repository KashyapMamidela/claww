// v2 plan 4: one input layer. Every fact the rules use carries where it came from, how old it is and how sure we are.
// Dependency-free. Rules decide; this only says how far an input can be trusted.

export type Source = 'logged' | 'user' | 'device' | 'estimate';
export interface Fact<T = number | string | boolean> {
  key: string;
  value: T | null;
  source: Source;
  observedAt: string;
  daysOfHistory: number;
  confidence: number; // 0..1
}
export const SOURCE_RANK: Record<Source, number> = { logged: 3, user: 2, device: 1, estimate: 0 };

/** The best fact: highest source rank, then newest. */
export function pickFact<T>(facts: Fact<T>[]): Fact<T> | null {
  let best: Fact<T> | null = null;
  for (const f of facts) {
    if (!best || SOURCE_RANK[f.source] > SOURCE_RANK[best.source] || (f.source === best.source && f.observedAt > best.observedAt)) best = f;
  }
  return best;
}

/** 5 or more of the last 7 nights logged is full confidence, fewer scales down. */
export function sleepConfidence(nightsLoggedOfLast7: number): number {
  return Math.max(0, Math.min(1, nightsLoggedOfLast7 / 5));
}

export function gate(fact: Fact | null, minConfidence: number): boolean {
  return !!fact && fact.confidence >= minConfidence;
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Mean of the last 7 days of weights, ignoring any reading more than 3 kg from the median. Null under 3 points. */
export function weightTrend(points: { at: string; kg: number }[]): Fact<number> | null {
  if (points.length < 3) return null;
  const sorted = [...points].sort((a, b) => a.at.localeCompare(b.at));
  const newest = sorted[sorted.length - 1].at;
  const cutoff = new Date(new Date(newest).getTime() - 6 * 86_400_000).toISOString().slice(0, 10);
  const recent = sorted.filter((p) => p.at.slice(0, 10) >= cutoff);
  const m = median(recent.map((p) => p.kg));
  const kept = recent.filter((p) => Math.abs(p.kg - m) <= 3);
  if (kept.length < 3) return null;
  const mean = kept.reduce((s, p) => s + p.kg, 0) / kept.length;
  return { key: 'weight_kg', value: mean, source: 'logged', observedAt: newest, daysOfHistory: sorted.length, confidence: Math.min(1, kept.length / 5) };
}

export type Signal = { name: 'short_sleep' | 'low_protein' | 'soreness' | 'hard_effort' | 'missed_sessions'; low: boolean; confidence: number };

/** A recovery- or device-driven change needs at least two different signals that are low and trusted. */
export function twoSignals(signals: Signal[], minConfidence = 0.6): boolean {
  return new Set(signals.filter((s) => s.low && s.confidence >= minConfidence).map((s) => s.name)).size >= 2;
}

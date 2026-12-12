/** Recovery map: light the muscles that need rest. 100 = unlit, 60 or lower = fully lit. */
export function fatigueIntensity(score: number): number {
  return Math.max(0, Math.min(1, (100 - score) / 40));
}

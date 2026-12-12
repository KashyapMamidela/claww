/**
 * Recovery map: light the muscles that need rest. 100 = unlit, 90 = about 40 %, 70 or lower = fully lit.
 * Linear from 100 to 70, then eased (exponent 0.83) so a slightly tired muscle already shows.
 */
export function fatigueIntensity(score: number): number {
  const x = Math.max(0, Math.min(1, (100 - score) / 30));
  return Math.pow(x, 0.83);
}

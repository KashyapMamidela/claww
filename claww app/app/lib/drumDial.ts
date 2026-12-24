// Task 10: the drum dial's math, pure so it can be tested. The drum is measured in steps (one step = 2.5 kg, the
// exercise's load increment, or 1 rep); the component turns finger pixels into steps and settles on a whole one.
// Functions are workletized ('worklet') because the gesture calls them on the UI thread.

/** Finger travel for one step. */
export const PX_PER_STEP = 18;
/** A flick never carries more than this many steps past where the finger let go. */
export const MAX_FLICK_STEPS = 4;
/** px/s of release velocity -> px of coast (same 0.08 s projection as the mockup). */
const FLICK_SECONDS = 0.08;

export function pxToSteps(px: number): number {
  'worklet';
  return px / PX_PER_STEP;
}

/** Keeps a value free of 2.5 x 3 style float noise. */
export function roundValue(v: number): number {
  'worklet';
  return Math.round(v * 100) / 100;
}

/** The whole step the drum comes to rest on: where it is, plus the flick (capped), within [minIdx, maxIdx]. */
export function settleIndex(pos: number, velocityPxPerS: number, minIdx: number, maxIdx: number, noMomentum = false): number {
  'worklet';
  const flick = noMomentum ? 0 : Math.max(-MAX_FLICK_STEPS, Math.min(MAX_FLICK_STEPS, pxToSteps(velocityPxPerS * FLICK_SECONDS)));
  return Math.max(minIdx, Math.min(maxIdx, Math.round(pos + flick)));
}

/** A tap on the left half is one step down, on the right half one step up. */
export function tapDirection(x: number, width: number): 1 | -1 {
  'worklet';
  return x < width / 2 ? -1 : 1;
}

/** Value to step index and back; the clamps are the value limits (0 kg, 1 rep) as indices. */
export function toIndex(value: number, step: number, minValue: number, maxValue: number): number {
  'worklet';
  return Math.max(Math.round(minValue / step), Math.min(Math.round(maxValue / step), Math.round(value / step)));
}
export function fromIndex(idx: number, step: number): number {
  'worklet';
  return roundValue(idx * step);
}

/** True when the move from `prev` to `next` reaches or passes the plan's value (the stronger tick: "back to plan"). */
export function crossesPlan(prev: number, next: number, plan: number | null | undefined): boolean {
  'worklet';
  if (plan === null || plan === undefined || prev === next) return false;
  return next === plan || (prev - plan) * (next - plan) < 0;
}

/**
 * The step a tap lands on: one step from the committed (shown) step, left half down and right half up, inside the limits.
 * Based on the shown step, never on the drum's animated position, so a tap can only ever move what the user sees by one.
 */
export function tapIndex(shownIdx: number, x: number, width: number, minIdx: number, maxIdx: number): number {
  'worklet';
  const from = Number.isFinite(shownIdx) ? Math.round(shownIdx) : minIdx;
  return Math.max(minIdx, Math.min(maxIdx, from + tapDirection(x, width)));
}

// Task 10: Simple or Detailed numbers. Under 12 months of training starts on Simple; a mode the user picked is
// stored in personalization_profile.displayMode and never changed by the app afterwards. Pure; the hook is in useDisplayMode.ts.

export type DisplayMode = 'simple' | 'detailed';

export const DETAILED_FROM_MONTHS = 12;

/** Under 12 training months, or unknown, gives Simple. */
export function defaultDisplayMode(trainingMonths: number | null | undefined): DisplayMode {
  return typeof trainingMonths === 'number' && trainingMonths >= DETAILED_FROM_MONTHS ? 'detailed' : 'simple';
}

/** A stored choice beats the default. Anything else stored (old or bad data) counts as no choice. */
export function resolveDisplayMode(stored: unknown, trainingMonths: number | null | undefined): DisplayMode {
  return stored === 'simple' || stored === 'detailed' ? stored : defaultDisplayMode(trainingMonths);
}

/** The personalization_profile to save for a chosen mode (read-modify-write, like stepsGoal). */
export function withDisplayMode<T extends object>(personalization: T | null | undefined, mode: DisplayMode): T & { displayMode: DisplayMode } {
  return { ...(personalization ?? ({} as T)), displayMode: mode };
}

// v2 plan 3 (R79): where a signed-in user starts. The server answers when it can; offline, the last known "onboarding done"
// flag decides, so a flight-mode start never shows onboarding again. No imports, so Vitest can load it.

export type StartRoute = 'app' | 'onboarding' | 'offline';

/** fetched: true/false when the server answered, null when it could not be reached. */
export function startRoute(i: { fetched: boolean | null; cachedComplete: boolean | null }): StartRoute {
  if (i.fetched !== null) return i.fetched ? 'app' : 'onboarding';
  return i.cachedComplete ? 'app' : 'offline';
}

export const onboardedKey = (userId: string): string => `claww.onboarded.${userId}`;

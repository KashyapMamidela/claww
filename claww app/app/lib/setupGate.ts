// v2 plan 3 (R49): what the workout setup screen shows while it waits for the profile. Pure, so the rule is tested.

export const SETUP_LOAD_TIMEOUT_MS = 10_000;

export function setupGate(i: { loading: boolean; waitedMs: number }): 'ready' | 'loading' | 'failed' {
  if (!i.loading) return 'ready';
  return i.waitedMs >= SETUP_LOAD_TIMEOUT_MS ? 'failed' : 'loading';
}

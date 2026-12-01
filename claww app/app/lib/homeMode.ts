// v2 plan 3 fixes: which Home to show. "unknown" (the plan could not be loaded and nothing is saved) is its own state:
// it must never show "Generate my first plan". No imports, so Vitest can load it.

export type HomeMode = 'loading' | 'plan' | 'unknown' | 'empty';

export function homeMode(i: { loading: boolean; hasPlan: boolean; planUnknown: boolean }): HomeMode {
  if (i.loading) return 'loading';
  if (i.hasPlan) return 'plan';
  return i.planUnknown ? 'unknown' : 'empty';
}

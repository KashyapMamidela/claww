// v2 plan 4b task 2: which step of a journey is open. Pure; the list component draws it.

export type StepState = 'done' | 'current' | 'upcoming' | 'skipped';

/**
 * The first unanswered step is current and the rest wait. Answered steps are done. Editing a step reopens only that step:
 * it is current, everything else keeps its own state (later answers stay answered).
 */
export function stepStates(ids: string[], answered: Set<string>, editing: string | null): Record<string, StepState> {
  const out: Record<string, StepState> = {};
  const firstOpen = ids.find((id) => !answered.has(id)) ?? null;
  const focus = editing && ids.includes(editing) ? editing : firstOpen;
  for (const id of ids) {
    if (id === focus) out[id] = 'current';
    else out[id] = answered.has(id) ? 'done' : 'upcoming';
  }
  return out;
}

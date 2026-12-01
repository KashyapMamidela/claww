// v2 plan 2 (B2, R35, R36): a finished session's minutes and sets are what its Done card showed, frozen at the
// finish, so Home and Train can't later show 35 or 37 minutes, or "2 of 13" after an exercise was added.
// Pure: lib/finishedSessions.ts stores these on the phone.

export interface FinishedSession {
  /** Local date the session started, YYYY-MM-DD. */
  date: string;
  focus: string;
  minutes: number;
  setsDone: number;
  setsPlanned: number;
  /** When this session started (ISO): two sessions on one day are told apart, and saving one twice counts once. */
  startedAt?: string;
}

export interface SessionNumbers {
  minutes: number | null;
  setsDone: number;
  setsPlanned: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function toFinished(s: { startedAt: string; focus: string; elapsedSeconds: number; setsCompleted: number; totalSetsPlanned: number }): FinishedSession {
  const d = new Date(s.startedAt);
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    focus: s.focus,
    minutes: Math.max(1, Math.round(s.elapsedSeconds / 60)), // the Done card's own rounding
    setsDone: s.setsCompleted,
    setsPlanned: s.totalSetsPlanned,
    startedAt: s.startedAt,
  };
}

export function finishedKey(userId: string, date: string, focus: string): string {
  return `${userId}|${date}|${focus}`;
}

/** The recorded finish wins; computed numbers are only for sessions finished before this was recorded. */
export function sessionNumbers(finished: FinishedSession | null, computed: SessionNumbers): SessionNumbers {
  return finished ? { minutes: finished.minutes, setsDone: finished.setsDone, setsPlanned: finished.setsPlanned } : computed;
}

/** Keeps every session of a day: the same session saved again replaces its earlier numbers instead of adding to them. */
export function mergeFinished(list: FinishedSession[], next: FinishedSession): FinishedSession[] {
  const kept = next.startedAt ? list.filter((f) => f.startedAt !== next.startedAt) : list;
  return [...kept, next];
}

/** All of a day's sessions as one: minutes and sets add up; the planned sets are the latest session's. */
export function combineFinished(list: FinishedSession[]): FinishedSession | null {
  if (list.length === 0) return null;
  const last = list[list.length - 1];
  return { ...last, minutes: list.reduce((s, f) => s + f.minutes, 0), setsDone: list.reduce((s, f) => s + f.setsDone, 0) };
}

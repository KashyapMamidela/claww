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
  };
}

export function finishedKey(userId: string, date: string, focus: string): string {
  return `${userId}|${date}|${focus}`;
}

/** The recorded finish wins; computed numbers are only for sessions finished before this was recorded. */
export function sessionNumbers(finished: FinishedSession | null, computed: SessionNumbers): SessionNumbers {
  return finished ? { minutes: finished.minutes, setsDone: finished.setsDone, setsPlanned: finished.setsPlanned } : computed;
}

// v2 plan 2 (R13, R2, R9, R15): open screens reload when data they show changes, and at midnight.
import { useEffect, useState } from 'react';
import { affects, subscribeRequestCache } from './requestCache';
import { useDayKey } from './dayKey';

/** A value that changes when a watched table is written or the local day turns over; add it to a loader's deps. */
export function useDataVersion(watched: string[]): string {
  const [n, setN] = useState(0);
  const day = useDayKey();
  const key = watched.join('|');
  useEffect(() => subscribeRequestCache((p) => affects(p, key.split('|')) && setN((x) => x + 1)), [key]);
  return `${day}#${n}`;
}

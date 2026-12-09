import { activeInjuries, loadCeilingPatterns, parseInjuries } from './engine';
import { dateKey } from './planStreak';

/** v2 plan 4: the movement patterns an active injury (including a "Something hurts" tap) forbids adding load to. */
export function injuredPatternsOf(raw: unknown, today: string = dateKey(new Date())): string[] {
  return [...loadCeilingPatterns(activeInjuries(parseInjuries(raw), today))];
}

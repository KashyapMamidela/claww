import { isKnown, type AnswerId, type AnswerState } from './answers';

// Plan 4 task 6: ask the user one missing thing at a time, never nag. Pure; the card saves the answers.

export type Ask = 'where_food' | 'sleep_or_connect' | 'week1_checkin' | 'favourite_foods' | 'budget' | 'fasting_days';

/** What the profile remembers (personalization_profile.asks). */
export interface AskState {
  answered: Ask[];
  /** How many times each ask got "Not now". */
  notNow: Partial<Record<Ask, number>>;
  /** YYYY-MM-DD of the last answer or "Not now": one ask a day. */
  lastActionDate: string | null;
  /** First day the card was seen, for users who have no start date. */
  startedOn: string | null;
  /** From the week 1 check-in: the next block's reason (read when a plan is generated). */
  pendingReason?: 'too_hard' | 'too_easy';
}

export const EMPTY_ASKS: AskState = { answered: [], notNow: {}, lastActionDate: null, startedOn: null };

export const MAX_NOT_NOW = 3;
const LATER: Ask[] = ['favourite_foods', 'budget', 'fasting_days'];

export interface AskInput {
  daysSinceStart: number;
  firstLunchLogged: boolean;
  answered: Ask[];
  /** True once an ask was answered or put off today: nothing more today. */
  dismissedToday: boolean;
  sessionsDone: number;
  /** Not in the spec's list: needed for "three Not nows stop that ask". */
  notNow?: Partial<Record<Ask, number>>;
  /** What the app already knows (profile and meal setup): an ask whose answer is known is skipped. */
  known?: AnswerState;
}

const ASK_ANSWER: Partial<Record<Ask, AnswerId>> = { where_food: 'food_source', budget: 'budget', sleep_or_connect: 'sleep_or_connect', favourite_foods: 'favourite_foods', fasting_days: 'fasting_days' };

/** The one thing worth asking now, or null. Order and timing: spec section 7. */
export function nextAsk(i: AskInput): Ask | null {
  if (i.dismissedToday) return null;
  const open = (a: Ask) => !i.answered.includes(a) && !(i.known && ASK_ANSWER[a] && isKnown(ASK_ANSWER[a]!, i.known)) && (i.notNow?.[a] ?? 0) < MAX_NOT_NOW;
  const order: Ask[] = [];
  if (i.firstLunchLogged) order.push('where_food');
  if (i.daysSinceStart >= 3) order.push('sleep_or_connect');
  if (i.daysSinceStart >= 7) order.push('week1_checkin');
  // "Then one of the rest per later day": from day 8, in a fixed order, after a first session so there is something to learn from.
  if (i.daysSinceStart >= 8 && i.sessionsDone >= 1) order.push(...LATER);
  return order.find(open) ?? null;
}

export function answerAsk(s: AskState, ask: Ask, today: string): AskState {
  return { ...s, answered: s.answered.includes(ask) ? s.answered : [...s.answered, ask], lastActionDate: today };
}

export function notNowAsk(s: AskState, ask: Ask, today: string): AskState {
  return { ...s, notNow: { ...s.notNow, [ask]: (s.notNow[ask] ?? 0) + 1 }, lastActionDate: today };
}

/** Week 1 "how did it feel": Hard and Easy become the next block's reason; Right changes nothing. */
export function feelToReason(feel: 'easy' | 'right' | 'hard'): 'too_hard' | 'too_easy' | undefined {
  return feel === 'hard' ? 'too_hard' : feel === 'easy' ? 'too_easy' : undefined;
}

export function daysBetween(fromYmd: string, toYmd: string): number {
  const [a, b] = [fromYmd, toYmd].map((s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export interface AskCopy {
  question: string;
  chips: { value: string; label: string }[];
}

export const ASK_COPY: Record<Ask, AskCopy> = {
  where_food: { question: 'Where does most of your food come from?', chips: [{ value: 'home', label: 'Home' }, { value: 'mess', label: 'Mess or hostel' }, { value: 'tiffin', label: 'Tiffin' }, { value: 'outside', label: 'Eating out' }] },
  sleep_or_connect: { question: 'Want to log sleep each morning?', chips: [{ value: 'log', label: 'I will log it' }, { value: 'later', label: 'Skip sleep' }] },
  week1_checkin: { question: 'How did week 1 feel?', chips: [{ value: 'easy', label: 'Easy' }, { value: 'right', label: 'Right' }, { value: 'hard', label: 'Hard' }] },
  favourite_foods: { question: 'Which protein do you enjoy most?', chips: [{ value: 'eggs', label: 'Eggs' }, { value: 'paneer', label: 'Paneer' }, { value: 'chicken', label: 'Chicken' }, { value: 'dal', label: 'Dal and legumes' }] },
  budget: { question: 'Daily food budget?', chips: [{ value: '100', label: 'Up to ₹100' }, { value: '150', label: '₹150' }, { value: '250', label: '₹250' }, { value: '400', label: '₹400 or more' }] },
  fasting_days: { question: 'Any days you fast or eat differently?', chips: [{ value: 'none', label: 'No' }, { value: 'weekly', label: 'Once a week' }, { value: 'festival', label: 'Festivals only' }] },
};

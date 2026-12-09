// v2 plan 3b: Home shows the day (Burned, sets and minutes are today's totals, every session included); the Done card
// (app/workout-complete.tsx) is that one session, and says so. No imports, so Vitest can load it.

export function doneCardLabels(): { time: string; kcal: string } {
  return { time: 'time, this session', kcal: 'burned this session, estimated' };
}

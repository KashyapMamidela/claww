// The try-it card's answer. Same outcome as the app's engine for these four cases: one poor
// signal keeps the plan, two together take the weight and a set off.
export function todaysTarget(shortSleep: boolean, sore: boolean) {
  const easy = shortSleep && sore;
  return easy
    ? { easy, target: '60 kg × 10 × 2', note: 'slept 5 h, chest is sore. easy today' }
    : { easy, target: '62.5 kg × 6 × 3', note: 'you’re good. plan stands' };
}

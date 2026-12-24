// Real app screens. `clean` turns true only once the name, the initial, and height and weight are out of
// the picture. `npm run check:release` refuses to pass until every one is clean.

export const SCREENS = {
  player: { w: 640, h: 1383, clean: true, alt: 'Workout screen: the session list, the coach’s handwritten note, a reps dial and a Done button' },
  hurt: { w: 360, h: 772, clean: true, alt: 'Something hurts screen: body areas to tap, and mild, moderate or severe' },
  eat: { w: 640, h: 1383, clean: true, alt: 'Eat screen: calories and protein left today, and planned meals with As planned and Different buttons' },
  setup: { w: 640, h: 1383, clean: true, alt: 'Workout setup screen with calisthenics chosen as the way to train' },
  history: { w: 360, h: 772, clean: true, alt: 'Plan history screen: each change to the plan with its date' },
  meal: { w: 640, h: 1287, clean: true, alt: 'Meal check screen: two roti and dal tadka with calories, protein and amounts to adjust' },
  edit: { w: 640, h: 1383, clean: true, alt: 'Plan editor: a body figure showing the muscles this week covers, the days, and an Undo button' },
  quick: { w: 360, h: 772, clean: true, alt: 'Quick log: food, water, sleep, activity, weight and something hurts' },
  progress: { w: 348, h: 772, clean: true, alt: 'Progress screen: sessions this week and the muscles trained' },
};

export type ScreenId = keyof typeof SCREENS;

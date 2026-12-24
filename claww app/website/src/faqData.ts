// The one source for the FAQ: the page, the search-engine data and the tests all read this.
// Plain text; [label](url) is the only markup.

export const FAQ: { q: string; a: string }[] = [
  {
    q: 'When does CLAWW launch?',
    a: 'Android comes first, then iOS. We don’t want to promise a date we can’t keep, so join the waitlist and we’ll email you once, on the day it’s ready for your phone.',
  },
  {
    q: 'Is it claw or claww?',
    a: 'CLAWW, with two w’s. You say it like claw. It’s a fitness app for workouts, food, steps and sleep, and the website is claww.me.',
  },
  { q: 'Is CLAWW free?', a: 'Pricing isn’t final yet. People on the waitlist will hear about it first, before anyone else.' },
  {
    q: 'Do I need a gym?',
    a: 'No. Choose gym, home, calisthenics, yoga and mobility, or a mix. CLAWW plans around the equipment you have, even if that’s none.',
  },
  {
    q: 'I’m a complete beginner. Is it for me?',
    a: 'Yes. New lifters start in Simple mode: sets, reps, weight and one short note. Every exercise has step-by-step form cues, and CLAWW only adds more when you’re ready. Switch to Detailed whenever you want every number.',
  },
  {
    q: 'Can I change what the coach decides?',
    a: 'Yes. Every change is marked on your plan with the reason. Keep it, or undo it with one tap.',
  },
  {
    q: 'What if something hurts?',
    a: 'Tell CLAWW where and how much, and it plans around that area. It doesn’t diagnose. For sharp pain, swelling or numbness, see a doctor or physio.',
  },
  {
    q: 'How does counting calories from a photo work?',
    a: 'Take a photo, then answer three quick questions: where it’s from, how oily it is and how big the portion was. CLAWW lists each item, and you can fix anything before saving. It’s an estimate, not a lab measurement.',
  },
  {
    q: 'Does it work with my watch or other apps?',
    a: 'On Android, CLAWW can read your steps and active calories from Health Connect, which collects data from many watches and fitness apps. Without it, your phone counts your steps on its own.',
  },
  {
    q: 'Is my data safe?',
    a: 'Your data is tied to your account and only you can see it. Meal photos are private. We never sell your data, and you can delete your account and everything in it from the app at any time. Read the [privacy policy](/privacy) for the details.',
  },
  {
    q: 'Is CLAWW medical advice?',
    a: 'No. CLAWW gives general fitness and nutrition guidance. If you have an injury or a health condition, talk to a doctor before starting a new programme.',
  },
  {
    q: 'How do I leave the waitlist?',
    a: 'Reply “remove” to the email we sent you, or write to [support@claww.me](mailto:support@claww.me). We’ll take you off the list.',
  },
];

/** The answer without its link markup. */
export const plainAnswer = (a: string) => a.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

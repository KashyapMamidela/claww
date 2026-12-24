// Stops a release while any app screen is missing or still shows a real person's name or body details.
import { existsSync } from 'node:fs';
import { SCREENS } from '../src/screens.ts';

const bad = Object.entries(SCREENS)
  .map(([id, s]) => (existsSync(new URL(`../public/screens/${id}.webp`, import.meta.url)) ? !s.clean && `${id}: still shows personal details` : `${id}: file missing`))
  .filter(Boolean);
if (bad.length) {
  console.error('Not ready to go live. Screens:\n  ' + bad.join('\n  '));
  process.exit(1);
}
console.log('Every screen is clean.');

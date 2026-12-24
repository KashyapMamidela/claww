// Writes the finished page into dist/index.html, so every word is there before any JavaScript runs.
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { FAQ, plainAnswer } from '../src/faqData.ts';
import { render } from '../dist-ssr/entry-server.js';

const file = new URL('../dist/index.html', import.meta.url);
const faq = FAQ.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plainAnswer(a) } }));

const fill = (html, slot, value) => {
  if (!html.includes(slot)) throw new Error(`dist/index.html has no ${slot}`);
  return html.replace(slot, () => value);
};

let html = readFileSync(file, 'utf8');
html = fill(html, '"FAQ_ENTRIES"', JSON.stringify(faq));
html = fill(html, '<div id="root"></div>', `<div id="root">${render()}</div>`);
// The 3D code is only asked for once the page is running; fetching it early gets the bar on screen sooner.
const scene = readdirSync(new URL('../dist/assets', import.meta.url)).find((f) => /^Scene-.*\.js$/.test(f));
html = fill(html, '</title>', `</title>\n    <link rel="modulepreload" crossorigin fetchpriority="low" href="/assets/${scene}" />`);
writeFileSync(file, html);
rmSync(new URL('../dist-ssr', import.meta.url), { recursive: true });

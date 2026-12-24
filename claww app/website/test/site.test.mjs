// Run after `npm run build`: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FAQ, plainAnswer } from '../src/faqData.ts';
import { loadAt } from '../src/story.ts';
import { todaysTarget } from '../src/target.ts';

const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const between = (s, start, end) => {
  const from = s.indexOf(start) + start.length;
  return s.slice(from, s.indexOf(end, from));
};
const ldJson = (page) => JSON.parse(between(page, '<script type="application/ld+json">', '</script>'));
const decode = (s) => s.replaceAll('&#x27;', "'").replaceAll('&quot;', '"').replaceAll('&amp;', '&');
// The words a reader sees: every tag is dropped, and a tag that is not inline leaves a space.
const text = decode(
  between(html, '<body', '</body>')
    .split('<')
    .map((part) => (/^(\/?(a|strong|span)\b|!--)/.test(part) ? '' : ' ') + part.slice(part.indexOf('>') + 1))
    .join('')
).replace(/\s+/g, ' ');
const ld = ldJson(html)['@graph'];
const node = (type) => ld.find((n) => n['@type'] === type);

test('the bar reads 20, 50, 55, 60, 62.5 and an easy day takes 5 off', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((p) => loadAt(p)), [20, 50, 55, 60, 62.5, 62.5]);
  assert.equal(loadAt(2, 1), 50);
});

test('only short sleep and soreness together make an easy day', () => {
  assert.deepEqual(todaysTarget(true, true), { easy: true, target: '60 kg × 10 × 2', note: 'slept 5 h, chest is sore. easy today' });
  for (const [a, b] of [[true, false], [false, true], [false, false]]) assert.deepEqual(todaysTarget(a, b), { easy: false, target: '62.5 kg × 6 × 3', note: 'you’re good. plan stands' });
});

test('the opening plays on a first visit from the top only', () => {
  const src = between(html, '<script>', '</script>');
  const plays = ({ seen = false, reduce = false, hash = '', blocked = false } = {}) => {
    let on = false;
    const sessionStorage = { getItem: () => { if (blocked) throw new Error('blocked'); return seen ? '1' : null; }, setItem() {} };
    new Function('sessionStorage', 'matchMedia', 'location', 'document', src)(sessionStorage, () => ({ matches: reduce }), { hash }, { documentElement: { classList: { add: (c) => (on ||= c === 'opening') } } });
    return on;
  };
  assert.equal(plays(), true);
  for (const no of [{ seen: true }, { reduce: true }, { hash: '#faq' }, { blocked: true }]) assert.equal(plays(no), false);
});

test('title, one h1, every headline and over 900 words are in the HTML', () => {
  assert.match(html, /<title>CLAWW Fitness App: Workout and Meal Plans That Adapt<\/title>/);
  assert.equal(html.match(/<h1/g).length, 1);
  for (const h of ['Stop guessing. Start getting fit.', 'Most apps hand you a plan. CLAWW keeps rewriting it.', 'It knows when you’re ready for more.', 'Tired today? It listens.', 'One tap, then back to lifting.', 'Eat for the work you did.', 'No gym? No bar? Still a plan.', 'And the rest of your day.', 'Your week, marked up.', 'Coming to Android and iOS.']) assert.ok(text.includes(h), h);
  const words = text.split(' ').length;
  assert.ok(words > 900, `${words} words`);
});

test('the FAQ is the same on the page and in the search data', () => {
  const entries = node('FAQPage').mainEntity;
  assert.equal(entries.length, FAQ.length);
  FAQ.forEach(({ q, a }, i) => {
    assert.ok(text.includes(q), q);
    assert.ok(text.includes(plainAnswer(a)), plainAnswer(a));
    assert.equal(entries[i].name, q);
    assert.doesNotMatch(entries[i].acceptedAnswer.text, /\]\(/);
  });
});

test('the brand is spelled for search, and old or untrue claims are gone', () => {
  for (const t of ['WebSite', 'Organization']) assert.deepEqual(node(t).alternateName, ['CLAWW app', 'CLAWW fitness app', 'claww.me']);
  const llms = readFileSync(new URL('../dist/llms.txt', import.meta.url), 'utf8');
  const about = readFileSync(new URL('../dist/about.html', import.meta.url), 'utf8');
  for (const page of [html, llms, about]) assert.doesNotMatch(page, /180 exercises|CLAWW Tracker|Claw Fitness|\bAI\b|trainer reviewed/);
  assert.equal(ldJson(about)['@type'], 'AboutPage');
});

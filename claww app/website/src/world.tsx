import { lazy, Suspense, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { Faq } from './faq';
import { PenNote, Phone } from './Phone';
import { Rack } from './Rack';
import { riseLines } from './rise';
import { useSeen } from './useSeen';

// Everything after the barbell: the rest of the app, in its own dark world.
// The section grows out of the light page like a phone screen filling the view.

/* ---------- Five ways to train ---------- */

const MODES: { name: string; days: [string, string][] }[] = [
  { name: 'Gym', days: [['Mon', 'Upper A'], ['Tue', 'Lower A'], ['Thu', 'Upper B'], ['Fri', 'Lower B']] },
  { name: 'Home', days: [['Mon', 'Full body A'], ['Wed', 'Full body B'], ['Fri', 'Full body C']] },
  { name: 'Calisthenics', days: [['', 'Incline push-up'], ['', 'Push-up'], ['', 'Decline push-up'], ['', 'Dip']] },
  { name: 'Yoga and mobility', days: [['Mon', 'Open the hips'], ['Wed', 'Spine and shoulders'], ['Sat', 'Full flow']] },
  { name: 'Mixed', days: [['Mon', 'Strength'], ['Wed', 'Mobility'], ['Fri', 'Strength']] },
];
const LADDER = 2;

function Modes() {
  const [k, setK] = useState(LADDER);
  const [ref, seen] = useSeen<HTMLDivElement>('0px 0px -25% 0px', true);
  const ladder = k === LADDER;
  return (
    <section className="w-block modes" id="features" aria-labelledby="modes-h">
      <div className="mode-main">
        <div className="w-copy">
          <h2 id="modes-h">
              No gym? <br />
              No bar? <br />
              Still a plan.
            </h2>
          <p className="w-body">Tell CLAWW how you train, which days you&rsquo;re free and for how long. It builds the week around that.</p>
        </div>
        <div className="mode-tabs" role="group" aria-label="How do you train?">
          {MODES.map((m, i) => (
            <button key={m.name} type="button" aria-pressed={i === k} onClick={() => setK(i)}>
              {m.name}
            </button>
          ))}
        </div>
        <div className={'mode-week' + (seen ? ' seen' : '')} ref={ref} aria-live="polite">
          <p className="mode-say">{ladder ? 'No plates to add? Climb. Two strong sessions move you to a harder version.' : `A sample ${MODES[k].name === 'Mixed' ? 'mixed' : MODES[k].name.toLowerCase()} week.`}</p>
          {ladder && <PenNote>12 clean reps twice and you climb</PenNote>}
          <ol key={k} className={'rungs' + (ladder ? ' climb' : '')}>
            {MODES[k].days.map(([day, name], i) => (
              <li key={i} className={ladder && i === 1 ? 'now' : undefined} style={{ ['--i' as string]: i }}>
                {day && <span>{day}</span>}
                {name}
              </li>
            ))}
          </ol>
        </div>
      </div>
      <Phone id="setup" />
    </section>
  );
}

/* ---------- Your week, and progress ---------- */

function Week() {
  return (
    <section className="w-block w-show" id="week" aria-labelledby="week-h">
      <div className="w-copy">
        <h2 id="week-h">Your week, marked up.</h2>
        <p className="w-body">Every Sunday, one page: what went well, what changed and why. Don&rsquo;t agree? Put it back.</p>
      </div>
      <Phone id="history" ink="#60a5fa" note="every change is on record" mark="M25 67.6C34 67 44 68.2 54 67.4" />
    </section>
  );
}

const Figure = lazy(() => import('./Figure'));

// Deterministic "training days" for the consistency grid: mostly 4 days a week, getting steadier.
const HEAT = Array.from({ length: 84 }, (_, i) => {
  const week = Math.floor(i / 7);
  const day = i % 7;
  const plan = [1, 0, 1, 0, 1, 1, 0][day];
  const skip = (i * 37) % 11 === 0 && week < 7;
  return plan && !skip ? 1 + ((i * 13) % 3) : 0;
});

function Progress() {
  const [ref, seen] = useSeen<HTMLDivElement>('0px 0px -20% 0px', true);
  return (
    <section className="w-block progress" id="progress" aria-labelledby="progress-h">
      <div className="w-show">
        <div className="w-copy">
          <h2 id="progress-h">
            See it <br />
            working.
          </h2>
          <p className="w-body">Strength, muscles, consistency and records in one place. Simple if you&rsquo;re new, detailed if you love numbers.</p>
        </div>
        <Phone id="progress" note="the muscles you trained this week" />
      </div>
      <div className="p-row" ref={ref}>
        <div className="p-figure" role="img" aria-label="A body, front and back, with the muscles trained this week filling in blue">
          {seen && (
            <Suspense>
              <Figure />
            </Suspense>
          )}
        </div>
        <div>
          <h3>Twelve weeks, four days a week</h3>
          <div className="heat" role="img" aria-label="Training days over the last 12 weeks, about four a week">
            {HEAT.map((v, i) => (
              <span key={i} className={'hc l' + v} />
            ))}
          </div>
          <h3>Records</h3>
          <dl className="prs">
            <div>
              <dt>Squat</dt>
              <dd>90 kg × 5</dd>
            </div>
            <div>
              <dt>Bench press</dt>
              <dd>62.5 kg × 6</dd>
            </div>
            <div>
              <dt>Deadlift</dt>
              <dd>110 kg × 3</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

/* ---------- Why CLAWW ---------- */

const COMPARE: [string, string][] = [
  ['Give you a plan and leave you to it', 'Adjusts it as you train, and shows why'],
  ['Change things without asking', 'Lets you keep or undo every change'],
  ['Assume you have a gym', 'Gym, home, calisthenics, yoga or mixed'],
  ['Miss the oil in your curry', 'Asks how oily it was and counts it'],
  ['Use food lists made elsewhere', 'Knows dal, roti, paneer and dosa'],
  ['Need one app each for gym, food and steps', 'Keeps your whole day together'],
];

function Compare() {
  return (
    <section className="w-block compare" id="why" aria-labelledby="compare-h">
      <div className="w-copy">
        <h2 id="compare-h">Why CLAWW.</h2>
        <p className="w-body">Most fitness apps track what you did. CLAWW decides what you should do next.</p>
      </div>
      <table className="cmp">
        <thead>
          <tr>
            <th scope="col">Most fitness apps</th>
            <th scope="col">CLAWW</th>
          </tr>
        </thead>
        <tbody>
          {COMPARE.map(([a, b]) => (
            <tr key={a}>
              <td>{a}</td>
              <td>
                <span className="tick-sm" aria-hidden>
                  ✓
                </span>
                {b}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/* ---------- The ending: the loaded bar again, in the dark ---------- */

function Join({ onJoin, instagram }: { onJoin: () => void; instagram: string }) {
  return (
    <section className="w-block join" id="join" aria-labelledby="join-h">
      <h2 id="join-h">Coming to Android and iOS.</h2>
      <p className="w-body">Join the waitlist and you&rsquo;ll get one email from us, on launch day. That&rsquo;s it.</p>
      <div className="actions">
        <button type="button" className="cta" onClick={onJoin}>
          Join the waitlist
        </button>
        <a className="cta-ghost on-dark" href={instagram} target="_blank" rel="noopener noreferrer">
          Follow @clawwcrew
        </a>
      </div>
      <PenNote>see you on day one</PenNote>
    </section>
  );
}

export function World({ onJoin, instagram, footer }: { onJoin: () => void; instagram: string; footer: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const world = root.current!;

      // Header and stage follow the dark world in either motion mode.
      ScrollTrigger.create({
        trigger: world,
        start: 'top 64px',
        end: 'bottom top',
        onToggle: (self) => document.body.classList.toggle('is-dark', self.isActive),
      });

      // The bar stops drawing while the dark half covers it, and comes back, loaded, for the ending.
      const stage = (live: boolean) => window.dispatchEvent(new CustomEvent('claww:stage', { detail: live }));
      ScrollTrigger.create({ trigger: world, start: 'top top', onEnter: () => stage(false), onLeaveBack: () => stage(true) });
      ScrollTrigger.create({
        trigger: '.join',
        start: 'top bottom',
        onToggle: (self) => {
          document.body.classList.toggle('is-end', self.isActive);
          stage(self.isActive);
        },
        end: 'max',
      });

      if (reduce) return;

      // The dark world grows from a rounded "screen" to the full page.
      gsap.fromTo(
        world,
        { clipPath: 'inset(14% 7% 0% 7% round 48px)' },
        { clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none', scrollTrigger: { trigger: world, start: 'top bottom', end: 'top top', scrub: 0.6 } }
      );

      gsap.utils.toArray<HTMLElement>('.w-copy h2, .join h2').forEach((h) => riseLines(h, { stagger: 0.1, ease: 'none', scrollTrigger: { trigger: h, start: 'top 88%', end: 'top 55%', scrub: 0.6 } }));

      gsap.from('.hc', { scale: 0, opacity: 0, stagger: { each: 0.01, grid: [7, 12], axis: 'x', from: 'start' }, ease: 'none', scrollTrigger: { trigger: '.heat', start: 'top 85%', end: 'top 40%', scrub: 0.6 } });

      // Comparison: each row turns from the grey "most apps" side to the CLAWW side.
      gsap.utils.toArray<HTMLElement>('.cmp tbody tr').forEach((tr) => {
        gsap
          .timeline({ scrollTrigger: { trigger: tr, start: 'top 90%', end: 'top 60%', scrub: 0.6 } })
          .from(tr.children[0], { opacity: 0, x: -30, ease: 'none' })
          .from(tr.children[1], { opacity: 0, x: 30, ease: 'none' }, 0.2)
          .from(tr.querySelector('.tick-sm'), { scale: 0, rotate: -90, ease: 'none' }, 0.4);
      });
    },
    { scope: root }
  );

  return (
    <div className="world" ref={root}>
      <Modes />
      <Rack />
      <Week />
      <Progress />
      <Compare />
      <Faq />
      <Join onJoin={onJoin} instagram={instagram} />
      {footer}
    </div>
  );
}

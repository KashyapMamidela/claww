import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { useGSAP } from '@gsap/react';
import { startScroll } from './scroll';
import { BAR_KG, formatKg, loadAt, PLATES, store } from './story';
import { openBar } from './opening';
import { PenNote, Phone } from './Phone';
import { PlanScene } from './PlanScene';
import { RestTimer } from './RestTimer';
import { riseLines } from './rise';
import { TryIt } from './TryIt';
import { useSeen } from './useSeen';
import Magnet from './vendor/Magnet';
import { World } from './world';
import { Waitlist } from './Waitlist';
import { SiteFooter } from './SiteFooter';

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText);

// three.js is most of the page's weight: it loads after the words are on screen.
const Scene = lazy(() => import('./scene/Scene'));

const INSTAGRAM = 'https://www.instagram.com/clawwcrew';

/** The running load, top of the bar's world: 20 kg empty, 62.5 kg at the end. Written straight to the DOM every frame. */
function LoadCounter() {
  const num = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    let shown = '';
    let smooth = 0;
    let easy = 0;
    const loop = () => {
      smooth += (store.pos - smooth) * (store.reducedMotion ? 1 : 0.12);
      easy += (store.easy - easy) * (store.reducedMotion ? 1 : 0.12);
      const next = store.intro < 1 ? String(Math.round(BAR_KG * store.intro)) : formatKg(loadAt(smooth, easy));
      if (next !== shown && num.current) {
        num.current.textContent = next;
        shown = next;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="load" aria-hidden>
      <span ref={num} className="load-num">
        20
      </span>
      <span className="load-unit">kg on the bar</span>
    </div>
  );
}

function InstagramIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

const plateKg = (i: number) => `+${PLATES[i].kg} kg`;

function Marker({ i }: { i: number }) {
  return (
    <p className="marker" style={{ ['--plate' as string]: PLATES[i].color }}>
      <span className="marker-disc" aria-hidden />
      {plateKg(i)} a side
    </p>
  );
}

/** No WebGL, or the 3D file didn't load: the page simply goes on without the bar. */
class NoBar extends Component<{ children: React.ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** One plate's chapter: words on the left, the phone on the right. `on` from the moment the plate lands. */
function Chapter({ i, title, body, phone, children }: { i: number; title: string; body: string; phone: (on: boolean) => React.ReactNode; children?: (on: boolean) => React.ReactNode }) {
  const [ref, on] = useSeen<HTMLElement>('-35% 0px -64% 0px');
  return (
    <section ref={ref} className={'chapter' + (on ? ' on' : '')} data-chapter>
      <div className="copy">
        <Marker i={i} />
        <h2>{title}</h2>
        <p className="body">{body}</p>
        {children?.(on)}
      </div>
      {phone(on)}
    </section>
  );
}

export default function App() {
  const root = useRef<HTMLDivElement>(null);
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const openWaitlist = () => setWaitlistOpen(true);

  useEffect(() => {
    setMounted(true);
    const chapters = Array.from(root.current!.querySelectorAll<HTMLElement>('[data-chapter]'));
    return startScroll(chapters);
  }, []);

  useGSAP(
    () => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce) return;

      // The hero lifts away, softly blurring, as the plan slides over the bar.
      gsap.fromTo(
        '.hero > *',
        { y: 0, filter: 'blur(0px)', autoAlpha: 1 },
        {
          y: -90,
          filter: 'blur(6px)',
          autoAlpha: 0,
          stagger: 0.05,
          ease: 'none',
          immediateRender: false,
          scrollTrigger: { trigger: '.hero', start: 'bottom 85%', end: 'bottom 30%', scrub: 0.6 },
        }
      );

      const tintTo = (color: string) => gsap.to('.tint', { '--tint': color, opacity: 1, duration: 1.2, ease: 'power2.out', overwrite: 'auto' });

      riseLines(root.current!.querySelector('.plan-scene h2')!, { stagger: 0.1, ease: 'none', scrollTrigger: { trigger: '.plan-scene', start: 'top 70%', end: 'top 30%', scrub: 0.6 } });

      gsap.utils.toArray<HTMLElement>('.chapter').forEach((el, i) => {
        const enter = { trigger: el, start: 'top 78%', end: 'top 35%', scrub: 0.6 };

        // In: the marker disc spins on like the plate itself and the headline rises line by line.
        gsap
          .timeline({ scrollTrigger: enter })
          .from(el.querySelector('.marker'), { opacity: 0, x: -16, ease: 'none' }, 0)
          .from(el.querySelector('.marker-disc'), { scale: 0.3, rotate: -270, ease: 'none' }, 0)
          .from(el.querySelectorAll('.body, .try'), { opacity: 0, y: 14, stagger: 0.1, ease: 'none' }, 0.3);
        riseLines(el.querySelector('h2')!, { stagger: 0.12, ease: 'none', scrollTrigger: enter });

        gsap.fromTo(
          el.querySelector('.copy'),
          { y: 0, autoAlpha: 1 },
          { y: -50, autoAlpha: 0, ease: 'none', immediateRender: false, scrollTrigger: { trigger: el, start: 'bottom 60%', end: 'bottom 30%', scrub: 0.6 } }
        );

        // The room takes on the colour of the plate going on.
        ScrollTrigger.create({
          trigger: el,
          start: 'top 60%',
          end: 'bottom 40%',
          onToggle: (self) => self.isActive && tintTo(PLATES[i].color),
        });
      });

      ScrollTrigger.create({
        trigger: '.chapter',
        start: 'top 60%',
        onLeaveBack: () => gsap.to('.tint', { opacity: 0, duration: 1, ease: 'power2.out', overwrite: 'auto' }),
      });
      ScrollTrigger.create({ trigger: '.finale', start: 'top 60%', onEnter: () => tintTo('#2563EB'), onLeaveBack: () => tintTo(PLATES[3].color) });

      // The running counter hands off to the finale's own "62.5 kg." headline.
      gsap.fromTo('.load', { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: 20, ease: 'none', immediateRender: false, scrollTrigger: { trigger: '.finale', start: 'top 60%', end: 'top 35%', scrub: 0.6 } });

      const fin = SplitText.create('.finale h2', { type: 'chars', mask: 'chars', charsClass: 'ch' });
      gsap
        .timeline({ scrollTrigger: { trigger: '.finale', start: 'top 75%', end: 'top 25%', scrub: 0.6 } })
        .from(fin.chars, { yPercent: 135, stagger: 0.04, ease: 'none' })
        .from('.finale .body', { opacity: 0, y: 16, stagger: 0.1, ease: 'none' }, 0.3);
    },
    { scope: root }
  );

  return (
    <div ref={root}>
      <div className="stage">
        {mounted && (
          <NoBar>
            <Suspense>
              <Scene onReady={openBar} />
            </Suspense>
          </NoBar>
        )}
      </div>
      <div className="tint" aria-hidden />

      <header className="top">
        <a className="brand" href="#top" aria-label="CLAWW home">
          <img className="mark" src="/claww-mark.png" alt="" width={30} height={28} />
          <span>CLAWW</span>
        </a>
        <div className="top-right">
          <span className="soon">Coming to Android and iOS</span>
          <a className="insta" href={INSTAGRAM} target="_blank" rel="noopener noreferrer" aria-label="CLAWW on Instagram">
            <InstagramIcon />
          </a>
          <button type="button" className="top-cta" onClick={openWaitlist}>
            Join the waitlist
          </button>
        </div>
      </header>

      <LoadCounter />

      <main id="top">
        <section className="hero" data-chapter>
          <h1>Stop guessing. Start getting fit.</h1>
          <p className="lede">CLAWW plans your workouts and meals. When you get stronger, run short on sleep or keep missing a day, it changes the plan and tells you why.</p>
          <div className="hero-actions">
            <Magnet padding={60} magnetStrength={4} wrapperClassName="cta-wrap">
              <button type="button" className="cta" onClick={openWaitlist}>
                Join the waitlist
              </button>
            </Magnet>
            <PenNote>warmed up. your turn, scroll</PenNote>
          </div>
        </section>

        <PlanScene />

        <Chapter
          i={0}
          title="It knows when you’re ready for more."
          body="Hit the top of your reps two sessions in a row, and CLAWW adds weight. Not before."
          phone={() => <Phone id="player" note="it saw your last set and moved the target" mark="M-1 46C-2 37 30 36 48 37C68 38 71 45 66 52C56 57 8 57 0 51C-4 46 5 39 22 37.5" />}
        />

        <Chapter
          i={1}
          title="Tired today? It listens."
          body="One rough night won’t shrink your workout. A rough night and a sore chest will."
          phone={() => <Phone id="hurt" note="tell it where it hurts, and how badly" mark="M34 173C33 165 42 164 51 165C66 166 69 174 64 179C56 183 40 183 35 178C31 174 38 166 47 164" />}
        >
          {(on) => <TryIt active={on} />}
        </Chapter>

        <Chapter
          i={2}
          title="One tap, then back to lifting."
          body="Your numbers are ready. Tap Done and the rest timer starts, even on your lock screen."
          phone={(on) => (
            <Phone id="player" note="one tap and the set is saved" mark="M2 204C3 194 40 193 70 194C99 195 101 205 95 211C75 216 15 216 4 211C-1 206 5 197 20 195">
              <RestTimer running={on} />
            </Phone>
          )}
        />

        <Chapter
          i={3}
          title="Eat for the work you did."
          body="Breakfast, lunch and dinner are planned to hit your target. Ate something else? Tell it, and the rest of the day adjusts."
          phone={() => <Phone id="eat" note="one tap if you ate it, one if you didn’t" mark="M26 166C25 158 45 157 65 158C96 159 100 167 95 173C80 178 40 178 28 173C22 168 32 159 48 157" />}
        />

        <section className="finale" data-chapter>
          <div className="copy">
            <h2>62.5 kg.</h2>
            <p className="body big">Stronger every month, and you never had to guess.</p>
            <p className="body">That&rsquo;s the gym. Keep scrolling: CLAWW plans the rest of your day too.</p>
          </div>
        </section>
      </main>

      <World
        onJoin={openWaitlist}
        instagram={INSTAGRAM}
        footer={<SiteFooter instagram={INSTAGRAM} onJoin={openWaitlist} />}
      />

      <Waitlist open={waitlistOpen} onClose={() => setWaitlistOpen(false)} instagram={INSTAGRAM} />
    </div>
  );
}

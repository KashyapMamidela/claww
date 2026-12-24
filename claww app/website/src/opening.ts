import { gsap } from 'gsap';
import { riseLines } from './rise';
import { store } from './story';

// The opening. index.html adds `opening` to <html> on the first visit only, which holds the hero's
// words back for 1.2 s at most (a CSS timer, so they always arrive, with or without the bar).

/** Called once the bar draws smoothly. First visit: it slides out of its middle, and the words rise after it, or are already there if it was late. */
export function openBar() {
  const html = document.documentElement;
  const h1 = document.querySelector('.hero h1')!;
  const first = html.classList.contains('opening') && window.scrollY < 40;
  const waiting = first && Number(getComputedStyle(h1).opacity) < 0.01;
  html.classList.remove('opening');
  html.classList.add('bar-in');
  if (!first) return;

  store.intro = 0;
  if (waiting) html.classList.add('opening-bar');
  const words = () => {
    if (!waiting) return;
    html.classList.remove('opening-bar');
    riseLines(h1, { duration: 0.8, ease: 'expo.out', stagger: 0.08 });
    gsap.from('.hero .lede, .hero .hero-actions', { opacity: 0, duration: 0.6, ease: 'power3.out', delay: 0.2, stagger: 0.08 });
  };
  const tl = gsap
    .timeline()
    .to(store, { intro: 1, duration: 1.05, ease: 'power3.inOut' })
    .to(store, { intro: 2, duration: 0.22, ease: 'power1.out' })
    .call(words, undefined, 1.15);

  // Any touch, key or scroll skips it.
  const skip = () => tl.progress(1);
  const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
  events.forEach((e) => window.addEventListener(e, skip, { once: true, passive: true }));
  tl.eventCallback('onComplete', () => events.forEach((e) => window.removeEventListener(e, skip)));
}

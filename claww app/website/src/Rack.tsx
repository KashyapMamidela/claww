import { useEffect, useRef, useState } from 'react';
import { Phone } from './Phone';
import type { ScreenId } from './screens';

const RACK: { id: ScreenId; title: string; body: string }[] = [
  { id: 'meal', title: 'Snap your plate.', body: 'Take a photo and check the list. Fix anything with a tap, and it even counts the oil you can’t see.' },
  { id: 'eat', title: 'Know what’s left today.', body: 'Calories, protein and your next meal, on one screen.' },
  { id: 'edit', title: 'Move anything you like.', body: 'Drag exercises between days. The body shows which muscles your week covers, and Undo is always there.' },
  { id: 'quick', title: 'One tap for the rest.', body: 'Food, water, sleep, a walk or a sore knee. Log it and get on with your day.' },
  { id: 'player', title: 'Never wonder how.', body: 'Clear steps, the common mistake and the muscles worked, for over 400 exercises.' },
];

/** How far the reader is through the rack: which screen faces them. */
const place = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  const p = -r.top / (r.height - window.innerHeight);
  return Math.min(RACK.length - 1, Math.max(0, Math.floor(p * RACK.length)));
};

/**
 * Screens standing in a rack like plates. Wide windows: the section holds still while each one turns to
 * face you as you scroll, or when you pick it. Phones and reduced motion: a plain list, one under another.
 */
export function Rack() {
  const [k, setK] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setK(place(scroller.current!));
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const pick = (i: number) => {
    const el = scroller.current!;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + ((i + 0.5) / RACK.length) * (el.offsetHeight - window.innerHeight) });
  };

  return (
    <section className="day" id="day" aria-labelledby="day-h">
      <div className="w-block w-copy">
        <h2 id="day-h">And the rest of your day.</h2>
        <p className="w-body">Food, steps, sleep and water, in the same app as your workouts.</p>
      </div>
      <div className="rack-scroll" ref={scroller}>
        <div className="rack">
          {RACK.map((r, i) => {
            const d = i - k;
            return (
              <article key={r.id} className={'rk' + (d ? '' : ' on')} style={{ ['--k' as string]: k, ['--d' as string]: d, ['--s' as string]: Math.sign(d), zIndex: 9 - Math.abs(d) }}>
                <div className="rk-copy">
                  <h3>{r.title}</h3>
                  <p className="w-body">{r.body}</p>
                </div>
                <Phone id={r.id}>
                  <button type="button" className="rk-pick" aria-label={`Show: ${r.title}`} aria-current={!d || undefined} onClick={() => pick(i)} />
                </Phone>
              </article>
            );
          })}
          <div className="rail" aria-hidden />
        </div>
      </div>
    </section>
  );
}

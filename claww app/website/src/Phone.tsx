import { SCREENS, type ScreenId } from './screens';
import { useSeen } from './useSeen';

/** The coach's handwriting. */
export function PenNote({ children }: { children: string }) {
  return <span className="pn">{children}</span>;
}

/**
 * One app screen in a phone, with at most one pen mark and one note. `mark` is an SVG path in units of
 * the screen's width / 100; the pen draws it when the phone comes into view.
 */
export function Phone({ id, mark, ink = '#fff', note, children }: { id: ScreenId; mark?: string; ink?: string; note?: string; children?: React.ReactNode }) {
  const s = SCREENS[id];
  const [ref, seen] = useSeen<HTMLElement>('0px 0px -45% 0px', true);
  return (
    <figure className={'ph' + (seen ? ' seen' : '')} ref={ref}>
      <div className="ph-body">
        <div className="ph-scr">
          <img src={`/screens/${id}.webp`} width={s.w} height={s.h} alt={s.alt} loading="lazy" decoding="async" />
        </div>
        {mark && (
          <svg viewBox={`0 0 100 ${((s.h / s.w) * 100).toFixed(2)}`} aria-hidden>
            <path className="ink" pathLength={1} stroke={ink} d={mark} />
          </svg>
        )}
        {children}
      </div>
      {note && (
        <figcaption>
          <PenNote>{note}</PenNote>
        </figcaption>
      )}
    </figure>
  );
}

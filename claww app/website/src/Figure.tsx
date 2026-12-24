import { FIGURE } from './figureData';

// Muscles in the order they fill in: one push, pull and leg day.
const TRAINED = [
  ['pectoralis_major'],
  ['anterior_deltoid', 'lateral_deltoid', 'posterior_deltoid'],
  ['triceps_brachii'],
  ['latissimus_dorsi', 'trapezius'],
  ['biceps_brachii', 'brachialis'],
  ['rectus_femoris', 'vastus_lateralis', 'vastus_medialis'],
  ['gluteus_maximus', 'gluteus_medius'],
  ['biceps_femoris', 'medial_hamstrings'],
];

export default function Figure() {
  return (
    <svg viewBox="0 0 1254 1254" aria-hidden>
      {FIGURE.map((s, i) => {
        const turn = TRAINED.findIndex((ids) => ids.includes(s.m ?? ''));
        return (
          <g key={i} transform={s.t || undefined} className={turn < 0 ? undefined : 'lit'} style={{ ['--turn' as string]: turn }} fill={s.m ? '#3a3c47' : '#24252d'}>
            {s.p.map(([d, t], j) => (
              <path key={j} d={d} transform={t} />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

import { PenNote } from './Phone';
import { useSeen } from './useSeen';

const ROWS: [string, string, string, string][] = [
  ['Bench press', '60 kg', '62.5 kg', 'two clean sessions, go up'],
  ['Pull day', 'Thursday', 'Friday', 'missed 2 Thursdays'],
  ['This week', 'Add weight', 'Hold weights', 'short sleep, hold this week'],
];

function Row({ row: [what, was, now, why] }: { row: (typeof ROWS)[number] }) {
  const [ref, seen] = useSeen<HTMLLIElement>('0px 0px -30% 0px', true);
  return (
    <li ref={ref} className={'plan-row' + (seen ? ' seen' : '')}>
      <span>{what}</span>
      <span>
        <del>{was}</del> <ins>{now}</ins>
      </span>
      <PenNote>{why}</PenNote>
    </li>
  );
}

/** A printed plan that the pen goes through line by line. No data-chapter: the bar's story waits underneath. */
export function PlanScene() {
  const [ref, over] = useSeen<HTMLElement>('-50% 0px -49% 0px');
  return (
    <section className={'plan-scene' + (over ? ' over' : '')} ref={ref}>
      <h2>Most apps hand you a plan. CLAWW keeps rewriting it.</h2>
      <p className="body">It looks at what you lift, eat and sleep, changes what comes next, and writes the reason beside it. Don&rsquo;t agree? Undo it.</p>
      <ul className="plan">
        {ROWS.map((row) => (
          <Row key={row[0]} row={row} />
        ))}
      </ul>
    </section>
  );
}

import { useEffect, useState } from 'react';
import { PenNote } from './Phone';
import { store } from './story';
import { todaysTarget } from './target';

function Pair({ label, options, value, onChange }: { label: string; options: [string, string]; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="try-pair" role="group" aria-label={label}>
      <span>{label}</span>
      {options.map((o, i) => (
        <button key={o} type="button" aria-pressed={value === !!i} onClick={() => onChange(!!i)}>
          {o}
        </button>
      ))}
    </div>
  );
}

/** Change how you slept and how you feel; today's workout, and the bar, change with it. */
export function TryIt({ active }: { active: boolean }) {
  const [shortSleep, setShortSleep] = useState(true);
  const [sore, setSore] = useState(false);
  const t = todaysTarget(shortSleep, sore);

  // Only while its own chapter is on screen, so the bar always ends at 62.5 kg.
  useEffect(() => {
    store.easy = active && t.easy ? 1 : 0;
    return () => {
      store.easy = 0;
    };
  }, [active, t.easy]);

  return (
    <div className="try">
      <Pair label="Last night" options={['Slept 8 h', 'Slept 5 h']} value={shortSleep} onChange={setShortSleep} />
      <Pair label="Chest" options={['Rested', 'Sore from yesterday']} value={sore} onChange={setSore} />
      <div className="try-out" aria-live="polite">
        <strong>Bench press {t.target}</strong>
        <PenNote>{t.note}</PenNote>
      </div>
      <p className="try-hint">Change the two answers.</p>
    </div>
  );
}

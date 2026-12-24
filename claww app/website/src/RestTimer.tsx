import { useEffect, useState } from 'react';

const REST = 150;

/** The rest timer as it looks in the app, counting down while it is on screen. */
export function RestTimer({ running }: { running: boolean }) {
  const [left, setLeft] = useState(REST);
  useEffect(() => {
    if (!running) return;
    setLeft(REST);
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [running]);
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <div className="rest" aria-hidden>
      <p>Rest</p>
      <div className="rest-ring">
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r={r} />
          <circle cx="50" cy="50" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - left / REST)} />
        </svg>
        <strong>
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
        </strong>
      </div>
      <p className="rest-next">Next: set 2, 62.5 kg × 6</p>
      <div className="rest-btns">
        <span>−15 s</span>
        <span>+15 s</span>
      </div>
      <span className="rest-skip">Skip rest</span>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';

/**
 * Is this element on screen? `margin` is an IntersectionObserver root margin, so a line at 35 % of
 * the window is '-35% 0px -64% 0px'. With `once` it stays true after the first time.
 */
export function useSeen<T extends Element>(margin = '0px 0px -25% 0px', once = false) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => {
        setSeen(e.isIntersecting);
        if (once && e.isIntersecting) io.disconnect();
      },
      { rootMargin: margin }
    );
    io.observe(ref.current!);
    return () => io.disconnect();
  }, [margin, once]);
  return [ref, seen] as const;
}

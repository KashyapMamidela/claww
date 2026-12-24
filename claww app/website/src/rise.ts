import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

/** A headline rising line by line. It splits again when the font arrives or the window changes size. */
export function riseLines(el: Element, vars: gsap.TweenVars) {
  SplitText.create(el, {
    type: 'lines',
    mask: 'lines',
    linesClass: 'ln', // .ln-mask leaves room for the tails of g and y
    autoSplit: true,
    onSplit: (self) => gsap.from(self.lines, { yPercent: 135, ...vars }),
  });
}

import { describe, expect, it } from 'vitest';
import { crossesPlan, fromIndex, MAX_FLICK_STEPS, pxToSteps, PX_PER_STEP, settleIndex, tapDirection, tapIndex, toIndex } from './drumDial';

describe('pxToSteps', () => {
  it('is 18 px a step', () => {
    expect(pxToSteps(18)).toBe(1);
    expect(pxToSteps(-36)).toBe(-2);
    expect(pxToSteps(9)).toBe(0.5);
    expect(PX_PER_STEP).toBe(18);
  });
});

describe('settleIndex', () => {
  it('a slow release settles on the nearest whole step', () => {
    expect(settleIndex(10.4, 0, 0, 100)).toBe(10);
    expect(settleIndex(10.6, 0, 0, 100)).toBe(11);
  });
  it('a flick adds steps in its direction', () => {
    expect(settleIndex(10, 450, 0, 100)).toBe(12); // 450 px/s * 0.08 / 18 = 2 steps
    expect(settleIndex(10, -450, 0, 100)).toBe(8);
  });
  it('a hard flick is capped at 4 steps', () => {
    expect(settleIndex(10, 20000, 0, 100)).toBe(10 + MAX_FLICK_STEPS);
    expect(settleIndex(10, -20000, 0, 100)).toBe(10 - MAX_FLICK_STEPS);
  });
  it('never leaves the limits', () => {
    expect(settleIndex(1, -20000, 0, 100)).toBe(0);
    expect(settleIndex(99, 20000, 0, 100)).toBe(100);
  });
  it('reduce motion drops the momentum', () => {
    expect(settleIndex(10.2, 20000, 0, 100, true)).toBe(10);
  });
});

describe('tapDirection', () => {
  it('left half down, right half up', () => {
    expect(tapDirection(10, 100)).toBe(-1);
    expect(tapDirection(90, 100)).toBe(1);
  });
});

describe('value and index', () => {
  it('2.5 kg steps are exact', () => {
    const min = 0, max = 300;
    expect(toIndex(60, 2.5, min, max)).toBe(24);
    expect(fromIndex(25, 2.5)).toBe(62.5);
    expect(fromIndex(toIndex(62.5, 2.5, min, max), 2.5)).toBe(62.5);
  });
  it('1 rep steps, never below the minimum', () => {
    expect(toIndex(8, 1, 1, 40)).toBe(8);
    expect(toIndex(0, 1, 1, 40)).toBe(1);
    expect(toIndex(-5, 2.5, 0, 300)).toBe(0);
  });
  it('a load step other than 2.5 works (2 kg dumbbells)', () => {
    expect(fromIndex(toIndex(14, 2, 0, 300) + 1, 2)).toBe(16);
  });
});

describe('crossesPlan', () => {
  it('fires when the move reaches or passes the plan', () => {
    expect(crossesPlan(55, 60, 60)).toBe(true);
    expect(crossesPlan(57.5, 62.5, 60)).toBe(true);
    expect(crossesPlan(65, 60, 60)).toBe(true);
  });
  it('does not fire otherwise', () => {
    expect(crossesPlan(50, 55, 60)).toBe(false);
    expect(crossesPlan(60, 62.5, 60)).toBe(false);
    expect(crossesPlan(55, 55, 55)).toBe(false);
    expect(crossesPlan(5, 6, null)).toBe(false);
  });
});

describe('tapIndex', () => {
  it('a left-half tap is exactly one step down from what is shown, a right-half tap one up', () => {
    expect(tapIndex(10, 20, 300, 1, 40)).toBe(9);
    expect(tapIndex(10, 280, 300, 1, 40)).toBe(11);
  });
  it('stops at the limits instead of running to them', () => {
    expect(tapIndex(1, 20, 300, 1, 40)).toBe(1);
    expect(tapIndex(40, 280, 300, 1, 40)).toBe(40);
  });
  it('a bad position never turns into a jump', () => {
    expect(tapIndex(NaN, 280, 300, 1, 40)).toBe(2);
  });
});

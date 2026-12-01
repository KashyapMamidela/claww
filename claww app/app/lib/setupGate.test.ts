import { describe, expect, it } from 'vitest';
import { SETUP_LOAD_TIMEOUT_MS, setupGate } from './setupGate';

describe('setupGate (v2 plan 3, R49)', () => {
  it('shows the form once the details are loaded', () => {
    expect(setupGate({ loading: false, waitedMs: 0 })).toBe('ready');
    expect(setupGate({ loading: false, waitedMs: 99_000 })).toBe('ready');
  });
  it('shows a skeleton while they load, then an error with Retry instead of a blank screen', () => {
    expect(SETUP_LOAD_TIMEOUT_MS).toBe(10_000);
    expect(setupGate({ loading: true, waitedMs: 0 })).toBe('loading');
    expect(setupGate({ loading: true, waitedMs: 9_999 })).toBe('loading');
    expect(setupGate({ loading: true, waitedMs: 10_000 })).toBe('failed');
  });
});

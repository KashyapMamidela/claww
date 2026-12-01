import { describe, expect, it } from 'vitest';
import { PLATE_TIMEOUT_MS, scanOutcome, scanMessage } from './scanOutcome';

describe('scanOutcome (v2 plan 3, R81)', () => {
  it('offline wins, even before anything was sent', () => {
    expect(scanOutcome({ offline: true, elapsedMs: 0, result: 'pending' })).toBe('offline');
    expect(scanOutcome({ offline: true, elapsedMs: 5000, result: 'ok' })).toBe('offline');
  });
  it('waits up to 20 s, then says it is too slow', () => {
    expect(PLATE_TIMEOUT_MS).toBe(20_000);
    expect(scanOutcome({ offline: false, elapsedMs: 19_999, result: 'pending' })).toBe('waiting');
    expect(scanOutcome({ offline: false, elapsedMs: 20_000, result: 'pending' })).toBe('too_slow');
  });
  it('a finished check is ok or failed, whatever the time', () => {
    expect(scanOutcome({ offline: false, elapsedMs: 30_000, result: 'ok' })).toBe('ok');
    expect(scanOutcome({ offline: false, elapsedMs: 100, result: 'error' })).toBe('failed');
  });
  it('every non-ok answer says what happened and offers the by-name way', () => {
    for (const k of ['offline', 'too_slow', 'failed'] as const) {
      expect(scanMessage(k)).toMatch(/by name/i);
    }
    expect(scanMessage('offline')).toMatch(/no connection/i);
    expect(scanMessage('too_slow')).toMatch(/too long/i);
    expect(scanMessage('ok')).toBe('');
    expect(scanMessage('waiting')).toBe('');
  });
});

import { describe, expect, it } from 'vitest';
import { shouldResetSession, teardownLocalAccount } from './accountTeardown';

describe('teardownLocalAccount', () => {
  it('runs every step even when one throws', async () => {
    const calls: string[] = [];
    await teardownLocalAccount({
      cancelAllReminders: async () => {
        calls.push('r');
        throw new Error('x');
      },
      clearLiveSession: async () => {
        calls.push('s');
      },
      hideSessionNotification: () => {
        calls.push('n');
      },
    });
    expect(calls.sort()).toEqual(['n', 'r', 's']);
  });

  it('still clears the session when hiding the notification throws', async () => {
    const calls: string[] = [];
    await teardownLocalAccount({
      cancelAllReminders: async () => {
        calls.push('r');
      },
      clearLiveSession: async () => {
        calls.push('s');
      },
      hideSessionNotification: () => {
        throw new Error('no module');
      },
    });
    expect(calls.sort()).toEqual(['r', 's']);
  });
});

describe('shouldResetSession', () => {
  it('resets when the account changes', () => expect(shouldResetSession('a', 'b')).toBe(true));
  it('resets on sign-out', () => expect(shouldResetSession('a', null)).toBe(true));
  it('does not reset on first sign-in', () => expect(shouldResetSession(null, 'a')).toBe(false));
  it('does not reset for the same account', () => expect(shouldResetSession('a', 'a')).toBe(false));
});

describe('Google account (review 4)', () => {
  it('signs out of Google too, and tolerates its failure', async () => {
    const calls: string[] = [];
    await teardownLocalAccount({
      cancelAllReminders: async () => { calls.push('r'); },
      clearLiveSession: async () => { calls.push('s'); },
      hideSessionNotification: () => { calls.push('n'); },
      signOutGoogle: async () => { calls.push('g'); throw new Error('no module'); },
    });
    expect(calls.sort()).toEqual(['g', 'n', 'r', 's']);
  });
});

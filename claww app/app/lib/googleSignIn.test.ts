import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ Platform: { OS: 'android' }, TurboModuleRegistry: { get: () => null } }));

import { chooseGoogleFlow } from './googleSignIn';

describe('chooseGoogleFlow', () => {
  it('uses the native picker on Android', () => expect(chooseGoogleFlow('android', true, 'id')).toBe('native'));
  it('uses the native picker on iOS', () => expect(chooseGoogleFlow('ios', true, 'id')).toBe('native'));
  it('keeps the browser on web', () => expect(chooseGoogleFlow('web', true, 'id')).toBe('browser'));
  it('keeps the browser on an older build without the module', () => expect(chooseGoogleFlow('android', false, 'id')).toBe('browser'));
  it('keeps the browser when no client id is set', () => expect(chooseGoogleFlow('android', true, undefined)).toBe('browser'));
});

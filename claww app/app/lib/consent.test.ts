import { describe, expect, it } from 'vitest';
import { HEALTH_CONSENT_LABEL, canEnter, isMissingColumn } from './consent';

describe('canEnter', () => {
  it('needs both boxes ticked', () => {
    expect(canEnter({ disclaimerChecked: true, consentChecked: true })).toBe(true);
    expect(canEnter({ disclaimerChecked: true, consentChecked: false })).toBe(false);
    expect(canEnter({ disclaimerChecked: false, consentChecked: true })).toBe(false);
    expect(canEnter({ disclaimerChecked: false, consentChecked: false })).toBe(false);
  });
});

describe('HEALTH_CONSENT_LABEL', () => {
  it('says the consent can be withdrawn', () => expect(HEALTH_CONSENT_LABEL).toContain('withdraw'));
});

describe('review fixes', () => {
  it('does not promise a Settings switch that does not exist yet', () => expect(HEALTH_CONSENT_LABEL).not.toContain('Settings'));
  it('recognises a missing-column error so onboarding can save without the new column', () => {
    expect(isMissingColumn('PGRST204')).toBe(true);
    expect(isMissingColumn('42703')).toBe(true);
    expect(isMissingColumn('23514')).toBe(false);
    expect(isMissingColumn(undefined)).toBe(false);
  });
});

// v2 plan 1 (spec 11): the specific, withdrawable health-data consent asked at the end of onboarding,
// beside the medical disclaimer. Withdrawal is by deleting the account until Settings gets its own switch.

export const HEALTH_CONSENT_LABEL =
  'I agree that CLAWW uses my body, workout, food and sleep data to build and adapt my plan. I can withdraw this in Settings.';

export function canEnter(input: { disclaimerChecked: boolean; consentChecked: boolean }): boolean {
  return input.disclaimerChecked && input.consentChecked;
}

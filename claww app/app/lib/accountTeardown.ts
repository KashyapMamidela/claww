// v2 plan 1 (R71, R68): what the phone must forget when an account signs out or is deleted, so the next
// account on the same phone never sees the old live session, its lock-screen notification or its reminders.

export interface TeardownDeps {
  cancelAllReminders(): Promise<void>;
  clearLiveSession(): Promise<void>;
  hideSessionNotification(): void;
  /** Forget the Google account picked on this phone, so the next sign-in shows the picker again. */
  signOutGoogle?(): Promise<void>;
}

/** Runs every step; one failing never stops the others. */
export async function teardownLocalAccount(deps: TeardownDeps): Promise<void> {
  try {
    deps.hideSessionNotification();
  } catch {
    // the native module may be missing on web or an old build
  }
  await Promise.allSettled([deps.cancelAllReminders(), deps.clearLiveSession(), deps.signOutGoogle?.() ?? Promise.resolve()]);
}

/** True when a signed-in account is replaced by another account or by none. */
export function shouldResetSession(prevUserId: string | null, nextUserId: string | null): boolean {
  return prevUserId !== null && prevUserId !== nextUserId;
}

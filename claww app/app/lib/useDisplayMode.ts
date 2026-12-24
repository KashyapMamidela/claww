import { useCallback } from 'react';
import { useAppState } from './appState';
import { saveDisplayMode } from './data';
import { resolveDisplayMode, withDisplayMode, type DisplayMode } from './displayMode';
import { useProfile } from './profile';
import { readProfileCache, writeProfileCache } from './profileStore';

/** Simple or Detailed numbers. Reads the cached profile, so every screen re-renders the moment setMode runs. */
export function useDisplayMode(): { mode: DisplayMode; setMode: (m: DisplayMode) => void } {
  const { userId } = useAppState();
  const { profile } = useProfile(userId);
  const mode = resolveDisplayMode(profile?.personalization_profile?.displayMode, profile?.training_months);
  const setMode = useCallback(
    (next: DisplayMode) => {
      if (!userId) return;
      // Update the cached profile first (the screens follow at once), then save; the save reloads the real row.
      const cached = readProfileCache<NonNullable<typeof profile>>(userId)?.value;
      if (cached) writeProfileCache(userId, { ...cached, personalization_profile: withDisplayMode(cached.personalization_profile, next) });
      void saveDisplayMode(userId, next);
    },
    [userId]
  );
  return { mode, setMode };
}

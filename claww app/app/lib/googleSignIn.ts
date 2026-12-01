// v2 plan 1, Task 8 (owner request 2026-12-01): Google sign-in as the phone's own account picker
// (a pop-up listing the accounts) instead of a full browser, so Google shows CLAWW's name, not the
// Supabase domain. The ID token is handed to Supabase in lib/auth.ts. Web keeps the browser flow.
import { Platform, TurboModuleRegistry } from 'react-native';

export type GoogleFlow = 'native' | 'browser';

export function chooseGoogleFlow(platform: string, hasNativeModule: boolean, webClientId: string | undefined): GoogleFlow {
  return (platform === 'android' || platform === 'ios') && hasNativeModule && !!webClientId ? 'native' : 'browser';
}

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

/** The flow for this device: native only on a build that has the module and a configured client id. */
export function googleFlowHere(): GoogleFlow {
  let hasModule = false;
  try {
    hasModule = TurboModuleRegistry.get('RNGoogleSignin') != null;
  } catch {
    hasModule = false;
  }
  return chooseGoogleFlow(Platform.OS, hasModule, WEB_CLIENT_ID);
}

/** Forgets the Google account chosen on this phone so the next sign-in shows the picker. Never throws. */
export async function signOutGoogle(): Promise<void> {
  if (googleFlowHere() !== 'native') return;
  try {
    const { GoogleSignin } = require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin');
    await GoogleSignin.signOut();
  } catch {
    // nothing to forget
  }
}

/** Opens the account picker. A user cancel is `cancelled: true` with no error. */
export async function getGoogleIdToken(): Promise<{ idToken: string | null; cancelled: boolean; error: Error | null }> {
  try {
    // Loaded lazily: the module's import throws on builds without the native code.
    const { GoogleSignin, isSuccessResponse } = require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin');
    GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return { idToken: null, cancelled: true, error: null };
    const idToken = res.data.idToken;
    return idToken ? { idToken, cancelled: false, error: null } : { idToken: null, cancelled: false, error: new Error('Google did not return a sign-in token.') };
  } catch (e) {
    return { idToken: null, cancelled: false, error: e instanceof Error ? e : new Error('Google sign-in failed.') };
  }
}

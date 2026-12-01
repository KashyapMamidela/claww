// v2 plan 3 (R80): AsyncStorage bound to the pure helpers in profileStore.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearPersistedProfile, resolveProfile } from './profileStore';

export const resolveProfileOffline = <T,>(userId: string, res: { data: T | null; error: unknown }) => resolveProfile<T>(AsyncStorage, userId, res);
export const forgetSavedProfile = (userId: string) => clearPersistedProfile(AsyncStorage, userId);

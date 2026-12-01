// v2 plan 3 fixes: AsyncStorage bound to lib/lastGood.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { keysToForget, lastGoodKey, settleLastGood, staleKeys, type Fetched, type Settled } from './lastGood';

/** Saves a good answer / falls back to the saved copy. `day` makes the copy belong to one calendar day. */
export async function settleSaved<T>(kind: string, userId: string, day: string | null, fetched: Fetched<T>): Promise<Settled<T>> {
  const out = await settleLastGood<T>(AsyncStorage, lastGoodKey(kind, userId, day ?? undefined), fetched);
  if (fetched.ok && day) {
    AsyncStorage.getAllKeys()
      .then((all) => {
        const old = staleKeys(all, kind, userId, day);
        return old.length ? AsyncStorage.multiRemove(old) : undefined;
      })
      .catch(() => {});
  }
  return out;
}

export async function forgetSavedAnswers(userId: string): Promise<void> {
  try {
    await AsyncStorage.multiRemove(keysToForget(await AsyncStorage.getAllKeys(), userId));
  } catch {
    // nothing to forget
  }
}

import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StateView } from '../components/ui/StateView';
import { isOnboardingComplete, signOut } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { onboardedKey } from '../lib/startRoute';

// v2 plan 3 (R79): a first start with no connection and nothing saved on the phone. Not onboarding, not a blank screen.
export default function OfflineScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [stillOffline, setStillOffline] = useState(false);

  const retry = async () => {
    if (busy) return;
    setBusy(true);
    setStillOffline(false);
    try {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (!userId) {
        router.replace('/screens/auth/welcome');
        return;
      }
      const complete = await isOnboardingComplete(userId);
      if (complete === null) {
        setStillOffline(true);
        return;
      }
      if (complete) AsyncStorage.setItem(onboardedKey(userId), '1').catch(() => {});
      router.replace(complete ? '/(tabs)' : '/screens/onboarding/name');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#050505', justifyContent: 'center', padding: 20, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }}>
      <StateView
        variant="error"
        title="No connection"
        body={stillOffline ? 'Still no connection. Check your signal and try again.' : 'CLAWW needs the internet the first time you open it.'}
        primary={{ label: busy ? 'Trying…' : 'Try again', onPress: retry }}
        secondary={[{ label: 'Sign out', onPress: () => { signOut().catch(() => {}); } }]}
      />
    </View>
  );
}

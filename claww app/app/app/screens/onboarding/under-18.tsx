import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { COLORS, BG } from '../../../lib/theme';
import { supabase } from '../../../lib/supabase';
import { deleteAccount } from '../../../lib/auth';
import { Button } from '../../../components/ui/Button';
import { ErrorCard } from '../../../components/ui/ErrorCard';

// v2 plan 1 (R45, spec 11): CLAWW is 18+ at launch. Anyone under 18 leaves without data kept.
export default function UnderEighteen() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const leave = async () => {
    setBusy(true);
    setError(null);
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      const res = await deleteAccount();
      if (res.error) {
        setError(res.error);
        setBusy(false);
        return;
      }
    }
    router.replace('/');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 48, paddingBottom: 20, gap: 14 }}>
        <Text accessibilityRole="header" style={{ color: COLORS.fg, fontSize: 30, letterSpacing: -0.6, lineHeight: 34, fontFamily: BG[800] }}>
          CLAWW is for 18 and over
        </Text>
        <Text style={{ color: COLORS.textMuted, fontSize: 16, lineHeight: 23, fontFamily: BG[400] }}>
          We'd love to have you when you turn 18. Your account will be removed so none of your data is kept.
        </Text>
        {error ? <ErrorCard message={error} onRetry={leave} /> : null}
        <View style={{ flex: 1 }} />
        <Button variant="primary" size="lg" fullWidth saving={busy} onPress={leave}>
          Remove my account
        </Button>
        <Button variant="ghost" size="lg" fullWidth onPress={() => router.back()}>
          Go back
        </Button>
      </View>
    </SafeAreaView>
  );
}

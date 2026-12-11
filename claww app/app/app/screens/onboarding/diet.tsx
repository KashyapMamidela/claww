import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AREA_COLORS, BG, COLORS } from '../../../lib/theme';
import { DIET_CHOICES } from '../../../lib/onboardingProfile';
import { OnboardingTopBar } from '../../../components/OnboardingTopBar';
import { Surface } from '../../../components/ui/Surface';
import { TintTile } from '../../../components/ui/TintTile';
import { PressScale } from '../../../components/ui/PressScale';
import { Icon } from '../../../components/ui/Icon';

// Plan 6 task 6 (R44): "How do you eat?" is asked once, here, as one tap. It is saved with the profile, so the scanner
// and the meal planner know it from the first day and meal setup shows it already filled.
export default function OnboardingDiet() {
  const router = useRouter();
  const params = useLocalSearchParams<{ name: string; age: string; gender: string; goalChoice: string }>();
  const next = (diet: string) => router.push({ pathname: '/screens/onboarding/train', params: { ...params, diet } });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <OnboardingTopBar step={4} totalSteps={7} accent={AREA_COLORS.nutrition} showBack />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 28, paddingBottom: 24, gap: 14 }}>
        <View style={{ gap: 6 }}>
          <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>Set up your plan · step 2 of 5</Text>
          <Text style={{ color: COLORS.fg, fontSize: 34, letterSpacing: -0.8, lineHeight: 38, fontFamily: BG[800] }}>How do you eat?</Text>
          <Text style={{ color: COLORS.textMuted, fontSize: 15, lineHeight: 22, fontFamily: BG[400] }}>One tap. Your meals and photo scans follow it, so you never see food you do not eat.</Text>
        </View>
        <View style={{ gap: 10 }} accessibilityRole="radiogroup">
          {DIET_CHOICES.map((d) => (
            <PressScale key={d.value} onPress={() => next(d.value)} accessibilityRole="radio" accessibilityState={{ selected: false }} accessibilityLabel={`${d.label}. ${d.line}`}>
              <Surface padding={16}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: COLORS.fg, fontSize: 18, fontFamily: BG[800] }}>{d.label}</Text>
                    <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: BG[400] }}>{d.line}</Text>
                  </View>
                  <Icon name="chevron-right" size={18} color={COLORS.textMuted} />
                </View>
              </Surface>
            </PressScale>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

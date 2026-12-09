import React, { useEffect, useRef, useState } from 'react';
import { num } from '../lib/format';
import { MealTypePicker, mealForClock } from '../components/nutrition/MealTypePicker';
import { ActivityIndicator, Linking, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BG, COLORS, AREA_COLORS } from '../lib/theme';
import { useAppState, type MealType } from '../lib/appState';
import { ean13Valid, lookupBarcode, portion, type BarcodeProduct } from '../lib/barcode';
import { getCustomBarcode, saveCustomBarcode } from '../lib/customBarcodesRuntime';
import { success } from '../lib/haptics';
import { bannerOffset } from '../lib/bannerOffset';
import { useOfflineStatus } from '../lib/writeQueueRuntime';
import { BackTile } from '../components/ui/BackTile';
import { BottomSheet } from '../components/ui/BottomSheet';
import { Button } from '../components/ui/Button';
import { barcodeView } from '../lib/barcodeView';
import { Stepper } from '../components/ui/Stepper';
import { useToast } from '../components/ui/Toast';

// Premium F9: scan the barcode on a packet. The product comes from Open Food Facts; you set how much you ate and log it.
// v2 plan 3 (R84, R21, BC2): every scan ends in an answer with a next step, never a dead end.

const G = AREA_COLORS.nutrition;

type Answer = { kind: 'no_nutrition' | 'not_found' | 'offline' | 'invalid'; code: string; name?: string };

const inputStyle = {
  height: 48,
  borderRadius: 12,
  borderWidth: 1,
  borderColor: COLORS.border,
  backgroundColor: COLORS.card,
  color: COLORS.fg,
  fontSize: 16,
  paddingHorizontal: 14,
  fontFamily: BG[400],
} as const;

export default function BarcodeScreen() {
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { saveMeal } = useAppState();
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraFailed, setCameraFailed] = useState(false);
  const busy = useRef(false);
  const [product, setProduct] = useState<BarcodeProduct | null>(null);
  const [grams, setGrams] = useState(100);
  const [message, setMessage] = useState('Point the camera at the barcode');
  const [saving, setSaving] = useState(false);
  // A packet is usually a snack; the clock decides, and you can change it.
  const [mealType, setMealType] = useState<MealType>(mealForClock(new Date().getHours()));
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [labelFor, setLabelFor] = useState<{ code: string } | null>(null);
  const [fields, setFields] = useState({ name: '', kcal: '', protein: '', carbs: '', fat: '' });
  const [labelError, setLabelError] = useState<string | null>(null);
  const [trouble, setTrouble] = useState(false);
  const { offline, pending } = useOfflineStatus();

  const showProduct = (p: BarcodeProduct) => {
    success();
    setGrams(p.servingG ?? 100);
    setProduct(p);
    setAnswer(null);
    setTyping(false);
  };

  const run = async (code: string) => {
    busy.current = true;
    setTrouble(false);
    setMessage('Looking it up…');
    // A label typed for this packet earlier wins, and needs no network.
    const custom = await getCustomBarcode(code);
    if (custom) {
      showProduct({ code, name: custom.name, brand: null, per100: { kcal: custom.kcal, protein: custom.protein, carbs: custom.carbs, fat: custom.fat }, servingG: null });
      return;
    }
    const r = await lookupBarcode(code);
    if (r.status === 'found') {
      showProduct(r.product);
      return;
    }
    setMessage('Point the camera at the barcode');
    setAnswer(r.status === 'no_nutrition' ? { kind: 'no_nutrition', code, name: r.name } : { kind: r.status, code });
  };

  const onCode = async ({ data }: { data: string }) => {
    if (busy.current || product || answer || typing || labelFor) return;
    await run(data);
  };

  const dismissAnswer = () => {
    setAnswer(null);
    busy.current = false;
  };

  // Nothing read for 8 s with the camera open: offer the other ways in.
  useEffect(() => {
    if (!permission?.granted || product || answer || typing || labelFor) return;
    setTrouble(false);
    const t = setTimeout(() => setTrouble(true), 8000);
    return () => clearTimeout(t);
  }, [permission?.granted, product, answer, typing, labelFor]);

  const searchByName = () => {
    const h = new Date().getHours();
    router.replace({ pathname: '/(tabs)/nutrition', params: { search: h < 11 ? 'breakfast' : h < 16 ? 'lunch' : 'dinner' } } as never);
  };

  const openLabel = (code: string, name: string) => {
    setAnswer(null);
    setLabelError(null);
    setFields({ name, kcal: '', protein: '', carbs: '', fat: '' });
    setLabelFor({ code });
  };

  const saveLabel = async () => {
    if (!labelFor) return;
    const n = (v: string) => parseFloat(v.replace(',', '.'));
    const label = { name: fields.name, kcal: n(fields.kcal), protein: n(fields.protein || '0'), carbs: n(fields.carbs || '0'), fat: n(fields.fat || '0') };
    const ok = await saveCustomBarcode(labelFor.code, label);
    if (!ok) {
      setLabelError('Check the numbers. They are per 100 g, and calories go up to 900.');
      return;
    }
    const code = labelFor.code;
    setLabelFor(null);
    showProduct({ code, name: label.name.trim(), brand: null, per100: { kcal: label.kcal, protein: label.protein, carbs: label.carbs, fat: label.fat }, servingG: null });
  };

  const lookupTyped = async () => {
    const code = typed.replace(/\s/g, '');
    setTyping(false);
    if (!ean13Valid(code)) {
      setAnswer({ kind: 'invalid', code });
      return;
    }
    await run(code);
  };

  const close = () => {
    setProduct(null);
    busy.current = false;
    setMessage('Point the camera at the barcode');
  };

  const log = async () => {
    if (!product || saving) return;
    setSaving(true);
    const n = portion(product, grams);
    const row = await saveMeal(mealType, { description: `${product.name}${product.brand ? ` (${product.brand})` : ''} ${grams} g`, ...n, planStatus: 'extra' });
    setSaving(false);
    close();
    if (row) {
      success();
      toast.show({ message: `Logged ${product.name}`, actionLabel: undefined });
      router.back();
    }
  };

  const view = barcodeView(permission, cameraFailed);
  if (view === 'loading' || !permission) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <ActivityIndicator color={COLORS.fg} />
        <Text style={{ color: COLORS.fg, fontSize: 15, fontFamily: BG[600] }}>Starting the camera</Text>
        <View style={{ position: 'absolute', top: insets.top + 10, left: 16 }}>
          <BackTile onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  const sheetsOpen = !!product || !!answer || typing || !!labelFor;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {view === 'cameraFailed' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 }}>
          <Text style={{ color: COLORS.fg, fontSize: 20, textAlign: 'center', fontFamily: BG[800] }}>Camera didn't start</Text>
          <Button variant="primary" size="lg" accent={G} accentDeep={COLORS.greenDeep} onPress={() => setCameraFailed(false)}>
            Try again
          </Button>
          <Button variant="secondary" size="lg" accent={G} accentDeep={COLORS.greenDeep} onPress={() => { setTyped(''); setTyping(true); }}>
            Type the number
          </Button>
          <Button variant="secondary" size="lg" accent={G} accentDeep={COLORS.greenDeep} onPress={searchByName}>
            Search by name
          </Button>
        </View>
      ) : permission!.granted ? (
        <CameraView
          onMountError={() => setCameraFailed(true)}
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
          onBarcodeScanned={sheetsOpen ? undefined : onCode}
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 }}>
          <Text style={{ color: COLORS.fg, fontSize: 20, textAlign: 'center', fontFamily: BG[800] }}>CLAWW needs the camera to read a barcode</Text>
          {permission.canAskAgain ? (
            <Button variant="primary" size="lg" accent={G} accentDeep={COLORS.greenDeep} onPress={requestPermission}>
              Allow the camera
            </Button>
          ) : (
            <Button variant="primary" size="lg" accent={G} accentDeep={COLORS.greenDeep} onPress={() => Linking.openSettings()}>
              Open settings
            </Button>
          )}
          <Button variant="secondary" size="lg" accent={G} accentDeep={COLORS.greenDeep} onPress={searchByName}>
            Search by name instead
          </Button>
        </View>
      )}
      <View style={{ position: 'absolute', top: insets.top + 10 + bannerOffset({ offline, pending }), left: 16 }}>
        <BackTile onPress={() => router.back()} />
      </View>
      {permission.granted ? (
        <>
          {/* A frame to aim with. */}
          <View pointerEvents="none" style={{ position: 'absolute', top: '32%', left: '12%', right: '12%', height: 170, borderRadius: 24, borderWidth: 2, borderColor: 'rgba(255,255,255,0.7)' }} />
          <View pointerEvents="none" style={{ position: 'absolute', bottom: insets.bottom + 60, left: 0, right: 0, alignItems: 'center' }}>
            <View style={{ paddingHorizontal: 18, paddingVertical: 10, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.6)' }}>
              <Text style={{ color: COLORS.fg, fontSize: 15, fontFamily: BG[600] }}>{message}</Text>
            </View>
          </View>
        </>
      ) : null}

      {permission.granted && trouble && !sheetsOpen ? (
        <View style={{ position: 'absolute', bottom: insets.bottom + 110, left: 16, right: 16, borderRadius: 18, padding: 12, gap: 8, backgroundColor: 'rgba(0,0,0,0.78)' }}>
          <Text style={{ color: COLORS.fg, fontSize: 15, fontFamily: BG[700] }}>Having trouble?</Text>
          {/* Stacked, full width: side by side the labels were cut off ("Type the nu…"). */}
          <View style={{ gap: 10 }}>
            <Button variant="secondary" size="lg" fullWidth accent={G} accentDeep={COLORS.greenDeep} onPress={() => { setTyped(''); setTyping(true); }}>
              Type the number
            </Button>
            <Button variant="secondary" size="lg" fullWidth accent={G} accentDeep={COLORS.greenDeep} onPress={searchByName}>
              Search by name
            </Button>
          </View>
        </View>
      ) : null}

      <BottomSheet visible={!!answer} onClose={dismissAnswer} maxHeightFraction={0.6}>
        {answer ? (
          <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 12 }}>
            <Text style={{ color: COLORS.fg, fontSize: 20, lineHeight: 26, fontFamily: BG[800] }}>
              {answer.kind === 'no_nutrition'
                ? `Found ${answer.name}, but it has no nutrition info.`
                : answer.kind === 'not_found'
                  ? 'Not in our database yet.'
                  : answer.kind === 'offline'
                    ? 'No connection. Barcode lookup needs the internet.'
                    : 'This code looks damaged. Try again or type the number.'}
            </Text>
            {answer.kind === 'no_nutrition' || answer.kind === 'not_found' ? (
              <Button variant="primary" size="lg" fullWidth accent={G} accentDeep={COLORS.greenDeep} onPress={() => openLabel(answer.code, answer.name ?? '')}>
                Enter the label
              </Button>
            ) : null}
            {answer.kind === 'offline' ? (
              <Button variant="primary" size="lg" fullWidth accent={G} accentDeep={COLORS.greenDeep} onPress={() => { const c = answer.code; setAnswer(null); run(c); }}>
                Try again
              </Button>
            ) : null}
            {answer.kind === 'invalid' ? (
              <Button variant="primary" size="lg" fullWidth accent={G} accentDeep={COLORS.greenDeep} onPress={() => { setAnswer(null); setTyped(''); setTyping(true); }}>
                Type the number
              </Button>
            ) : null}
            <Button variant="secondary" size="lg" fullWidth accent={G} accentDeep={COLORS.greenDeep} onPress={searchByName}>
              Search by name
            </Button>
            {answer.kind === 'not_found' ? (
              <Button variant="ghost" size="lg" fullWidth accent={G} onPress={() => router.replace({ pathname: '/meal-log', params: { mealType } })}>
                Describe it
              </Button>
            ) : null}
          </View>
        ) : null}
      </BottomSheet>

      <BottomSheet visible={typing} onClose={() => { setTyping(false); busy.current = false; }} maxHeightFraction={0.6}>
        <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 12 }}>
          <Text style={{ color: COLORS.fg, fontSize: 20, fontFamily: BG[800] }}>Type the number</Text>
          <TextInput
            value={typed}
            onChangeText={setTyped}
            keyboardType="number-pad"
            placeholder="The digits under the bars"
            placeholderTextColor={COLORS.textFaint}
            accessibilityLabel="Barcode number"
            autoFocus
            style={{ ...inputStyle, height: 50, fontSize: 18, fontFamily: BG[600] }}
          />
          <Button variant="primary" size="lg" fullWidth accent={G} accentDeep={COLORS.greenDeep} disabled={typed.trim().length < 8} onPress={lookupTyped}>
            Look it up
          </Button>
        </View>
      </BottomSheet>

      <BottomSheet visible={!!labelFor} onClose={() => { setLabelFor(null); busy.current = false; }} maxHeightFraction={0.85}>
        {labelFor ? (
          <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 10 }}>
            <Text style={{ color: COLORS.fg, fontSize: 20, fontFamily: BG[800] }}>Enter the label</Text>
            <Text style={{ color: COLORS.textMuted, fontSize: 14, fontFamily: BG[400] }}>Numbers per 100 g, as printed on the packet. We keep them for the next scan.</Text>
            {(
              [
                ['name', 'Name', 'default'],
                ['kcal', 'Calories (kcal)', 'decimal-pad'],
                ['protein', 'Protein (g)', 'decimal-pad'],
                ['carbs', 'Carbs (g)', 'decimal-pad'],
                ['fat', 'Fat (g)', 'decimal-pad'],
              ] as const
            ).map(([key, label, keyboard]) => (
              <TextInput
                key={key}
                value={fields[key]}
                onChangeText={(v) => setFields((f) => ({ ...f, [key]: v }))}
                keyboardType={keyboard}
                placeholder={label}
                placeholderTextColor={COLORS.textFaint}
                accessibilityLabel={label}
                style={inputStyle}
              />
            ))}
            {labelError ? (
              <Text accessibilityRole="alert" style={{ color: COLORS.ratingPoor, fontSize: 14, fontFamily: BG[600] }}>
                {labelError}
              </Text>
            ) : null}
            <Button variant="primary" size="lg" fullWidth accent={G} accentDeep={COLORS.greenDeep} disabled={!fields.name.trim() || !fields.kcal.trim()} onPress={saveLabel}>
              Save and use it
            </Button>
          </View>
        ) : null}
      </BottomSheet>

      <BottomSheet visible={!!product} onClose={close} maxHeightFraction={0.7}>
        {product ? (
          <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 14 }}>
            <View>
              <Text style={{ color: COLORS.fg, fontSize: 22, lineHeight: 28, fontFamily: BG[800] }} numberOfLines={2}>{product.name}</Text>
              {product.brand ? <Text style={{ color: COLORS.textMuted, fontSize: 15, fontFamily: BG[400] }}>{product.brand}</Text> : null}
            </View>
            <View style={{ marginHorizontal: -20 }}>
              <MealTypePicker value={mealType} onChange={setMealType} />
            </View>
            <Stepper
              label="Amount"
              value={String(grams)}
              unit="g"
              onDecrement={() => setGrams((g) => Math.max(10, g - 10))}
              onIncrement={() => setGrams((g) => Math.min(2000, g + 10))}
              decrementDisabled={grams <= 10}
              incrementDisabled={grams >= 2000}
            />
            {(() => {
              const n = portion(product, grams);
              return (
                <Text style={{ color: COLORS.fgGray, fontSize: 17, fontFamily: BG[600], fontVariant: ['tabular-nums'] }}>
                  {num(n.calories)} kcal · P {n.protein_g} g · C {n.carbs_g} g · F {n.fats_g} g
                </Text>
              );
            })()}
            <Button variant="primary" size="lg" fullWidth accent={G} accentDeep={COLORS.greenDeep} saving={saving} onPress={log}>
              {`Log as ${mealType.toLowerCase()}`}
            </Button>
          </View>
        ) : null}
      </BottomSheet>
    </View>
  );
}

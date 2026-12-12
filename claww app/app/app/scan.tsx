import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, BG } from '../lib/theme';
import { useAppState } from '../lib/appState';
import { DEFAULT_CONTEXT, type ScanContext } from '../lib/engine';
import { habitContext, lastTimeFor } from '../lib/scanHabit';
import { getPastScans, scanPlate, setScanSession, type ScanOutcome } from '../lib/scanner';
import { pickPictureSize, shrinkPhoto } from '../lib/photo';
import { needsOil, rowsFor } from '../lib/scanQuestions';
import { useScanQuestionPrefs } from '../lib/scanQuestionPrefs';
import { Button } from '../components/ui/Button';
import { Icon } from '../components/ui/Icon';
import { PressScale } from '../components/ui/PressScale';
import { ItemTags, ScanFlash, ScanSteps, ScanSweep } from '../components/scan/ScanEffects';
import { applyContext, totalsOf } from '../lib/engine';
import { setDone } from '../lib/haptics';
import { ScanQuestions } from '../components/scan/ScanQuestions';
import { useOfflineStatus } from '../lib/writeQueueRuntime';
import { PLATE_TIMEOUT_MS, scanMessage, scanOutcome } from '../lib/scanOutcome';

// NG PHASE 9, step 1 (screen 16): the scanner starts with context. A viewfinder, the plate read in the background
// while you answer three quick questions (pre-filled from habit), a sweep of light over the photo while it is read and the
// foods it found as tags on the photo. "Check my plate" never waits: the next screen shows the reading if it is not done.
// The photo is shrunk first (lib/photo.ts) so the upload is quick on mobile data.

const G = COLORS.green;

const mealForHour = (h: number) => (h < 11 ? 'Breakfast' : h < 16 ? 'Lunch' : h < 19 ? 'Snack' : 'Dinner');

function Corner({ pos }: { pos: 'tl' | 'tr' | 'bl' | 'br' }) {
  const base = { position: 'absolute' as const, width: 36, height: 36, borderColor: '#fff' };
  const style = {
    tl: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 12 },
    tr: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 12 },
    bl: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 12 },
    br: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 12 },
  }[pos];
  return <View style={[base, style]} />;
}

export default function ScanScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { userId } = useAppState();
  const { mealType: mealParam } = useLocalSearchParams<{ mealType?: string }>();
  const now = useMemo(() => new Date(), []);
  const mealType = mealParam || mealForHour(now.getHours());
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [photo, setPhoto] = useState<{ uri: string; base64: string; mimeType: string } | null>(null);
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null);
  const [context, setContext] = useState<ScanContext>(DEFAULT_CONTEXT);
  const [past, setPast] = useState<Awaited<ReturnType<typeof getPastScans>>>([]);
  // R25: the answers sheet waits for the saved answers, so the rows never change under a finger.
  const [answersReady, setAnswersReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [torch, setTorch] = useState(false);
  const [photoH, setPhotoH] = useState(300);
  const [pictureSize, setPictureSize] = useState<string | undefined>(undefined);
  const [prefs] = useScanQuestionPrefs();
  const [expanded, setExpanded] = useState(false);
  const [oilAuto, setOilAuto] = useState(false);
  const pending = useRef<Promise<ScanOutcome> | null>(null);
  // The scan's real progress: 0 shrinking the photo, 1 reading the plate, 2 foods back (the tags land at 3).
  const [stage, setStage] = useState(0);
  const [slow, setSlow] = useState(false);
  const { offline } = useOfflineStatus();
  const [waitedMs, setWaitedMs] = useState(0);
  const leaving = useRef(false);

  useEffect(() => {
    if (!userId) {
      setAnswersReady(true);
      return;
    }
    getPastScans(userId)
      .then((p) => {
        setPast(p);
        setContext(habitContext(p));
      })
      .catch(() => {})
      .finally(() => setAnswersReady(true));
  }, [userId]);

  const start = (uri: string, base64: string, mimeType: string, width?: number, height?: number) => {
    setPhoto({ uri, base64, mimeType });
    setOutcome(null);
    setStage(0);
    setSlow(false);
    setDone();
    // Shrink first (about 100 to 200 KB), then send: the upload is the slowest part on mobile data.
    const p = shrinkPhoto({ uri, base64, mime: mimeType }, width, height)
      .then((small) => {
        setPhoto((prev) => (prev ? { ...prev, base64: small.base64, mimeType: small.mime } : prev));
        setStage(1);
        return scanPlate(`data:${small.mime};base64,${small.base64}`);
      })
      .then((o) => {
        setOutcome(o);
        // The foods are back: "Counting katori" for a beat, then the tags land.
        setStage(o.ok ? 2 : 3);
        if (o.ok) setTimeout(() => setStage(3), 700);
        return o;
      });
    pending.current = p;
  };

  const shoot = async () => {
    if (!camera.current || busy) return;
    setBusy(true);
    try {
      const pic = await camera.current.takePictureAsync({ quality: 0.5, base64: true, skipProcessing: false });
      if (pic?.base64) start(pic.uri, pic.base64, 'image/jpeg', pic.width, pic.height);
    } finally {
      setBusy(false);
    }
  };

  const fromGallery = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.5, base64: true });
    const a = res.assets?.[0];
    if (!res.canceled && a?.base64) start(a.uri, a.base64, a.mimeType ?? 'image/jpeg', a.width, a.height);
  };

  const retake = () => {
    setExpanded(false);
    setOilAuto(false);
    setPhoto(null);
    setOutcome(null);
    pending.current = null;
  };

  const ok = outcome && outcome.ok ? outcome.result : null;
  const dish = ok && ok.route === 'ok' ? ok.dish : null;
  const last = dish ? lastTimeFor(dish, past) : null;
  const reading = !!photo && !outcome;
  useEffect(() => {
    if (!reading) return;
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, [reading, photo]);
  const oilNeeded = ok ? needsOil(ok.items) : true;
  // A plate with no cooked food (a salad, fruit, a drink) gets "no oil" without a question.
  useEffect(() => {
    if (ok && !needsOil(ok.items)) {
      setContext((c) => ({ ...c, oil: 'none' }));
      setOilAuto(true);
    }
  }, [ok]);
  const tagNames = ok ? ok.items.filter((i) => !i.hidden).map((i) => (i.food ? i.food.name : i.heard)) : [];
  // The plate's calories as it will be checked (portion and oil answers included), counted up as the tags land.
  const plateKcal = ok ? Math.round(totalsOf(applyContext(ok.items, context, ok.oilFood)).kcal) : null;

  // v2 plan 3 (R81): what the check can do right now, and what to say when it can't.
  const kind = scanOutcome({ offline, elapsedMs: waitedMs, result: outcome ? (outcome.ok ? 'ok' : 'error') : 'pending' });
  const blocked = kind === 'offline' || kind === 'too_slow' || kind === 'failed';
  const blockedText = kind === 'failed' && outcome && !outcome.ok ? outcome.reason : scanMessage(kind);
  useEffect(() => {
    setWaitedMs(0);
    if (!reading) return;
    const t = setTimeout(() => setWaitedMs(PLATE_TIMEOUT_MS), PLATE_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [reading, photo]);
  const logByName = () => {
    const h = new Date().getHours();
    router.replace({ pathname: '/(tabs)/nutrition', params: { search: h < 11 ? 'breakfast' : h < 16 ? 'lunch' : 'dinner' } } as never);
  };

  const next = () => {
    if (!photo || !pending.current || blocked || leaving.current) return; // a second tap does nothing
    leaving.current = true;
    setTimeout(() => { leaving.current = false; }, 1500);
    setScanSession({ photoUri: photo.uri, base64: photo.base64, mimeType: photo.mimeType, mealType, pending: pending.current, outcome, context });
    router.push('/scan-check');
  };

  if (!permission) return <View style={{ flex: 1, backgroundColor: '#000' }} />;

  return (
    <View style={{ flex: 1, backgroundColor: '#0B0907' }}>
      <View style={{ height: photo ? '44%' : '100%' }} onLayout={(e) => setPhotoH(e.nativeEvent.layout.height)}>
        {photo ? (
          <Image source={{ uri: photo.uri }} style={{ flex: 1 }} resizeMode="cover" accessibilityLabel="Your photo" />
        ) : permission.granted ? (
          <CameraView
            ref={camera}
            style={{ flex: 1 }}
            facing="back"
            enableTorch={torch}
            pictureSize={pictureSize}
            onCameraReady={() => {
              // Ask the camera for a plate-sized picture (about 1,280 px) instead of the full 12 MP: a much smaller upload.
              camera.current
                ?.getAvailablePictureSizesAsync()
                .then((sizes) => setPictureSize(pickPictureSize(sizes)))
                .catch(() => {});
            }}
          />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 }}>
            <Icon name="camera" size={34} color={COLORS.textMuted} />
            <Text style={{ color: COLORS.fg, fontSize: 17, textAlign: 'center', fontFamily: BG[800] }}>CLAWW needs the camera to scan a plate</Text>
            <Button variant="primary" accent={G} accentDeep={COLORS.greenDeep} size="md" onPress={requestPermission}>
              Allow the camera
            </Button>
            <Pressable onPress={fromGallery} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ color: G, fontSize: 15, fontFamily: BG[700] }}>Choose a photo instead</Text>
            </Pressable>
          </View>
        )}

        {photo ? <ScanSweep active={reading} height={photoH} /> : null}
        {photo ? <ScanFlash key={photo.uri} /> : null}

        <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close the scanner" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={22} color="#fff" />
          </Pressable>
          <View style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontSize: 15, fontFamily: BG[800] }}>
              {mealType} · {now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </Text>
          </View>
          {!photo && permission.granted ? (
            <Pressable onPress={() => setTorch((t) => !t)} accessibilityRole="switch" accessibilityState={{ checked: torch }} accessibilityLabel="Torch" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: torch ? '#fff' : 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="zap" size={20} color={torch ? '#000' : '#fff'} />
            </Pressable>
          ) : (
            <View style={{ width: 48 }} />
          )}
        </View>

        {permission.granted || photo ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: '22%', left: '16%', right: '16%', aspectRatio: 1 }}>
            <Corner pos="tl" />
            <Corner pos="tr" />
            <Corner pos="bl" />
            <Corner pos="br" />
          </View>
        ) : null}
        {!photo && permission.granted ? (
          // One line of guidance under the frame: a whole plate, from above, reads best.
          <View pointerEvents="none" style={{ position: 'absolute', top: '62%', left: 0, right: 0, alignItems: 'center' }}>
            <View style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.45)' }}>
              <Text style={{ color: '#fff', fontSize: 14, fontFamily: BG[600] }}>Fit the whole plate in the frame</Text>
            </View>
          </View>
        ) : null}

        {/* The foods it found, as tags on the photo, above the panel. */}
        {photo && ok && stage >= 3 ? (
          <View pointerEvents="none" style={{ position: 'absolute', bottom: 36, left: 12, right: 12 }}>
            <ItemTags names={tagNames} lead={dish} kcal={plateKcal} />
          </View>
        ) : null}
        {photo && stage < 3 ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: '34%', left: 12, right: 12, alignItems: 'center' }}>
            <ScanSteps stage={stage} slow={slow} />
          </View>
        ) : null}

        {!photo && permission.granted ? (
          <View style={{ position: 'absolute', bottom: insets.bottom + 28, left: 0, right: 0, alignItems: 'center', gap: 14 }}>
            <PressScale onPress={shoot} accessibilityRole="button" accessibilityLabel="Take the photo" disabled={busy}>
              <View style={{ width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: '#fff' }} />
              </View>
            </PressScale>
            <Pressable onPress={fromGallery} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 15, fontFamily: BG[700] }}>Choose a photo instead</Text>
            </Pressable>
            {/* Modes, like the iPhone Camera: Photo is this view; Search and Barcode go where the Food tab's buttons go. */}
            <View style={{ flexDirection: 'row', gap: 4 }} accessibilityRole="tablist">
              {[
                { label: 'Photo', on: true, onPress: () => {} },
                { label: 'Search', on: false, onPress: logByName },
                { label: 'Barcode', on: false, onPress: () => router.replace('/barcode') },
              ].map((m) => (
                <Pressable key={m.label} onPress={m.onPress} accessibilityRole="tab" accessibilityState={{ selected: m.on }} accessibilityLabel={m.label} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: m.on ? 'rgba(255,255,255,0.18)' : 'transparent' }}>
                  <Text style={{ color: m.on ? '#fff' : 'rgba(255,255,255,0.7)', fontSize: 15, fontFamily: BG[700] }}>{m.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </View>

      {photo ? (
        <View style={{ flex: 1, backgroundColor: COLORS.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, marginTop: -26, overflow: 'hidden', borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }}>
          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 18, gap: 18 }}>
            {!answersReady ? <View style={{ height: 230 }} accessibilityLabel="Loading your saved answers" /> : null}
            {answersReady ? <ScanQuestions
              context={context}
              onChange={setContext}
              reading={reading}
              found={tagNames.length || null}
              last={last ? last.context : null}
              onUseLast={last ? () => setContext(last.context) : undefined}
              rows={rowsFor(prefs, oilNeeded, expanded)}
              onShowAll={() => setExpanded(true)}
              oilAuto={oilAuto && !expanded}
            /> : null}
            {blocked ? (
              <View accessibilityRole="alert" style={{ gap: 10, padding: 14, borderRadius: 16, backgroundColor: 'rgba(245,158,11,0.1)', borderWidth: 1, borderColor: 'rgba(245,158,11,0.35)' }}>
                <Text style={{ color: COLORS.fg, fontSize: 15, lineHeight: 21, fontFamily: BG[600] }}>{blockedText}</Text>
              </View>
            ) : null}
            <Button variant="primary" accent={G} accentDeep={COLORS.greenDeep} size="lg" fullWidth disabled={blocked} onPress={next} icon={<Icon name="check" size={18} color="#fff" />}>
              Check my plate
            </Button>
            {blocked ? (
              <>
                {kind !== 'offline' ? (
                  <Button variant="secondary" accent={G} accentDeep={COLORS.greenDeep} size="lg" fullWidth onPress={() => photo && start(photo.uri, photo.base64, photo.mimeType)}>
                    Try again
                  </Button>
                ) : null}
                <Button variant="secondary" accent={G} accentDeep={COLORS.greenDeep} size="lg" fullWidth onPress={logByName}>
                  Log it by name
                </Button>
              </>
            ) : null}
            <Pressable onPress={retake} accessibilityRole="button" style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ color: COLORS.textMuted, fontSize: 15, fontFamily: BG[600] }}>Retake the photo</Text>
            </Pressable>
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

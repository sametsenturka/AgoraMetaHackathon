import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { friendlyError } from '@/lib/errors';
import { compress, pickImage } from '@/services/media';
import type { PickedImage } from '@/services/media';
import { draftFromPhoto } from '@/state/mealDraft';
import { Button, Notice } from '@/ui/components';
import { Glyph } from '@/ui/icons';
import { C, PAD, S, typo } from '@/ui/theme';

/** Full-screen meal camera: shoot or pick a photo, then hand it to the estimate screen in the Yemek tab. */
export default function CameraScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const working = useRef(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The permission may have been switched on in the phone's settings meanwhile.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') getPermission().catch(() => undefined);
    });
    return () => sub.remove();
  }, [getPermission]);

  const granted = permission?.granted ?? false;

  const close = () => (router.canGoBack() ? router.back() : router.replace('/food'));

  const take = async (get: () => Promise<PickedImage | null>) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError(null);
    try {
      const picked = await get();
      if (picked) {
        draftFromPhoto(picked);
        // Opened without a screen under it (a link), the camera is swapped for the estimate rather than left behind it, still busy.
        if (router.canGoBack()) {
          router.back();
          router.push('/food/estimate');
        } else {
          router.replace('/food/estimate');
        }
        return; // stays busy while the camera closes
      }
    } catch (e) {
      setError(friendlyError(e));
    }
    working.current = false;
    setBusy(false);
  };

  const shoot = () =>
    take(async () => {
      const photo = await camera.current?.takePictureAsync({ quality: 0.8 });
      return photo ? compress(photo.uri) : null;
    });

  const ask = () => requestPermission().catch((e) => setError(friendlyError(e)));
  const openSettings = () => Linking.openSettings().catch((e) => setError(friendlyError(e)));

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <StatusBar style="light" />
      <View style={styles.top}>
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Cancel" style={({ pressed }) => [styles.cancel, pressed && { opacity: 0.6 }]}>
          <Text style={styles.cancelText}>‹ Cancel</Text>
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          Meal photo
        </Text>
        <View style={{ width: 76 }} />
      </View>

      <View style={styles.viewfinder}>
        {granted ? (
          <>
            <CameraView
              ref={camera}
              style={StyleSheet.absoluteFill}
              facing="back"
              onCameraReady={() => setReady(true)}
              onMountError={() => setError('Could not open the camera. You can pick a photo from the gallery.')}
            />
            <View style={styles.frame} pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel="Camera view. Fit the whole plate in the frame.">
              <View style={[styles.corner, styles.topLeft]} />
              <View style={[styles.corner, styles.topRight]} />
              <View style={[styles.corner, styles.bottomLeft]} />
              <View style={[styles.corner, styles.bottomRight]} />
              <Text style={styles.hint}>Fit the whole plate in the frame</Text>
            </View>
          </>
        ) : permission ? (
          <View style={styles.ask}>
            <Glyph name="camera" size={32} color={C.line} />
            <Text style={styles.askText}>
              {permission.canAskAgain
                ? 'Camera access is needed to photograph your plate. You can also pick from the gallery.'
                : 'Camera access is off. Turn it on in your phone settings or pick from the gallery.'}
            </Text>
            {permission.canAskAgain ? (
              <Button label="Allow camera" variant="outline" onPress={ask} />
            ) : (
              <Button label="Open settings" variant="outline" onPress={openSettings} />
            )}
          </View>
        ) : (
          <ActivityIndicator color={C.white} accessibilityLabel="Starting camera" />
        )}
      </View>

      {error ? (
        <View style={styles.error}>
          <Notice tone="error">{error}</Notice>
        </View>
      ) : null}

      <View style={styles.controls}>
        <View style={styles.side}>
          <Pressable
            onPress={() => take(() => pickImage('library'))}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Choose from gallery"
            accessibilityState={{ disabled: busy }}
            style={({ pressed }) => [styles.gallery, (pressed || busy) && { opacity: 0.6 }]}>
            <Glyph name="image" size={22} color={C.white} />
            <Text style={styles.galleryText}>Gallery</Text>
          </Pressable>
        </View>
        <Pressable
          onPress={shoot}
          disabled={!granted || !ready || busy}
          accessibilityRole="button"
          accessibilityLabel="Take photo"
          accessibilityState={{ disabled: !granted || !ready || busy, busy }}
          style={({ pressed }) => [styles.shutter, (!granted || !ready) && !busy && { opacity: 0.4 }, pressed && { opacity: 0.7 }]}>
          <View style={styles.shutterInner}>{busy ? <ActivityIndicator color={C.ink} /> : null}</View>
        </Pressable>
        <View style={styles.side} />
      </View>
      {/* The design's "yalnızca kalori tahmini için" left out that the photo is also kept with the meal (the Yemek thumbnail). */}
      <Text style={[styles.privacy, { paddingBottom: Math.max(28, insets.bottom + S.md) }]}>The photo is only used to estimate calories and log your meal.</Text>
    </SafeAreaView>
  );
}

const CORNER = 28;
const EDGE = 3;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.ink },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: S.sm, paddingHorizontal: S.md },
  cancel: { height: 44, paddingHorizontal: S.sm, justifyContent: 'center' },
  cancelText: { ...typo.body, color: C.line },
  title: { ...typo.bodySemibold, color: C.white },
  viewfinder: {
    flex: 1,
    marginHorizontal: S.md,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: C.viewfinder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: { width: 280, height: 280, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: C.white },
  topLeft: { top: 0, left: 0, borderTopWidth: EDGE, borderLeftWidth: EDGE, borderTopLeftRadius: 10 },
  topRight: { top: 0, right: 0, borderTopWidth: EDGE, borderRightWidth: EDGE, borderTopRightRadius: 10 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: EDGE, borderLeftWidth: EDGE, borderBottomLeftRadius: 10 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: EDGE, borderRightWidth: EDGE, borderBottomRightRadius: 10 },
  // A soft shadow keeps the hint readable over a bright plate.
  hint: { ...typo.body, maxWidth: 200, textAlign: 'center', color: C.line, textShadowColor: C.ink, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 6 },
  ask: { alignItems: 'center', gap: S.lg, paddingHorizontal: S.xl, maxWidth: 340 },
  askText: { ...typo.body, textAlign: 'center', color: C.line },
  error: { marginHorizontal: S.md, marginTop: S.md },
  controls: { flexDirection: 'row', alignItems: 'center', paddingTop: S.xl, paddingHorizontal: PAD, paddingBottom: S.md },
  side: { flex: 1, alignItems: 'flex-start' },
  gallery: { height: 44, paddingHorizontal: S.sm, flexDirection: 'row', alignItems: 'center', gap: 6 },
  galleryText: { ...typo.body, color: C.white },
  shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: C.white, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  privacy: { ...typo.small, textAlign: 'center', color: C.faint, paddingHorizontal: PAD },
});

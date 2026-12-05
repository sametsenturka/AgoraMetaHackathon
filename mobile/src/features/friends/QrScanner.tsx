import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Linking from 'expo-linking';
import { useIsFocused } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/ui/components';
import { C, typo } from '@/ui/theme';

/**
 * The dark QR viewfinder of "Gruba katıl". The camera runs only while the screen is in front and
 * permission is given; nothing is asked until "Kamerayı aç" is pressed. `paused` stops reading.
 */
export function QrScanner({ onScan, paused }: { onScan: (data: string) => void; paused: boolean }) {
  const [permission, requestPermission] = useCameraPermissions();
  const focused = useIsFocused();
  const [asking, setAsking] = useState(false);
  const live = focused && permission?.granted === true;
  const blocked = permission !== null && !permission.granted;

  const ask = async () => {
    setAsking(true);
    try {
      await requestPermission();
    } finally {
      setAsking(false);
    }
  };

  return (
    <View
      style={styles.box}
      accessible={live}
      accessibilityRole={live ? 'image' : undefined}
      accessibilityLabel={live ? 'QR code scanner. Bring the QR code into the frame.' : undefined}>
      {live ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={paused ? undefined : (result) => onScan(result.data)}
        />
      ) : null}
      <View style={styles.frame} pointerEvents="none">
        <View style={[styles.corner, styles.topLeft]} />
        <View style={[styles.corner, styles.topRight]} />
        <View style={[styles.corner, styles.bottomLeft]} />
        <View style={[styles.corner, styles.bottomRight]} />
        {live ? <View style={styles.scanLine} /> : null}
      </View>
      {permission && !permission.granted ? (
        <View style={styles.center}>
          {permission.canAskAgain ? (
            <Button label="Open camera" variant="outline" size="md" icon="camera" loading={asking} onPress={ask} />
          ) : (
            <>
              <Text style={styles.note}>
                {Platform.OS === 'web'
                  ? 'Camera access is off. You can turn it on in your browser\'s site settings.'
                  : 'Camera access is off. You can turn it on in your phone settings.'}
              </Text>
              {Platform.OS !== 'web' ? <Button label="Open settings" variant="outline" size="md" onPress={() => void Linking.openSettings()} /> : null}
            </>
          )}
        </View>
      ) : null}
      <Text style={styles.caption}>{blocked ? 'Camera access is needed to scan the QR code' : 'Bring the QR code into the frame'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: 240, borderRadius: 16, backgroundColor: C.viewfinder, overflow: 'hidden' },
  // 168px square, centered a little above the middle to leave room for the caption.
  frame: { position: 'absolute', left: '50%', top: '50%', width: 168, height: 168, marginLeft: -84, marginTop: -96 },
  corner: { position: 'absolute', width: 28, height: 28, borderColor: C.white },
  topLeft: { left: 0, top: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 10 },
  topRight: { right: 0, top: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 10 },
  bottomLeft: { left: 0, bottom: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 10 },
  bottomRight: { right: 0, bottom: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 10 },
  scanLine: { position: 'absolute', left: 12, right: 12, top: '58%', height: 2, borderRadius: 1, backgroundColor: C.yellow },
  center: { position: 'absolute', left: 0, right: 0, top: 24, height: 168, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 24 },
  note: { ...typo.small, color: C.white, textAlign: 'center' },
  caption: { ...typo.small, lineHeight: 16, color: C.white, position: 'absolute', left: 0, right: 0, bottom: 16, textAlign: 'center' },
});

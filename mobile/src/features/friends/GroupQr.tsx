import QRCode from 'qrcode';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import type { Group } from '@/data/groups';
import { friendlyError } from '@/lib/errors';
import { Button, H3, Small } from '@/ui/components';
import { C, num, S } from '@/ui/theme';

import { shareOrCopy } from './share';

/** White margin around the code, in modules (the QR standard asks for four). */
const QUIET = 4;

/**
 * `value` as a QR code from the qrcode package's modules, drawn with react-native-svg: a white
 * square and the dark modules as one path of horizontal runs, in module units. One path rather than
 * a rect per run: separate shapes sharing an edge at a fractional pixel leave hairline seams. The
 * drawn size rounds `size` down to whole points per module.
 */
export function QrCode({ value, size }: { value: string; size: number }) {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: 'M' });
  const n = modules.size;
  const count = n + QUIET * 2;
  const side = Math.max(1, Math.floor(size / count)) * count;
  let d = '';
  for (let row = 0; row < n; row++) {
    let col = 0;
    while (col < n) {
      if (!modules.get(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < n && modules.get(row, col)) col++;
      d += `M${start + QUIET} ${row + QUIET}h${col - start}v1h-${col - start}z`;
    }
  }
  return (
    <Svg width={side} height={side} viewBox={`0 0 ${count} ${count}`} accessibilityRole="image" accessibilityLabel={`QR code: ${value}`}>
      <Rect x={0} y={0} width={count} height={count} fill={C.white} />
      <Path d={d} fill={C.ink} />
    </Svg>
  );
}

/** The group's invite code as a QR to scan from another phone, the code itself, and a way to share it. */
export function GroupQrModal({ group, visible, onClose }: { group: Group; visible: boolean; onClose: () => void }) {
  const [note, setNote] = useState<string | null>(null);

  const share = async () => {
    setNote(null);
    try {
      const how = await shareOrCopy(`Join the ${group.name} group on Agora with this code: ${group.code}`);
      if (how === 'copied') setNote('Could not open sharing; the code was copied to the clipboard.');
    } catch (e) {
      setNote(friendlyError(e));
    }
  };
  const close = () => {
    setNote(null);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={styles.center}>
        <Pressable style={styles.backdrop} onPress={close} accessibilityElementsHidden importantForAccessibility="no" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={{ gap: 4 }}>
            <H3 style={{ textAlign: 'center' }}>{group.name}</H3>
            <Small style={{ textAlign: 'center' }}>Anyone who scans or enters this code joins the group.</Small>
          </View>
          <QrCode value={group.code} size={220} />
          <Text style={styles.code} selectable>
            {group.code}
          </Text>
          {note ? <Small style={{ textAlign: 'center' }}>{note}</Small> : null}
          <View style={styles.actions}>
            <Button label="Share" icon="share" onPress={share} />
            <Button label="Close" variant="outline" onPress={close} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: S.xl },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: C.ink, opacity: 0.4 },
  sheet: { width: '100%', maxWidth: 360, alignItems: 'center', gap: S.lg, padding: S.xl, borderRadius: 16, backgroundColor: C.card },
  code: { ...num(28, 'bold'), letterSpacing: 1.5, textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: S.sm },
});

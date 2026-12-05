import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { logWeight } from '@/data/weights';
import { friendlyError } from '@/lib/errors';
import { Button, Field, H3, Row } from '@/ui/components';
import { C, PAD, RADIUS, S, typo } from '@/ui/theme';

const MIN_KG = 35;
const MAX_KG = 250;

/** "Bugünkü kilonu gir": one number in kg, saved as today's weigh-in. */
export function WeightModal({
  visible,
  uid,
  placeholder,
  onClose,
  onSaved,
}: {
  visible: boolean;
  uid: string;
  /** The last weight, as a hint in the empty field. */
  placeholder?: string;
  onClose: () => void;
  onSaved: (kg: number) => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function close() {
    if (saving) return;
    setError(null);
    onClose();
  }

  async function save() {
    // The keyboard's return key can fire again while the first save is still running.
    if (saving) return;
    const kg = Number(text.trim().replace(',', '.'));
    if (!text.trim() || !Number.isFinite(kg) || kg < MIN_KG || kg > MAX_KG) {
      setError(`Enter a value between ${MIN_KG} and ${MAX_KG} kg.`);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await logWeight(uid, kg);
      setText('');
      onSaved(kg);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView behavior="padding" style={styles.wrap}>
        <Pressable style={styles.scrim} onPress={close} accessibilityRole="button" accessibilityLabel="Close" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <H3>Today's weight</H3>
          <Field
            label="Weight"
            suffix="kg"
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            placeholder={placeholder}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={() => void save()}
          />
          {error ? (
            <Text style={[typo.small, { color: C.error }]} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Row gap={S.sm}>
            <Button label="Cancel" variant="outline" onPress={close} disabled={saving} style={{ flex: 1 }} />
            <Button label="Save" onPress={() => void save()} loading={saving} style={{ flex: 1 }} />
          </Row>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', padding: PAD },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: C.ink, opacity: 0.4 },
  sheet: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: S.md, padding: S.lg, borderRadius: RADIUS.card, backgroundColor: C.card },
});

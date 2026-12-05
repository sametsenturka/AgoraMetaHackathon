import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Glyph } from '@/ui/icons';
import { C, S, typo } from '@/ui/theme';

/**
 * − portion + on the meal estimate. At the smallest portion the minus becomes a trash can that
 * removes the food (`removes`).
 */
export function PortionStepper({
  name,
  label,
  removes,
  incDisabled,
  onDec,
  onInc,
}: {
  /** The food, for screen readers: "Mercimek çorbası azalt". */
  name: string;
  label: string;
  removes: boolean;
  incDisabled: boolean;
  onDec: () => void;
  onInc: () => void;
}) {
  return (
    <View style={styles.stepper}>
      <Pressable
        onPress={onDec}
        accessibilityRole="button"
        accessibilityLabel={removes ? `Remove ${name}` : `Decrease ${name}`}
        style={({ pressed }) => [styles.button, pressed && { opacity: 0.4 }]}>
        <Glyph name={removes ? 'trash' : 'minus'} size={18} />
      </Pressable>
      <Text style={styles.value} numberOfLines={1}>
        {label}
      </Text>
      <Pressable
        onPress={onInc}
        disabled={incDisabled}
        accessibilityRole="button"
        accessibilityLabel={`Increase ${name}`}
        accessibilityState={{ disabled: incDisabled }}
        style={({ pressed }) => [styles.button, (pressed || incDisabled) && { opacity: 0.4 }]}>
        <Glyph name="plus" size={18} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
  button: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  value: { ...typo.bodySemibold, minWidth: 64, textAlign: 'center', fontVariant: ['tabular-nums'] },
});

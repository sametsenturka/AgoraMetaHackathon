import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { TextInputProps } from 'react-native';

import { Button, Field } from '@/ui/components';
import { C, F, RADIUS, S, typo } from '@/ui/theme';

import { changeText } from './text';

/** "+ Arkadaş ekle" beside a 24px title: a text link with a 44px touch area that does not grow the row. */
export function HeaderLink({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={{ left: 8, right: 8 }}
      style={({ pressed }) => [styles.headerLink, pressed && { opacity: 0.6 }]}>
      <Text style={typo.bodySemibold}>{label}</Text>
    </Pressable>
  );
}

/**
 * "Tebrik et": the 52px page button (primary) or the 44px one inside the ranking banner (outline).
 * Agora has no messaging, so it opens the share sheet with a congratulation and the hint says so.
 */
export function CheerButton({ onPress, variant = 'primary' }: { onPress: () => void; variant?: 'primary' | 'outline' }) {
  return (
    <Button
      label="Congratulate"
      variant={variant}
      size={variant === 'primary' ? 'lg' : 'md'}
      onPress={onPress}
      accessibilityHint="Opens the share menu with a congrats message. The app has no messaging; you send it from there."
    />
  );
}

/** "Dünden 4 puan yukarıda": yellow when the score went up, gray otherwise. */
export function ChangePill({ delta, since }: { delta: number; since: 'day' | 'week' }) {
  return (
    <View style={[styles.pill, { backgroundColor: Math.round(delta) > 0 ? C.yellow : C.soft }]}>
      <Text style={typo.bodySemibold}>{changeText(delta, since)}</Text>
    </View>
  );
}

/** Earned badges as yellow pills. */
export function BadgePills({ names }: { names: readonly string[] }) {
  return (
    <View style={styles.pills}>
      {names.map((name) => (
        <View key={name} style={[styles.pill, styles.badge]}>
          <Text style={styles.badgeText}>{name}</Text>
        </View>
      ))}
    </View>
  );
}

/** A group's two letters on a rounded gray square: 36px in lists, 48px on the group's page. */
export function Initials({ text, large }: { text: string; large?: boolean }) {
  return (
    <View style={[styles.initials, large && styles.initialsLarge]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={[large ? typo.body : typo.small, { fontFamily: F.bold, color: C.ink }]}>{text}</Text>
    </View>
  );
}

/** A person's letter: 36px on gray in the people lists, 64px on black on a friend's page (bold, as the design). */
export function PersonAvatar({ letter, large }: { letter: string; large?: boolean }) {
  return (
    <View style={[styles.avatar, large && styles.avatarLarge]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={large ? styles.avatarLargeText : styles.avatarText}>{letter}</Text>
    </View>
  );
}

/** The quiet gray note of a friend's page (no border, unlike Notice). */
export function Note({ children }: { children: string }) {
  return (
    <View style={styles.note}>
      <Text style={[typo.small, { color: C.ink }]}>{children}</Text>
    </View>
  );
}

/** The design's form field: 13px semibold label over a 52px input with 17px text. */
export function InputField({ label, style, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <Field accessibilityLabel={label} {...props} style={[styles.input, style]} />
    </View>
  );
}

export function Loading() {
  return <ActivityIndicator color={C.ink} style={{ paddingVertical: S.lg }} accessibilityLabel="Loading" />;
}

const styles = StyleSheet.create({
  headerLink: { minHeight: 44, marginVertical: -12, justifyContent: 'center' },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 2, borderRadius: 12 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
  badge: { backgroundColor: C.yellow },
  badgeText: { fontFamily: F.semibold, fontSize: 13, lineHeight: 20, color: C.ink },
  initials: { width: 36, height: 36, borderRadius: 8, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  initialsLarge: { width: 48, height: 48, borderRadius: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.track, alignItems: 'center', justifyContent: 'center' },
  avatarLarge: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.ink },
  avatarText: { fontFamily: F.bold, fontSize: 15, lineHeight: 20, color: C.ink },
  avatarLargeText: { fontFamily: F.bold, fontSize: 26, lineHeight: 32, color: C.white },
  note: { paddingVertical: S.md, paddingHorizontal: S.lg, borderRadius: RADIUS.card, backgroundColor: C.soft },
  label: { fontFamily: F.semibold, fontSize: 13, lineHeight: 16, color: C.ink },
  input: { height: 52, paddingHorizontal: 14, fontSize: 17 },
});

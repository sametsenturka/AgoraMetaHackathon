import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useSignedIn } from '@/lib/auth';

import { Glyph } from './icons';
import type { GlyphName } from './icons';
import { C, F, MAX_WIDTH, SHADOW, typo } from './theme';

/** The five tabs, in order. Other routes in app/(tabs) (older screens) get no button. */
const TABS: readonly { name: string; label: string; icon: GlyphName | null }[] = [
  { name: 'index', label: 'Home', icon: 'home' },
  { name: 'food', label: 'Food', icon: 'food' },
  { name: 'workout', label: 'Workout', icon: 'workout' },
  { name: 'friends', label: 'Friends', icon: 'friends' },
  { name: 'you', label: 'You', icon: null },
];

function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return open;
}

/** Floating pill tab bar from the design: white, 64px, the active tab filled black. */
export function TabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { author } = useSignedIn();
  const keyboardOpen = useKeyboardOpen();
  // Android resizes the window for the keyboard, which would lift the bar above it.
  if (keyboardOpen && Platform.OS === 'android') return null;

  const focused = state.routes[state.index]?.name;
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(12, insets.bottom) }]}>
      <View style={styles.bar} accessibilityRole="tablist">
        {TABS.map((tab) => {
          const route = state.routes.find((r) => r.name === tab.name);
          if (!route) return null;
          const active = focused === tab.name;
          const onPress = () => {
            // A press on the open tab is passed on too: its stack goes back to the first screen.
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!active && !event.defaultPrevented) navigateToTab(route.key);
          };
          const color = active ? C.white : C.mute;
          return (
            <Pressable
              key={tab.name}
              onPress={onPress}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={tab.label}
              style={({ pressed }) => [styles.item, active && styles.itemActive, pressed && !active && { opacity: 0.6 }]}>
              {tab.icon ? (
                <Glyph name={tab.icon} color={color} />
              ) : (
                <View style={[styles.avatar, { backgroundColor: active ? C.white : C.ink }]}>
                  <Text style={[styles.avatarText, { color: active ? C.ink : C.white }]}>{author.avatar}</Text>
                </View>
              )}
              <Text style={[typo.tiny, { color }]} numberOfLines={1}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: C.bg, paddingHorizontal: 12 },
  bar: {
    height: 64,
    padding: 5,
    gap: 2,
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 32,
    backgroundColor: C.card,
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
    ...SHADOW,
  },
  item: { flex: 1, borderRadius: 26, alignItems: 'center', justifyContent: 'center', gap: 2 },
  itemActive: { backgroundColor: C.ink },
  avatar: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: F.semibold, fontSize: 12, lineHeight: 14 },
});

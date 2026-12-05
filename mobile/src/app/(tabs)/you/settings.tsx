import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { DEFAULT_PREFS, setPrefs, watchPrefs } from '@/data/prefs';
import type { PrefsDoc } from '@/data/types';
import { useLive } from '@/data/useLive';
import { useHealthSetup } from '@/features/you/data';
import { SLEEP_TARGET_H } from '@/features/you/metrics';
import { signOutUser, useAuth, useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { n0, water } from '@/lib/format';
import { Avatar, BackLink, H2, ListCard, ListRow, Notice, Screen, Section, Small, Tag, Toggle } from '@/ui/components';
import { C, S, typo } from '@/ui/theme';

function Value({ children }: { children: string }) {
  return <Text style={[typo.body, styles.tabular]}>{children}</Text>;
}

/** A notification row. The whole 56px row toggles, since the switch on its own is smaller than a 44px touch target. */
function ToggleRow({
  title,
  subtitle,
  value,
  onChange,
  disabled,
  last,
}: {
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled: boolean;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={`${title}. ${subtitle}`}
      accessibilityState={{ checked: value, disabled }}
      style={({ pressed }) => [styles.row, !last && styles.rowLine, pressed && { opacity: 0.6 }]}>
      <View style={styles.grow}>
        <Text style={typo.body}>{title}</Text>
        <Text style={typo.small}>{subtitle}</Text>
      </View>
      {/* The row is the switch for screen readers; the visual switch still takes taps of its own. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Toggle value={value} onChange={onChange} accessibilityLabel={title} disabled={disabled} />
      </View>
    </Pressable>
  );
}

export default function SettingsScreen() {
  const { uid, author } = useSignedIn();
  const { user } = useAuth();
  const setup = useHealthSetup(uid);
  const prefs = useLive(uid, watchPrefs(uid), DEFAULT_PREFS);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const targets = setup.data?.targets;
  const demo = user?.isAnonymous ?? false;

  async function save(patch: Partial<PrefsDoc>) {
    setError(null);
    try {
      await setPrefs(uid, patch);
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  async function signOut() {
    try {
      await signOutUser();
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  function confirmSignOut() {
    const message = demo ? 'This is a demo account: if you sign out it can\'t be opened again.' : 'You will need your email and password to sign back in.';
    // Alert has no buttons on the web.
    if (Platform.OS === 'web') {
      if (window.confirm(`Sign out?\n${message}`)) void signOut();
      return;
    }
    Alert.alert('Sign out?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  return (
    <Screen contentStyle={{ paddingTop: S.md }}>
      <BackLink label="Today" />
      <H2>Profile and settings</H2>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {setup.error ? <Notice tone="error">{friendlyError(setup.error)}</Notice> : null}
      {prefs.error ? <Notice tone="error">{friendlyError(prefs.error)}</Notice> : null}

      <Section title="Your daily targets">
        <ListCard>
          <ListRow title="Sleep" right={<Value>{`${SLEEP_TARGET_H} h`}</Value>} />
          <ListRow title="Steps" right={<Value>{targets ? n0(targets.steps) : '—'}</Value>} />
          <ListRow title="Water" right={<Value>{targets ? water(targets.waterMl) : '—'}</Value>} />
          <ListRow title="Calories" right={<Value>{targets ? `${n0(targets.kcal)} kcal` : '—'}</Value>} last />
        </ListCard>
        <Small>Targets are based on your height, weight and age.</Small>
      </Section>

      <Section title="Connections">
        <ListCard>
          <ListRow
            title="Your phone's health data"
            subtitle="Sleep and steps"
            right={
              // Tag aligns itself to the top; the wrapper keeps it centred in the row.
              <View>
                <Tag label="Soon" />
              </View>
            }
            minHeight={56}
            last
          />
        </ListCard>
      </Section>

      <Section title="Notifications">
        <ListCard>
          <ToggleRow
            title="Evening reminder"
            subtitle="Every day at 21:00"
            value={prefs.data.eveningReminder}
            onChange={(v) => void save({ eveningReminder: v })}
            disabled={prefs.loading}
          />
          <ToggleRow
            title="Friend congrats"
            subtitle="When someone congratulates you"
            value={prefs.data.cheers}
            onChange={(v) => void save({ cheers: v })}
            disabled={prefs.loading}
            last
          />
        </ListCard>
        <Small>This version doesn't send notifications yet; your choice is saved.</Small>
      </Section>

      <Section title="Privacy">
        <ListCard>
          <Pressable
            onPress={() => setPrivacyOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityLabel="What your friends see: score, streak and badges"
            accessibilityState={{ expanded: privacyOpen }}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
            <View style={styles.grow}>
              <Text style={typo.body}>What your friends see</Text>
              <Text style={typo.small}>Score, streak and badges</Text>
            </View>
            <Text style={[typo.body, styles.chevron, privacyOpen && styles.chevronOpen]}>›</Text>
          </Pressable>
          {privacyOpen ? (
            <Text style={[typo.small, styles.explain]}>
              Your friends see your name, health score and its change since yesterday, your logging streak and badges. They can't see your meals, chat notes, or sleep, steps and
              weight logs.
            </Text>
          ) : null}
        </ListCard>
      </Section>

      <Section title="Account">
        <ListCard>
          <ListRow
            title={author.displayName}
            subtitle={demo ? 'Demo account' : (user?.email ?? undefined)}
            left={<Avatar letter={author.avatar} size={36} />}
            minHeight={56}
          />
          <ListRow title="Sign out" onPress={confirmSignOut} accessibilityLabel="Sign out of your account" minHeight={48} last />
        </ListCard>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabular: { fontVariant: ['tabular-nums'] },
  // As a ListRow with minHeight 56.
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 56, paddingVertical: S.sm },
  rowLine: { borderBottomWidth: 1, borderBottomColor: C.line },
  grow: { flex: 1 },
  chevron: { color: C.mute },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  explain: { paddingBottom: S.md },
});

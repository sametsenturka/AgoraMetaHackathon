import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';

import { findGroup, leaveGroup, watchMyGroupIds } from '@/data/groups';
import { useLive } from '@/data/useLive';
import { GroupQrModal } from '@/features/friends/GroupQr';
import { ChangePill, Initials, Loading } from '@/features/friends/parts';
import { RankList } from '@/features/friends/RankList';
import { myStanding } from '@/features/friends/standing';
import { countOf } from '@/features/friends/text';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { n0 } from '@/lib/format';
import { BackLink, Button, Card, EmptyState, H2, Notice, ProgressBar, Screen, Section, Small, Tag } from '@/ui/components';
import { C, num, S, typo } from '@/ui/theme';

/** A corporate group you joined: its average, this week's goal and the ranking with you in it. */
export default function GroupScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { uid, profile } = useSignedIn();
  const mine = useLive(uid, watchMyGroupIds(uid), [] as string[]);
  const [qrOpen, setQrOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const group = findGroup(typeof params.id === 'string' ? params.id : '');
  // While leaving, the membership disappears before the screen closes: keep showing the group.
  const member = group !== undefined && (mine.data.includes(group.id) || leaving);
  const standing = group ? myStanding(group, profile) : null;

  if (mine.loading || mine.error || !group || !member || !standing) {
    return (
      <Screen contentStyle={{ paddingTop: S.md }}>
        <BackLink label="Friends" />
        {mine.error ? (
          <Notice tone="error">{friendlyError(mine.error)}</Notice>
        ) : mine.loading || (member && !standing) ? (
          <Loading />
        ) : (
          <EmptyState
            title={group ? 'You are not a member of this group' : 'Group not found'}
            body="You join groups with a QR code or invite code from your organization."
            action={<Button label="Join a group" size="md" onPress={() => router.push('/friends/join')} />}
          />
        )}
      </Screen>
    );
  }

  const { goal } = group;

  const leave = async () => {
    setLeaving(true);
    setError(null);
    try {
      await leaveGroup(uid, group.id);
      if (router.canGoBack()) router.back();
      else router.replace('/friends');
    } catch (e) {
      setLeaving(false);
      setError(e);
    }
  };

  const confirmLeave = () => {
    const message = `You will leave the ${group.name} ranking. You can rejoin with the same code.`;
    // Alert has no buttons on the web.
    if (Platform.OS === 'web') {
      if (globalThis.confirm(`Leave the group? ${message}`)) void leave();
      return;
    }
    Alert.alert('Leave group', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => void leave() },
    ]);
  };

  return (
    <>
      <Screen contentStyle={{ paddingTop: S.md }}>
        <BackLink label="Friends" />
        <View style={styles.header}>
          <Initials text={group.initials} large />
          <View style={styles.who}>
            <View style={styles.nameRow}>
              <H2 style={{ flexShrink: 1 }}>{group.name}</H2>
              <View>
                <Tag label="Sample" />
              </View>
            </View>
            <Small>{`${group.org} · ${n0(group.size)} people${standing.leader ? ' · you lead' : ''}`}</Small>
          </View>
        </View>

        <View style={{ gap: 4 }}>
          <View style={styles.averageRow} accessible accessibilityLabel={`Group average ${standing.average}`}>
            <Text style={styles.average}>{standing.average}</Text>
            <Text style={[typo.body, { color: C.mute }]}>group average</Text>
          </View>
          <ChangePill delta={standing.weekChange} since="week" />
        </View>

        <Card style={{ gap: S.sm }}>
          <View style={styles.goalHead}>
            <Text style={typo.section} accessibilityRole="header">
              This week's goal
            </Text>
            <Small>{goal.daysLeft} days left</Small>
          </View>
          <Text style={typo.bodySemibold}>{goal.title}</Text>
          <ProgressBar value={goal.done / goal.total} />
          <Text style={[typo.small, styles.tabular]}>{`${countOf(goal.done)} of ${n0(goal.total)} entries logged`}</Text>
        </Card>

        <Section title="Group ranking">
          <RankList items={standing.rows.map((r) => ({ id: r.me ? 'me' : r.name, rank: r.rank, name: r.name, me: r.me, score: r.score, delta: r.delta }))} />
          {group.spread ? <Small>{`Showing the top ${group.members.length} of ${n0(group.size)} people and your place.`}</Small> : null}
        </Section>

        <Button label="Show the group QR code" variant="outline" onPress={() => setQrOpen(true)} style={{ height: 48 }} />
        {error ? <Notice tone="error">{friendlyError(error)}</Notice> : null}
        <Button label="Leave group" variant="quiet" onPress={confirmLeave} loading={leaving} />
      </Screen>
      <GroupQrModal group={group} visible={qrOpen} onClose={() => setQrOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  who: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm },
  averageRow: { flexDirection: 'row', alignItems: 'baseline', gap: S.sm },
  average: { ...num(48, 'extrabold'), lineHeight: 48, letterSpacing: -1.5 },
  goalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  tabular: { fontVariant: ['tabular-nums'] },
});

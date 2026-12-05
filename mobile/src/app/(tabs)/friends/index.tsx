import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { GROUPS, watchMyGroupIds } from '@/data/groups';
import type { Group } from '@/data/groups';
import type { UserProfile } from '@/data/types';
import { useLive } from '@/data/useLive';
import { useFriendsRanking } from '@/data/useRanking';
import { CheerButton, HeaderLink, Initials, Loading } from '@/features/friends/parts';
import { RankList } from '@/features/friends/RankList';
import type { RankItem } from '@/features/friends/RankList';
import { shareOrCopy } from '@/features/friends/share';
import { myStanding } from '@/features/friends/standing';
import { cheerRisers, risersLine } from '@/features/friends/text';
import { badgeNames } from '@/features/friends/usePerson';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { firstName, n0, shortName } from '@/lib/format';
import { Button, Card, EmptyState, H2, Notice, Row, Screen, Small, Tag, useFlash } from '@/ui/components';
import { C, F, RADIUS, S, typo } from '@/ui/theme';

/** Friends tab: you and the people you follow by health score, then the corporate groups you joined. */
export default function FriendsScreen() {
  const router = useRouter();
  const { uid, profile } = useSignedIn();
  const ranking = useFriendsRanking();
  const memberships = useLive(uid, watchMyGroupIds(uid), [] as string[]);
  const [error, setError] = useState<unknown>(null);
  const [flashNode, flash] = useFlash();

  const friends = ranking.rows.filter((r) => !r.me);
  const risers = friends.filter((r) => r.delta !== null && Math.round(r.delta) > 0).map((r) => firstName(r.name));
  // Friends without a score yet are not ranked.
  const unscored = ranking.friendIds.filter((id) => !ranking.rows.some((r) => r.id === id)).length;
  const items: RankItem[] = ranking.rows.map((r) => ({
    id: r.id,
    rank: r.rank,
    name: shortName(r.name),
    me: r.me,
    score: r.score,
    delta: r.delta,
    badges: badgeNames(r.badges).length,
    onPress: r.me ? undefined : () => router.push({ pathname: '/friends/person/[uid]', params: { uid: r.id } }),
  }));
  const groups = GROUPS.filter((g) => memberships.data.includes(g.id));

  const cheer = async () => {
    setError(null);
    try {
      if ((await shareOrCopy(cheerRisers(risers))) === 'copied') flash('Congrats message copied to clipboard');
    } catch (e) {
      setError(e);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen gap={S.xl} contentStyle={{ paddingTop: S.xl }}>
        <View style={styles.section}>
          <Row style={styles.head}>
            <H2>Friends</H2>
            <HeaderLink label="+ Add friend" accessibilityLabel="Add friend" onPress={() => router.push('/friends/add')} />
          </Row>
          {risers.length > 0 ? (
            <View style={styles.banner}>
              <View style={styles.plus} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Text style={styles.plusText}>+</Text>
              </View>
              <Text style={styles.bannerText}>{risersLine(risers)}</Text>
              <CheerButton variant="outline" onPress={cheer} />
            </View>
          ) : null}
          {error ? <Notice tone="error">{friendlyError(error)}</Notice> : null}
          {ranking.error ? <Notice tone="error">{friendlyError(ranking.error)}</Notice> : null}
          {items.length > 0 ? (
            <>
              <Row style={styles.captions}>
                <Text style={styles.caption}>Rank and name</Text>
                <Text style={styles.caption}>Change since yesterday, score</Text>
              </Row>
              <RankList items={items} />
            </>
          ) : null}
          {ranking.loading ? (
            <Loading />
          ) : friends.length === 0 && unscored === 0 ? (
            <EmptyState
              title="No friends yet"
              body="Share your invite link or find people by name. Your friends are ranked here by score."
              action={<Button label="Add friend" size="md" onPress={() => router.push('/friends/add')} />}
            />
          ) : null}
          {!ranking.loading && unscored > 0 ? <Small>{unscored} of your friends have no score yet; people without a score don't appear in the ranking.</Small> : null}
          {friends.some((r) => r.demo) ? <Small>Demo account: some friends are sample people.</Small> : null}
        </View>

        <View style={styles.section}>
          <Row style={styles.head}>
            <H2>Groups</H2>
            <HeaderLink label="+ Join group" accessibilityLabel="Join a group" onPress={() => router.push('/friends/join')} />
          </Row>
          {memberships.error ? (
            <Notice tone="error">{friendlyError(memberships.error)}</Notice>
          ) : memberships.loading ? (
            <Loading />
          ) : groups.length > 0 ? (
            <>
              <View style={styles.groups}>
                {groups.map((g, i) => (
                  <GroupItem
                    key={g.id}
                    group={g}
                    profile={profile}
                    last={i === groups.length - 1}
                    onPress={() => router.push({ pathname: '/friends/group/[id]', params: { id: g.id } })}
                  />
                ))}
              </View>
              <Small>Organization groups use sample data for now.</Small>
            </>
          ) : (
            <Card>
              <Small style={{ color: C.ink }}>You haven't joined a group yet. You can join with a QR code or invite code from your organization.</Small>
              <Button label="Join a group" variant="outline" size="md" onPress={() => router.push('/friends/join')} />
            </Card>
          )}
        </View>
      </Screen>
      {flashNode}
    </View>
  );
}

/** A joined group: initials, name, size (or your place in a large group), "Lider", the average. */
function GroupItem({ group, profile, last, onPress }: { group: Group; profile: UserProfile | null; last: boolean; onPress: () => void }) {
  const standing = myStanding(group, profile);
  const sub = group.spread && standing ? `${n0(group.size)} people · you are #${standing.myRank}` : `${group.org} · ${n0(group.size)} people`;
  const label = [group.name, sub, standing?.leader ? 'you lead' : null, standing ? `average ${standing.average}` : null].filter(Boolean).join(', ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens the group"
      style={({ pressed }) => [styles.groupRow, !last && styles.line, pressed && { opacity: 0.6 }]}>
      <Initials text={group.initials} />
      <View style={styles.groupText}>
        <Text style={typo.bodySemibold} numberOfLines={1}>
          {group.name}
        </Text>
        <Text style={[typo.small, styles.tabular]} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      {standing?.leader ? (
        <View>
          <Tag label="Leader" tone="yellow" />
        </View>
      ) : null}
      {standing ? (
        <View style={styles.average}>
          <Text style={[typo.body, styles.tabular]}>{standing.average}</Text>
          <Text style={styles.averageLabel}>average</Text>
        </View>
      ) : null}
      <Text style={[typo.body, { color: C.mute }]}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: S.sm },
  head: { justifyContent: 'space-between', alignItems: 'baseline' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    paddingVertical: 4,
    paddingRight: 4,
    paddingLeft: S.md,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: RADIUS.card,
    backgroundColor: C.card,
  },
  plus: { width: 28, height: 28, borderRadius: 14, backgroundColor: C.yellow, alignItems: 'center', justifyContent: 'center' },
  plusText: { fontFamily: F.bold, fontSize: 15, lineHeight: 20, color: C.ink },
  bannerText: { flex: 1, fontFamily: F.regular, fontSize: 14, lineHeight: 18, color: C.ink },
  captions: { justifyContent: 'space-between', paddingHorizontal: 9 },
  caption: { ...typo.small, lineHeight: 16 },
  groups: { borderWidth: 1, borderColor: C.line, borderRadius: RADIUS.card, backgroundColor: C.card, overflow: 'hidden' },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 60, paddingHorizontal: S.md, paddingVertical: S.sm },
  line: { borderBottomWidth: 1, borderBottomColor: C.line },
  groupText: { flex: 1, minWidth: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
  average: { alignItems: 'flex-end' },
  averageLabel: { fontFamily: F.regular, fontSize: 12, lineHeight: 16, color: C.mute },
});

import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { streak, watchNights } from '@/data/nights';
import { useLive } from '@/data/useLive';
import { signOutUser, useAuth, useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { dur, hm, shortDate } from '@/lib/format';
import { aiMode } from '@/services/ai';
import { BADGES } from '@/services/scoring';
import { Avatar, Card, Ghost, H2, H3, Mono, Notice, Row, Screen, Small } from '@/ui/components';
import { C, S } from '@/ui/theme';

export default function MeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { uid, profile, author } = useSignedIn();
  const nights = useLive(uid, watchNights(uid), []);
  const recent = [...nights.data].reverse().slice(0, 7);
  const earned = new Set(profile?.badges ?? []);

  return (
    <Screen>
      <Row gap={S.md}>
        <Avatar letter={author.avatar} size={56} tone="acc" />
        <View style={{ flex: 1 }}>
          <H2>{author.displayName}</H2>
          <Small>
            {profile?.healthScore !== undefined ? `Score ${Math.round(profile.healthScore)} · ` : ''}
            {profile?.points ?? 0} XP · {earned.size}/{BADGES.length} badges
          </Small>
        </View>
      </Row>

      <Card>
        <H3>Health score</H3>
        <Row style={{ flexWrap: 'wrap' }}>
          <Ghost small label={profile?.healthScore !== undefined ? 'Retake the survey' : 'Start the survey'} onPress={() => router.push('/health/setup')} />
          <Ghost small label="Ranking" onPress={() => router.push('/leaderboard')} />
        </Row>
        <Small>Only you can see your survey answers; the ranking shows just your score.</Small>
      </Card>

      <Card>
        <H3>Badges</H3>
        {BADGES.map((b) => (
          <Row key={b.id} gap={S.md}>
            <View style={[styles.badge, earned.has(b.id) && { backgroundColor: C.acc, borderColor: C.acc }]}>
              {earned.has(b.id) && <Text style={{ color: C.bg, fontSize: 12 }}>✓</Text>}
            </View>
            <Small style={{ color: earned.has(b.id) ? C.ink : C.mute }}>{b.name}</Small>
          </Row>
        ))}
      </Card>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <H3>Nights</H3>
          <Ghost small label="Log a night" onPress={() => router.push('/night/new')} />
        </Row>
        {nights.error && <Notice tone="error">{friendlyError(nights.error)}</Notice>}
        {recent.length === 0 && !nights.loading && <Small>No nights logged yet. Sleep is part of your daily score.</Small>}
        {recent.map((n) => (
          <Row key={n.id} style={styles.night}>
            <Text style={styles.nightDate}>{shortDate(n.date)}</Text>
            <Text style={styles.nightSleep}>{dur(n.sleepHours)}</Text>
            <Small style={{ flex: 1, textAlign: 'right' }}>bed {hm(n.bedtime)}</Small>
          </Row>
        ))}
        {nights.data.length > 0 && <Small>{streak(nights.data.map((n) => n.date))} -night logging streak</Small>}
      </Card>

      <Card>
        <Mono>This version</Mono>
        <Small>Data: Firebase Authentication and Firestore.</Small>
        <Small>Server: {aiMode === 'mock' ? 'not connected (EXPO_PUBLIC_AI_URL is not set).' : 'connected; the score and meal estimates are computed on the server.'}</Small>
      </Card>

      {user?.isAnonymous && <Small>This is a demo account: if you sign out it can't be opened again.</Small>}
      <Ghost label="Sign out" onPress={() => void signOutUser()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  badge: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  night: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.sm, gap: S.md },
  nightDate: { width: 56, fontSize: 14, color: C.mute, fontVariant: ['tabular-nums'] },
  nightSleep: { fontSize: 15, color: C.ink },
});

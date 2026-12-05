import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { watchDayLog } from '@/data/daylog';
import type { DayDoc, LogEntry } from '@/data/types';
import { useLive } from '@/data/useLive';
import { freshDelta, useFriendsRanking } from '@/data/useRanking';
import { useToday } from '@/lib/useToday';
import { MetalCard } from '@/features/you/MetalCard';
import { METRIC_IDS, SLEEP_TARGET_H, useMetricSeries } from '@/features/you/metrics';
import { ProjectionSection } from '@/features/you/ProjectionSection';
import { SparkCard } from '@/features/you/SparkCard';
import { useLabUpload } from '@/features/you/useLabUpload';
import { useSignedIn } from '@/lib/auth';
import { currentStreak, dayMonth, daysAgo, fromIso, longDate } from '@/lib/dates';
import { friendlyError } from '@/lib/errors';
import { dur, n0, shortName } from '@/lib/format';
import { LAB_POINTS } from '@/services/labs';
import { BADGES, STREAK_GOAL } from '@/services/scoring';
import { Button, ListCard, ListRow, Notice, ProgressBar, Row, Screen, Section, Segments, Tag, Tile } from '@/ui/components';
import { Glyph } from '@/ui/icons';
import { C, PAD, S, typo } from '@/ui/theme';

/** Sleep and steps for "Son kayıtların": today's chat notes when they have either, or else the last closed day. */
function latestRecords(entry: LogEntry, days: readonly DayDoc[], today: string): { date: string; sleep?: number; steps?: number } | null {
  if (entry.sleep || entry.steps !== undefined) return { date: today, sleep: entry.sleep?.hours, steps: entry.steps };
  const last = days[days.length - 1];
  return last ? { date: last.date, sleep: last.input?.sleep?.hours, steps: last.input?.activity?.steps } : null;
}

function dayLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === daysAgo(1, fromIso(today))) return 'Yesterday';
  return dayMonth(date);
}

/** "Uyku  7 sa 30 dk / 8 sa" over a bar; a missing value says where to add it and opens the chat. */
function RecordRow({
  label,
  value,
  goal,
  progress,
  color,
  loading,
  last,
}: {
  label: string;
  value: string | null;
  goal: string | null;
  progress: number;
  color: string;
  loading: boolean;
  last?: boolean;
}) {
  const router = useRouter();
  const head = (
    <View style={styles.recordHead}>
      <Text style={typo.body}>{label}</Text>
      <Text style={[typo.body, styles.tabular]}>
        {value ?? '—'}
        {value !== null && goal ? <Text style={{ color: C.mute }}> / {goal}</Text> : null}
      </Text>
    </View>
  );
  if (loading) {
    return (
      <View style={[styles.record, !last && styles.recordLine]} accessible accessibilityLabel={`${label}: loading`}>
        {head}
      </View>
    );
  }
  if (value === null) {
    return (
      <Pressable
        onPress={() => router.push('/chat')}
        accessibilityRole="button"
        accessibilityLabel={`${label}: nothing logged. You can type it in chat`}
        style={({ pressed }) => [styles.record, !last && styles.recordLine, pressed && { opacity: 0.6 }]}>
        {head}
        <Text style={typo.small}>You can type it in chat</Text>
      </Pressable>
    );
  }
  return (
    <View style={[styles.record, !last && styles.recordLine]} accessible accessibilityLabel={`${label}: ${value}${goal ? ` / ${goal}` : ''}`}>
      {head}
      {goal ? <ProgressBar value={progress} color={color} /> : null}
    </View>
  );
}

export default function YouScreen() {
  const router = useRouter();
  const { uid, profile, author } = useSignedIn();
  const today = useToday();
  const ranking = useFriendsRanking();
  const metrics = useMetricSeries(uid, 30, today);
  const log = useLive(`${uid}|${today}`, watchDayLog(uid, today), {} as LogEntry);
  const lab = useLabUpload(() => router.push('/you/lab'));

  const score = profile?.healthScore !== undefined ? Math.round(profile.healthScore) : null;
  const streak = metrics.daysLoading ? null : currentStreak(metrics.days.map((d) => d.date), today);
  const owned = profile?.badges ?? [];
  const earned = BADGES.filter((b) => owned.includes(b.id)).length;
  // Once the 7-day badge is earned, the tile no longer counts down to it.
  const streakBadge = BADGES.some((b) => b.goal === STREAK_GOAL && owned.includes(b.id));
  // Until the friends have loaded, the rank would be counted among too few people.
  const rank = ranking.loading ? null : ranking.myRank;
  // The demo account ranks against sample friends: say so on the tile.
  const withSamples = ranking.rows.some((r) => r.demo);
  const records = latestRecords(log.data, metrics.days, today);
  // Today's notes settle the card on their own; otherwise it waits for the closed days. The steps goal comes with the setup.
  const recordsLoading = log.loading || metrics.setupLoading || (metrics.daysLoading && records?.date !== today);
  const stepsGoal = metrics.setup?.targets?.steps || null;
  const error = metrics.error ?? log.error;

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={typo.bodySemibold} accessibilityRole="header">
          Today
        </Text>
        <View style={styles.headerRight}>
          <Text style={typo.small}>{longDate(fromIso(today))}</Text>
          <Pressable
            onPress={() => router.push('/you/settings')}
            accessibilityRole="button"
            accessibilityLabel="Profile and settings"
            style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.6 }]}>
            <Glyph name="sliders" size={22} />
          </Pressable>
        </View>
      </View>

      <MetalCard score={score} delta={profile ? freshDelta(profile) : null} name={shortName(author.displayName)} onPress={() => router.push('/you/badges')} />

      <Row gap={S.sm} style={{ alignItems: 'stretch' }}>
        <Tile
          label="Ranking"
          value={rank ? `${rank}.` : '—'}
          unit={rank ? ` / ${ranking.rows.length}` : undefined}
          onPress={() => router.push('/friends')}
          accessibilityLabel={rank ? `Ranking: #${rank} of ${ranking.rows.length}.${withSamples ? ' Includes sample friends.' : ''}` : 'Ranking'}>
          {withSamples ? <Tag label="Sample" /> : <View style={styles.barSpace} />}
        </Tile>
        <Tile
          label="Logging streak"
          value={streak === null ? '—' : `${streak} days`}
          onPress={() => router.push('/you/badges')}
          accessibilityLabel={
            streak === null
              ? 'Logging streak'
              : `Logging streak: ${streak} days${streak < STREAK_GOAL && !streakBadge ? `, ${STREAK_GOAL - streak} days to the ${STREAK_GOAL}-day badge` : ''}`
          }>
          <ProgressBar value={(streak ?? 0) / STREAK_GOAL} />
        </Tile>
        <Tile
          label="Badges"
          value={String(earned)}
          unit={` / ${BADGES.length}`}
          onPress={() => router.push('/you/badges')}
          accessibilityLabel={`Badges: ${earned} of ${BADGES.length} earned`}>
          <Segments filled={earned} total={BADGES.length} />
        </Tile>
      </Row>

      {error ? <Notice tone="error">{friendlyError(error)}</Notice> : null}

      <Section title="Your latest logs" right={!recordsLoading && records ? dayLabel(records.date, today) : undefined}>
        <ListCard>
          <RecordRow
            label="Sleep"
            value={records?.sleep !== undefined ? dur(records.sleep) : null}
            goal={`${SLEEP_TARGET_H} h`}
            progress={(records?.sleep ?? 0) / SLEEP_TARGET_H}
            color={C.dark}
            loading={recordsLoading}
          />
          <RecordRow
            label="Steps"
            value={records?.steps !== undefined ? n0(records.steps) : null}
            goal={stepsGoal ? n0(stepsGoal) : null}
            progress={stepsGoal ? (records?.steps ?? 0) / stepsGoal : 0}
            color={C.ink}
            loading={recordsLoading}
            last
          />
        </ListCard>
      </Section>

      <Section title="Blood test">
        <ListCard>
          <ListRow
            title="Latest test"
            subtitle={`None yet · up to +${LAB_POINTS.max} points`}
            minHeight={64}
            last
            right={
              <Button
                label="Upload PDF"
                variant="outline"
                size="md"
                icon="file"
                onPress={lab.upload}
                loading={lab.busy}
                accessibilityLabel="Upload blood test PDF"
              />
            }
          />
        </ListCard>
        {lab.error ? <Notice tone="error">{lab.error}</Notice> : null}
      </Section>

      <Section title="Your trends" right="Last 30 days">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.sparks}>
          {METRIC_IDS.map((m) => (
            <SparkCard
              key={m}
              metric={m}
              points={metrics.series[m]}
              today={today}
              loading={metrics.loading[m]}
              onPress={() => router.push({ pathname: '/you/trend/[metric]', params: { metric: m } })}
            />
          ))}
        </ScrollView>
      </Section>

      <ProjectionSection />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
  // 44px touch target that sits 12px into the edge, as in the design.
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginVertical: -12, marginRight: -12 },
  barSpace: { height: 6 },
  record: { paddingVertical: S.sm, gap: 6 },
  recordLine: { borderBottomWidth: 1, borderBottomColor: C.line },
  recordHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: S.sm },
  tabular: { fontVariant: ['tabular-nums'] },
  bleed: { marginHorizontal: -PAD },
  sparks: { paddingHorizontal: PAD, gap: S.sm },
});

import { StyleSheet, Text, View } from 'react-native';

import { useLive } from '@/data/useLive';
import { useToday } from '@/lib/useToday';
import { useSignedIn } from '@/lib/auth';
import { currentStreak, daysAgo, fromIso, WEEKDAYS, WEEKDAYS_SHORT } from '@/lib/dates';
import { friendlyError } from '@/lib/errors';
import { watchDays } from '@/services/health';
import { BADGES } from '@/services/scoring';
import { BackLink, Card, H2, ListCard, Notice, Screen, Section } from '@/ui/components';
import { Glyph } from '@/ui/icons';
import { C, F, num, S, typo } from '@/ui/theme';

/** "Son 7 gün: pazartesi, salı kapatıldı; pazar boş; bugün henüz kapatılmadı". */
function describeWeek(week: readonly string[], closed: ReadonlySet<string>, today: string): string {
  const name = (iso: string) => WEEKDAYS[fromIso(iso).getDay()];
  const past = week.filter((d) => d !== today);
  const done = past.filter((d) => closed.has(d)).map(name);
  const empty = past.filter((d) => !closed.has(d)).map(name);
  const parts = [
    done.length ? `${done.join(', ')} closed` : null,
    empty.length ? `${empty.join(', ')} empty` : null,
    closed.has(today) ? 'today closed' : 'today not closed yet',
  ];
  return `Last 7 days: ${parts.filter(Boolean).join('; ')}`;
}

/** One day of the week strip: yellow with a check when closed, dashed while today is open, gray when missed. */
function DayDot({ date, today, done }: { date: string; today: string; done: boolean }) {
  const isToday = date === today;
  return (
    <View style={styles.day}>
      <View style={[styles.dot, done ? styles.dotDone : isToday ? styles.dotOpen : styles.dotMissed]}>
        {done ? <Glyph name="check" size={16} strokeWidth={3} /> : null}
      </View>
      <Text style={[styles.dayLabel, isToday && styles.dayToday]}>{WEEKDAYS_SHORT[fromIso(date).getDay()]}</Text>
    </View>
  );
}

export default function BadgesScreen() {
  const { uid, profile } = useSignedIn();
  const today = useToday();
  const days = useLive(uid, watchDays(uid), []);

  const closed = new Set(days.data.map((d) => d.date));
  const streak = currentStreak(closed, today);
  const todayClosed = closed.has(today);
  const week = [6, 5, 4, 3, 2, 1, 0].map((n) => daysAgo(n, fromIso(today)));
  const owned = profile?.badges ?? [];
  const earned = BADGES.filter((b) => owned.includes(b.id)).length;
  const rule = todayClosed
    ? `Today is closed, streak ${streak} days.`
    : `Close today this evening and your streak goes to ${streak + 1} days. Skip a day and it starts over.`;

  return (
    <Screen contentStyle={{ paddingTop: S.md }}>
      <BackLink label="Today" />
      <H2>Streak and badges</H2>
      {days.error ? <Notice tone="error">{friendlyError(days.error)}</Notice> : null}

      <Card>
        <View style={styles.streakRow}>
          <Text style={styles.streak}>{days.loading ? '—' : streak}</Text>
          <Text style={[typo.body, { color: C.mute }]}>days logged in a row</Text>
        </View>
        <View style={styles.week} accessible accessibilityRole="image" accessibilityLabel={describeWeek(week, closed, today)}>
          {week.map((date) => (
            <DayDot key={date} date={date} today={today} done={closed.has(date)} />
          ))}
        </View>
        {days.loading ? null : <Text style={typo.small}>{rule}</Text>}
      </Card>

      <Section title={`Badges, ${earned} of ${BADGES.length}`}>
        <ListCard>
          {BADGES.map((b, i) => {
            const has = owned.includes(b.id);
            const progress = !has && b.goal ? `${Math.min(streak, b.goal)} / ${b.goal}` : null;
            return (
              <View
                key={b.id}
                style={[styles.badge, i < BADGES.length - 1 && styles.line]}
                accessible
                accessibilityLabel={`${b.name}: ${has ? 'earned' : `locked. ${b.hint}${progress ? `, ${progress}` : ''}`}`}>
                <View style={[styles.badgeIcon, { backgroundColor: has ? C.yellow : C.track }]}>
                  <Glyph name={has ? 'check' : 'lock'} size={16} color={has ? C.ink : C.mute} strokeWidth={has ? 3 : 2.4} />
                </View>
                <View style={styles.badgeText}>
                  <Text style={typo.bodySemibold}>{b.name}</Text>
                  <Text style={typo.small}>{b.hint}</Text>
                </View>
                {progress ? <Text style={[typo.bodySemibold, styles.tabular]}>{progress}</Text> : null}
              </View>
            );
          })}
        </ListCard>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  streakRow: { flexDirection: 'row', alignItems: 'baseline', gap: S.sm },
  streak: { ...num(48, 'extrabold'), lineHeight: 48, letterSpacing: -1.5 },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: 4 },
  dot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: C.yellow },
  dotMissed: { backgroundColor: C.track },
  dotOpen: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.faint },
  dayLabel: { ...typo.small, fontSize: 12, lineHeight: 16 },
  dayToday: { color: C.ink, fontFamily: F.bold },
  badge: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 60, paddingVertical: S.sm },
  line: { borderBottomWidth: 1, borderBottomColor: C.line },
  badgeIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  badgeText: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
});

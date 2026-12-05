import { StyleSheet, Text, View } from 'react-native';

import { fromIso, WEEKDAYS, WEEKDAYS_SHORT } from '@/lib/dates';
import { C, F, typo } from '@/ui/theme';

type Day = { date: string; minutes: number; kinds: readonly string[] };

const HEIGHT = 80;
/** The tallest bar leaves room above it for its value. */
const BAR_MAX = HEIGHT - 16;

/**
 * Minutes per day, Monday to Sunday: ink bars with their value on top, a short stub for an empty day,
 * and today's open slot as a dashed outline while today has no workout yet.
 */
export function WeekChart({ days, today }: { days: readonly Day[]; today: string }) {
  const top = Math.max(1, ...days.map((d) => d.minutes));
  const barHeight = (minutes: number) => Math.max(4, Math.round((minutes / top) * BAR_MAX));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={describe(days, today)} style={styles.chart}>
      <View style={styles.bars}>
        {days.map((d) => (
          <View key={d.date} style={styles.column}>
            {d.minutes > 0 ? (
              <>
                <Text style={styles.value}>{d.minutes}</Text>
                <View style={[styles.bar, { height: barHeight(d.minutes) }]} />
              </>
            ) : (
              <View style={d.date === today ? styles.open : styles.stub} />
            )}
          </View>
        ))}
      </View>
      <View style={styles.labels}>
        {days.map((d) => (
          <Text key={d.date} style={[styles.day, d.date === today && styles.today]}>
            {WEEKDAYS_SHORT[fromIso(d.date).getDay()]}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** What a screen reader says, as the design: "Çarşamba koşu 32 dakika, Perşembe yürüyüş 45 dakika. Bugün henüz antrenman yok." */
function describe(days: readonly Day[], today: string): string {
  const done = days
    .filter((d) => d.minutes > 0)
    .map((d) => `${WEEKDAYS[fromIso(d.date).getDay()]} ${d.kinds.join(' and ').toLocaleLowerCase('en')} ${d.minutes} minutes`);
  if (done.length === 0) return 'No workouts this week yet.';
  const todayDone = days.some((d) => d.date === today && d.minutes > 0);
  return `${done.join(', ')}.${todayDone ? '' : ' No workout today yet.'}`;
}

const styles = StyleSheet.create({
  chart: { gap: 6 },
  bars: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line },
  column: { flex: 1, height: HEIGHT, alignItems: 'center', justifyContent: 'flex-end', gap: 2 },
  value: { ...typo.tiny, fontVariant: ['tabular-nums'] },
  bar: { width: 24, borderRadius: 4, backgroundColor: C.ink },
  open: { width: 24, height: HEIGHT - 4, borderRadius: 4, borderWidth: 1, borderStyle: 'dashed', borderColor: C.faint },
  stub: { width: 24, height: 4, borderRadius: 2, backgroundColor: C.track },
  labels: { flexDirection: 'row' },
  day: { ...typo.small, flex: 1, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  today: { color: C.ink, fontFamily: F.semibold },
});

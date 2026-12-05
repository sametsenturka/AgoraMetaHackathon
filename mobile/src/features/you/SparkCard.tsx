import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { daysBetween } from '@/lib/dates';
import { Tag } from '@/ui/components';
import { Glyph, SVG_HIDDEN } from '@/ui/icons';
import { C, F, num, RADIUS, typo } from '@/ui/theme';

import { change30, formatChange, formatValue, headline, METRIC } from './metrics';
import type { MetricId, Point } from './metrics';

const W = 130;
const H = 40;

/** The path through the points (x by date, first to last), and where the latest one sits. */
function sparkLine(points: readonly Point[]): { d: string; x: number; y: number } | null {
  if (points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const values = points.map((p) => p.value);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = Math.max(1, daysBetween(first.date, last.date));
  const x = (p: Point) => 1 + (daysBetween(first.date, p.date) / span) * 124;
  const y = (p: Point) => (hi > lo ? 6.3 + (1 - (p.value - lo) / (hi - lo)) * 27.4 : H / 2);
  return { d: points.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)} ${y(p).toFixed(1)}`).join(' '), x: x(last), y: y(last) };
}

/** 130 × 40: the line across the period's points, a baseline and a yellow dot at the latest value. */
function Sparkline({ points }: { points: readonly Point[] }) {
  const line = sparkLine(points);
  return (
    <Svg width={W} height={H} {...SVG_HIDDEN}>
      <Line x1={0} y1={H - 0.5} x2={W} y2={H - 0.5} stroke={C.line} strokeWidth={1} />
      {line ? (
        <>
          <Path d={line.d} fill="none" stroke={C.ink} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={line.x} cy={line.y} r={3.5} fill={C.yellow} stroke={C.ink} strokeWidth={1.5} />
        </>
      ) : null}
    </Svg>
  );
}

/** One "Değişimin" card on the You tab: the headline value, its 30-day change and a sparkline. Opens the trend screen. */
export function SparkCard({ metric, points, today, loading, onPress }: { metric: MetricId; points: readonly Point[]; today: string; loading: boolean; onPress: () => void }) {
  const info = METRIC[metric];
  // Nothing until the series has settled: kilo would first show the survey weight, then the last weigh-in.
  const shown = loading ? [] : points;
  const value = headline(metric, shown, today);
  const change = change30(metric, shown, today);
  const title = info.sample ? `${info.title} (sample data)` : info.title;
  const label = loading
    ? `${title}: loading. Open chart`
    : value === null
      ? `${title}: nothing logged yet. Open chart`
      : `${title}: ${formatValue(metric, value)} ${info.unit}${change !== null ? `, ${formatChange(metric, change)} in 30 days` : ''}. Open chart`;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}>
      <View style={styles.text}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {info.title}
          </Text>
          <Glyph name="expand" size={14} color={C.faint} strokeWidth={2} />
        </View>
        <View style={styles.valueRow}>
          <Text style={styles.value} numberOfLines={1}>
            {value === null ? '—' : formatValue(metric, value)}
            {value === null ? null : <Text style={styles.unit}> {info.unit}</Text>}
          </Text>
          {/* A sample series shows the tag beside its number instead of a change (the 130px row has no room for both). */}
          {info.sample ? (
            <View style={styles.tag}>
              <Tag label="Sample" />
            </View>
          ) : change !== null ? (
            <Text style={styles.change}>{formatChange(metric, change)}</Text>
          ) : null}
        </View>
      </View>
      <Sparkline points={shown} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 156,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 6,
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: RADIUS.card,
    backgroundColor: C.card,
  },
  text: { gap: 2 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  title: { ...typo.small, lineHeight: 16, flexShrink: 1 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  value: { ...num(20, 'bold'), lineHeight: 24 },
  unit: { fontFamily: F.medium, fontSize: 13, color: C.mute },
  change: { ...typo.tiny, fontFamily: F.semibold, fontSize: 12, lineHeight: 16, color: C.ink, fontVariant: ['tabular-nums'] },
  tag: { alignSelf: 'center' },
});

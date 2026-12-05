import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { C, typo } from '@/ui/theme';

import type { Projection } from './projection';

/** Expected score path with the possible range as a band, from today (left) to day n (right). */
export function ProjectionChart({ p, width = 320, height = 150 }: { p: Projection; width?: number; height?: number }) {
  const { expected, low, high } = p.path;
  const all = [...low, ...high];
  const min = Math.min(...all) - 10;
  const max = Math.max(...all) + 10;
  const x = (i: number) => 8 + (i / Math.max(1, expected.length - 1)) * (width - 16);
  const y = (v: number) => 8 + (1 - (v - min) / Math.max(1, max - min)) * (height - 16);
  const line = (vs: number[]) => vs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const band = `${line(high)} ${low
    .map((v, i) => [i, v] as const)
    .reverse()
    .map(([i, v]) => `L${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join(' ')} Z`;
  const last = expected.length - 1;
  return (
    <View accessible accessibilityLabel={`Chart: expected score from ${Math.round(expected[0])} today to ${Math.round(expected[last])} in ${p.days} days`}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        <Path d={band} fill={C.paleYellow} />
        <Line x1={x(0)} x2={x(last)} y1={y(expected[0])} y2={y(expected[0])} stroke={C.line} strokeDasharray="4 4" />
        <Path d={line(expected)} stroke={C.ink} strokeWidth={2.5} fill="none" />
        <Circle cx={x(0)} cy={y(expected[0])} r={4} fill={C.white} stroke={C.ink} strokeWidth={2} />
        <Circle cx={x(last)} cy={y(expected[last])} r={5} fill={C.yellow} stroke={C.ink} strokeWidth={2} />
      </Svg>
      <View style={styles.axis}>
        <Text style={typo.tiny}>today</Text>
        <Text style={typo.tiny}>{p.days} days later</Text>
      </View>
      <View style={styles.legend}>
        <View style={[styles.key, { backgroundColor: C.ink, height: 3 }]} />
        <Text style={typo.tiny}>expected</Text>
        <View style={[styles.key, { backgroundColor: C.paleYellow, height: 10 }]} />
        <Text style={typo.tiny}>possible range</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  key: { width: 16, borderRadius: 2 },
});

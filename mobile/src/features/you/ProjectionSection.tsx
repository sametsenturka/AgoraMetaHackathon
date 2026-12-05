import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { project } from './projection';
import type { Projection } from './projection';
import { useProjectionData } from './useProjectionData';
import { n0, signed } from '@/lib/format';
import { Section } from '@/ui/components';
import { C, F, typo } from '@/ui/theme';

const DAYS = 30;
const minus = (s: string) => s.replace('-', '−');

/** "Projections" on the You tab: the score in 30 days if every day goes like today, as in the design. */
export function ProjectionSection() {
  const router = useRouter();
  const { data } = useProjectionData();
  if (!data) return null;
  const p = project(data, DAYS);
  const parts = [
    minus(`${signed(Math.round(p.delta))} points`),
    p.weightChange !== null ? minus(`weight ${signed(p.weightChange, 1)} kg`) : null,
    p.hrChange !== null ? minus(`heart rate ${signed(Math.round(p.hrChange))} bpm`) : null,
  ].filter(Boolean);
  const open = () => router.push({ pathname: '/you/projection', params: { days: String(DAYS) } });
  return (
    <Section title="Projections" right="With today’s activity">
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`Projection: score ${Math.round(data.score)} to ${Math.round(p.score)} in ${DAYS} days. Open`}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[typo.small, { lineHeight: 16 }]}>{`If every day goes like today · in ${DAYS} days`}</Text>
          <Text style={styles.score}>{`Score ${n0(Math.round(data.score))} → ${n0(Math.round(p.score))}`}</Text>
          <Text style={styles.parts}>{parts.join(' · ')}</Text>
        </View>
        <MiniChart p={p} />
      </Pressable>
      <View style={styles.buttons}>
        <Pressable onPress={open} accessibilityRole="button" style={({ pressed }) => [styles.btn, styles.outline, pressed && { opacity: 0.6 }]}>
          <Text style={styles.btnText}>7 · 30 · 90 days</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push({ pathname: '/you/projection-share', params: { days: String(DAYS) } })}
          accessibilityRole="button"
          style={({ pressed }) => [styles.btn, styles.solid, pressed && { opacity: 0.8 }]}>
          <Text style={[styles.btnText, { color: C.white }]}>Share card</Text>
        </Pressable>
      </View>
    </Section>
  );
}

/** 84×52 sparkline: yellow range band, dashed expected line, hollow start and yellow end dot. */
function MiniChart({ p, width = 84, height = 52 }: { p: Projection; width?: number; height?: number }) {
  const { expected, low, high } = p.path;
  const all = [...low, ...high, ...expected];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const x = (i: number) => 4 + (i / Math.max(1, expected.length - 1)) * (width - 10);
  const y = (v: number) => 6 + (1 - (v - min) / Math.max(1, max - min)) * (height - 9);
  const line = (vs: number[]) => vs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const band = `${line(high)} ${low
    .map((v, i) => [i, v] as const)
    .reverse()
    .map(([i, v]) => `L${x(i).toFixed(1)} ${y(v).toFixed(1)}`)
    .join(' ')}Z`;
  const last = expected.length - 1;
  return (
    <Svg width={width} height={height}>
      <Path d={band} fill="rgba(244,224,77,0.55)" />
      <Path d={line(expected)} fill="none" stroke={C.ink} strokeWidth={2} strokeDasharray="5 4" strokeLinecap="round" />
      <Circle cx={x(0)} cy={y(expected[0])} r={3.5} fill="none" stroke={C.ink} strokeWidth={1.6} />
      <Circle cx={x(last)} cy={y(expected[last])} r={5} fill={C.yellow} stroke={C.ink} strokeWidth={1.6} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderWidth: 1, borderColor: C.line, borderRadius: 12, backgroundColor: C.card },
  score: { fontFamily: F.bold, fontSize: 20, lineHeight: 24, color: C.ink, fontVariant: ['tabular-nums'] },
  parts: { fontFamily: F.semibold, fontSize: 12, lineHeight: 16, color: C.ink },
  buttons: { flexDirection: 'row', gap: 8 },
  btn: { flex: 1, height: 44, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  outline: { borderWidth: 1, borderColor: C.ink, backgroundColor: C.white },
  solid: { backgroundColor: C.ink },
  btnText: { fontFamily: F.medium, fontSize: 15, color: C.ink },
});

import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { QrCode } from '@/features/friends/GroupQr';
import { shareOrCopy } from '@/features/friends/share';
import { LABEL, MetalTag, MetalText, Surface } from '@/features/you/MetalCard';
import { dateIn, project } from '@/features/you/projection';
import type { Projection } from '@/features/you/projection';
import { useProjectionData } from '@/features/you/useProjectionData';
import { n0, shortName, signed } from '@/lib/format';
import { BackLink, Button, H2, ListCard, ListRow, Notice, Screen, Section, SegmentBar, Small, Toggle, useFlash } from '@/ui/components';
import { C, S, typo } from '@/ui/theme';

type Format = 'story' | 'square' | 'card';
/** Width / height. Story keeps its natural height; the other two hide parts to fit. */
const RATIO: Record<Format, number | undefined> = { story: undefined, square: 1, card: 350 / 221 };
const CARD_RADIUS = 22;

const minus = (s: string) => s.replace('-', '−');

export default function ProjectionShareScreen() {
  const params = useLocalSearchParams<{ days?: string }>();
  const days = Math.min(365, Math.max(1, Number(params.days) || 30));
  const { data, loading, today, name, uid } = useProjectionData();
  const [format, setFormat] = useState<Format>('story');
  const [showScore, setShowScore] = useState(false);
  const [showWeight, setShowWeight] = useState(true);
  const [showSteps, setShowSteps] = useState(true);
  const [invite, setInvite] = useState(true);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [flashNode, flash] = useFlash();

  if (!data) {
    return (
      <Screen contentStyle={{ paddingTop: S.md }}>
        <BackLink label="Projection" />
        <H2>Share your card</H2>
        {loading ? <ActivityIndicator color={C.ink} accessibilityLabel="Loading" /> : <Notice>Answer the starter questions first.</Notice>}
      </Screen>
    );
  }

  const p = project(data, days);
  const when = dateIn(today, days);
  const handle = (shortName(name).split(' ')[0] || 'me').toLowerCase().replace(/[^a-z0-9]/g, '') || uid.slice(0, 6).toLowerCase();
  const link = `agora.app/d/${handle}`;
  const gain = Math.round(p.delta);
  const steps = p.totalSteps !== null ? (p.totalSteps >= 10000 ? `${n0(Math.round(p.totalSteps / 1000))}k` : n0(p.totalSteps)) : null;
  const lines = [
    `My ${days}-day Agora projection: if I keep going like today, my health score will ${gain >= 0 ? 'rise' : 'change'} ${signed(gain)} points by ${when}${showScore ? ` (${Math.round(data.score)} → ${Math.round(p.score)})` : ''}.`,
    showWeight && p.weightChange !== null ? `Weight ${signed(p.weightChange, 1)} kg.` : null,
    showSteps && steps ? `${steps} steps${p.route ? `, ${p.route}` : ''}.` : null,
    invite ? `Join me: https://${link} (we both get +25 points)` : null,
  ].filter(Boolean);
  const text = lines.join(' ');

  const share = async () => flash((await shareOrCopy(text)) === 'copied' ? 'Sharing is not available here; the text was copied' : 'Shared');
  const copy = async (message: string) => {
    await Clipboard.setStringAsync(text);
    flash(message);
  };

  const stats = [
    showWeight && p.weightChange !== null ? { label: 'weight', value: minus(`${signed(p.weightChange, 1)} kg`) } : null,
    p.hrChange !== null ? { label: 'heart rate', value: minus(`${signed(Math.round(p.hrChange))} bpm`) } : null,
    showSteps && steps ? { label: 'steps', value: steps } : null,
  ].filter((s): s is { label: string; value: string } => s !== null);
  const showChart = format === 'story';
  const showStats = format !== 'card' && stats.length > 0;

  return (
    <Screen contentStyle={{ paddingTop: S.md }}>
      {flashNode}
      <BackLink label="Projection" />
      <View style={{ gap: 4 }}>
        <H2>Share your card</H2>
        <Small>Sharing a goal makes you more likely to reach it</Small>
      </View>

      <SegmentBar
        options={[
          { value: 'story', label: 'Story' },
          { value: 'square', label: 'Square' },
          { value: 'card', label: 'Card' },
        ]}
        value={format}
        onChange={setFormat}
      />

      <View style={[styles.shadow, RATIO[format] ? { aspectRatio: RATIO[format] } : null]} accessible accessibilityLabel={text}>
        <View style={styles.card} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {size ? <Surface w={size.w} h={size.h} radius={CARD_RADIUS} /> : null}
          <View style={[styles.inner, format !== 'story' && { justifyContent: 'space-between', flex: 1 }]}>
            <View style={styles.top}>
              <MetalText text="Agora" size={18} lineHeight={22} weight="semibold" letterSpacing={-0.54} />
              <MetalTag label={`${days}-day projection`} />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.label}>{`If I keep going like today,\non ${when} my health score`}</Text>
              <View style={styles.gainRow}>
                <MetalText text={minus(signed(gain))} size={format === 'card' ? 56 : 76} lineHeight={format === 'card' ? 50 : 66} weight="bold" letterSpacing={-3.8} />
                <Text style={[styles.label, { lineHeight: 16, paddingBottom: 4 }]}>
                  {showScore ? `points\n${Math.round(data.score)} → ${Math.round(p.score)}` : `points\nhigher`}
                </Text>
              </View>
            </View>

            {showChart ? <CardChart p={p} /> : null}

            {showStats ? (
              <View style={styles.stats}>
                {stats.map((s) => (
                  <View key={s.label} style={styles.stat}>
                    <Text style={styles.statLabel}>{s.label}</Text>
                    <MetalText text={s.value} size={17} lineHeight={20} weight="bold" letterSpacing={0} />
                  </View>
                ))}
              </View>
            ) : null}

            <View style={styles.bottom}>
              {showSteps ? (
                <View style={{ gap: 2, flexShrink: 1 }}>
                  <MetalText text={shortName(name) || 'Me'} size={15} lineHeight={18} weight="semibold" letterSpacing={-0.15} />
                  <Text style={styles.statLabel}>{`day ${data.streak || 1} · join me`}</Text>
                </View>
              ) : (
                <View />
              )}
              {invite ? (
                <View style={styles.linkRow}>
                  <Text style={[styles.statLabel, { textAlign: 'right' }]}>{`agora.app\n/d/${handle}`}</Text>
                  <View style={styles.qr}>
                    <QrCode value={`https://${link}`} size={40} />
                  </View>
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </View>

      <View style={styles.targets}>
        <Target label="Story" d="M4 4h16v16H4zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM16.5 7.5h.01" onPress={() => void share()} />
        <Target label="Message" d="M4 5h16v11H9l-5 4z" onPress={() => void share()} />
        <Target label="Group" d="M9 8a3.5 3.5 0 1 0 0 .01M2.5 20.5a6.5 6.5 0 0 1 13 0M15.5 4.6a3.5 3.5 0 0 1 0 6.8M17.5 14.2a6.5 6.5 0 0 1 4 6.3" onPress={() => void share()} />
        <Target label="Save" d="M12 4v11M7 10l5 5 5-5M5 20h14" onPress={() => void copy('Saving images is not connected yet; the text was copied')} />
        <Target label="More" d="M5 12h.01M12 12h.01M19 12h.01" onPress={() => void copy('Copied')} />
      </View>

      <Section title="What shows on the card?">
        <ListCard>
          <ListRow title="Show my current score" subtitle="When off, only the gain shows" right={<Toggle value={showScore} onChange={setShowScore} accessibilityLabel="Show my current score" />} />
          <ListRow title="Show weight change" right={<Toggle value={showWeight} onChange={setShowWeight} accessibilityLabel="Show weight change" />} />
          <ListRow title="Show steps and my name" right={<Toggle value={showSteps} onChange={setShowSteps} accessibilityLabel="Show steps and my name" />} />
          <ListRow title="Add invite link" subtitle="A friend who joins and you both get +25 points" right={<Toggle value={invite} onChange={setInvite} accessibilityLabel="Add invite link" />} last />
        </ListCard>
      </Section>

      <Notice tone="tip" title={`On ${when}: forecast vs reality`}>
        {`In ${days} days we’ll put this card next to your real result and remind you.`}
      </Notice>

      <View style={{ gap: S.sm }}>
        <Button label="Share to your story" onPress={() => void share()} />
        <Button label="Save as image" variant="outline" onPress={() => void copy('Saving images is not connected yet; the text was copied')} />
      </View>
    </Screen>
  );
}

/** The card's projection: range band, dashed expected line, hollow start and yellow end dot. */
function CardChart({ p, width = 302, height = 96 }: { p: Projection; width?: number; height?: number }) {
  const { expected, low, high } = p.path;
  const all = [...low, ...high, ...expected];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const x = (i: number) => 4 + (i / Math.max(1, expected.length - 1)) * (width - 8);
  const y = (v: number) => 6 + (1 - (v - min) / Math.max(1, max - min)) * (height - 12);
  const line = (vs: number[]) => vs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const band = `${line(high)} ${low
    .map((v, i) => [i, v] as const)
    .reverse()
    .map(([i, v]) => `L${x(i).toFixed(1)} ${y(v).toFixed(1)}`)
    .join(' ')}Z`;
  const last = expected.length - 1;
  return (
    <View style={{ marginHorizontal: -4, marginVertical: 2 }}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        <Path d={band} fill="rgba(255,255,255,0.12)" />
        <Path d={line(expected)} fill="none" stroke="#E6E7E9" strokeWidth={2} strokeDasharray="5 4" strokeLinecap="round" />
        <Circle cx={x(0)} cy={y(expected[0])} r={3.5} fill="none" stroke="#E6E7E9" strokeWidth={1.6} />
        <Circle cx={x(last)} cy={y(expected[last])} r={5} fill={C.yellow} stroke={C.ink} strokeWidth={1.6} />
      </Svg>
    </View>
  );
}

function Target({ label, d, onPress }: { label: string; d: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Share: ${label}`} style={({ pressed }) => [styles.target, pressed && { opacity: 0.6 }]}>
      <View style={styles.targetIcon}>
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <Path d={d} />
        </Svg>
      </View>
      <Text style={[typo.small, { fontSize: 12, color: C.dark }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shadow: {
    width: '100%',
    borderRadius: CARD_RADIUS,
    backgroundColor: '#1D1E20',
    boxShadow: '0 22px 40px -18px rgba(0,0,0,0.55), 0 8px 16px -10px rgba(0,0,0,0.4)',
  },
  card: { flex: 1, borderRadius: CARD_RADIUS, overflow: 'hidden' },
  inner: { gap: 16, paddingTop: 24, paddingHorizontal: 22, paddingBottom: 20 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { ...typo.small, fontSize: 13, lineHeight: 18, color: LABEL },
  gainRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, gap: 2, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  statLabel: { ...typo.tiny, fontSize: 11, lineHeight: 14, color: LABEL },
  bottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qr: { width: 40, height: 40, borderRadius: 6, overflow: 'hidden', backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  targets: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, paddingHorizontal: 2 },
  target: { alignItems: 'center', gap: 6 },
  targetIcon: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
});

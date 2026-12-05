import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { shareOrCopy } from '@/features/friends/share';
import { dateIn, project } from '@/features/you/projection';
import { useProjectionData } from '@/features/you/useProjectionData';
import { firstName, n0, signed } from '@/lib/format';
import { BackLink, Button, H2, ListCard, ListRow, Notice, Row, Screen, Section, SegmentBar, Small, Toggle, useFlash } from '@/ui/components';
import { C, num, S, typo } from '@/ui/theme';

type Format = 'story' | 'square' | 'card';
const RATIO: Record<Format, number> = { story: 9 / 16, square: 1, card: 4 / 3 };

export default function ProjectionShareScreen() {
  const params = useLocalSearchParams<{ days?: string }>();
  const days = Math.min(365, Math.max(1, Number(params.days) || 30));
  const { data, loading, today, name, uid } = useProjectionData();
  const [format, setFormat] = useState<Format>('story');
  const [showScore, setShowScore] = useState(false);
  const [showWeight, setShowWeight] = useState(true);
  const [showSteps, setShowSteps] = useState(true);
  const [invite, setInvite] = useState(true);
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
  const link = `agora.app/d/${uid.slice(0, 6).toLowerCase()}`;
  const gain = Math.round(p.delta);
  const lines = [
    `My ${days}-day Agora projection: if I keep going like today, my health score will ${gain >= 0 ? 'rise' : 'change'} ${signed(gain)} points by ${when}${showScore ? ` (${Math.round(data.score)} → ${Math.round(p.score)})` : ''}.`,
    showWeight && p.weightChange !== null ? `Weight ${signed(p.weightChange, 1)} kg.` : null,
    showSteps && p.totalSteps !== null ? `${n0(Math.round(p.totalSteps / 1000))}k steps${p.route ? `, ${p.route}` : ''}.` : null,
    invite ? `Join me: https://${link} (we both get +25 points)` : null,
  ].filter(Boolean);
  const text = lines.join(' ');

  const share = async () => flash((await shareOrCopy(text)) === 'copied' ? 'Sharing is not available here; the text was copied' : 'Shared');
  const copy = async () => {
    await Clipboard.setStringAsync(text);
    flash('Copied');
  };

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

      <View style={styles.stage}>
        <View style={[styles.card, { aspectRatio: RATIO[format], width: format === 'story' ? '62%' : '100%' }]} accessible accessibilityLabel={text}>
          <Text style={styles.brand}>AGORA</Text>
          <Text style={styles.kicker}>{`${days}-day projection`}</Text>
          <Text style={styles.lead}>{`If I keep going like today, on ${when} my health score`}</Text>
          <Row gap={6} style={{ alignItems: 'baseline' }}>
            <Text style={[num(format === 'story' ? 40 : 48, 'extrabold'), { color: C.white }]}>{signed(gain)}</Text>
            <Text style={styles.unit}>points</Text>
          </Row>
          {showScore ? <Text style={styles.small}>{`${Math.round(data.score)} → ${Math.round(p.score)} / 1000`}</Text> : null}
          <View style={styles.facts}>
            {showWeight && p.weightChange !== null ? <Fact label="weight" value={`${signed(p.weightChange, 1)} kg`} /> : null}
            {p.hrChange !== null ? <Fact label="heart rate" value={`${signed(Math.round(p.hrChange))} bpm`} /> : null}
            {showSteps && p.totalSteps !== null ? <Fact label="steps" value={`${n0(Math.round(p.totalSteps / 1000))}k`} /> : null}
          </View>
          <View style={{ flex: 1 }} />
          {showSteps ? <Text style={styles.small}>{`${firstName(name)} · day ${data.streak || 1} · join me`}</Text> : null}
          {invite ? <Text style={styles.link}>{link}</Text> : null}
        </View>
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

      <Row gap={S.sm}>
        <Button label="Share" icon="share" onPress={() => void share()} style={{ flex: 1 }} />
        <Button label="Copy text" variant="outline" onPress={() => void copy()} style={{ flex: 1 }} />
      </Row>
    </Screen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={styles.factValue}>{value}</Text>
      <Text style={styles.small}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center', backgroundColor: C.soft, borderRadius: 12, padding: S.lg },
  card: { backgroundColor: C.ink, borderRadius: 16, padding: S.lg, gap: 6, overflow: 'hidden' },
  brand: { ...typo.tiny, color: C.yellow, letterSpacing: 2 },
  kicker: { ...typo.smallMedium, color: C.white },
  lead: { ...typo.small, color: '#BDBDB6' },
  unit: { ...typo.bodyMedium, color: C.yellow },
  small: { ...typo.tiny, color: '#BDBDB6' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: S.lg, marginTop: S.sm },
  factValue: { ...typo.bodySemibold, color: C.white },
  link: { ...typo.smallMedium, color: C.yellow },
});

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { HORIZONS, project } from './projection';
import { useProjectionData } from './useProjectionData';
import { n0, signed } from '@/lib/format';
import { Button, Card, Chip, Row, Section, Small } from '@/ui/components';
import { num, S, typo } from '@/ui/theme';

/** "Projections" on the You tab: the score in 7 / 30 / 90 days if every day goes like today. */
export function ProjectionSection() {
  const router = useRouter();
  const { data } = useProjectionData();
  const [days, setDays] = useState<number>(30);
  if (!data) return null;
  const p = project(data, days);
  const parts = [
    `${signed(Math.round(p.delta))} points`,
    p.weightChange !== null ? `weight ${signed(p.weightChange, 1)} kg` : null,
    p.hrChange !== null ? `heart rate ${signed(Math.round(p.hrChange))} bpm` : null,
  ].filter(Boolean);
  const open = () => router.push({ pathname: '/you/projection', params: { days: String(days) } });
  return (
    <Section title="Projections" right="With today’s activity">
      <Card>
        <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Projection: score ${Math.round(data.score)} to ${Math.round(p.score)} in ${days} days. Open`} style={({ pressed }) => [{ gap: 4 }, pressed && { opacity: 0.7 }]}>
          <Text style={typo.small}>{`If every day goes like today · in ${days} days`}</Text>
          <Row gap={S.sm} style={{ alignItems: 'baseline' }}>
            <Text style={num(28, 'extrabold')}>{`Score ${n0(Math.round(data.score))} → ${n0(Math.round(p.score))}`}</Text>
          </Row>
          <Small>{parts.join(' · ')}</Small>
        </Pressable>
        <Row gap={S.sm} style={{ alignItems: 'center', marginTop: S.sm }}>
          {HORIZONS.map((h) => (
            <Chip key={h} small label={`${h} days`} active={days === h} onPress={() => setDays(h)} />
          ))}
          <View style={{ flex: 1 }} />
          <Button label="Share card" size="md" variant="outline" onPress={() => router.push({ pathname: '/you/projection-share', params: { days: String(days) } })} />
        </Row>
      </Card>
    </Section>
  );
}

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { dateIn, HORIZONS, project } from '@/features/you/projection';
import { ProjectionChart } from '@/features/you/ProjectionChart';
import { useProjectionData } from '@/features/you/useProjectionData';
import { saveGoal } from '@/features/you/goal';
import { n0, n1, signed } from '@/lib/format';
import { BackLink, Button, Card, Chip, H2, ListCard, Notice, Row, Screen, Section, Small, Stepper, useFlash } from '@/ui/components';
import { Glyph } from '@/ui/icons';
import { C, num, S, typo } from '@/ui/theme';

function Stat({ label, value, unit, change, note }: { label: string; value: string; unit?: string; change?: string; note?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={typo.small}>{label}</Text>
      <Text style={num(24)}>
        {value}
        {unit ? <Text style={[typo.small, { color: C.ink }]}> {unit}</Text> : null}
      </Text>
      {change ? <Text style={typo.smallMedium}>{change}</Text> : null}
      {note ? <Text style={typo.tiny}>{note}</Text> : null}
    </View>
  );
}

export default function ProjectionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ days?: string }>();
  const initial = Number(params.days) || 30;
  const [days, setDays] = useState<number>(initial);
  const [custom, setCustom] = useState(!HORIZONS.includes(initial as (typeof HORIZONS)[number]));
  const { data, loading, today, uid } = useProjectionData();
  const [flashNode, flash] = useFlash();

  if (!data) {
    return (
      <Screen contentStyle={{ paddingTop: S.md }}>
        <BackLink label="Today" />
        <H2>Projection</H2>
        {loading ? <ActivityIndicator color={C.ink} accessibilityLabel="Loading" /> : <Notice>Answer the starter questions first: the projection starts from your health score.</Notice>}
      </Screen>
    );
  }

  const p = project(data, days);
  const counted = data.counted.filter((c) => c.counted).length;
  const early = data.streak < 7;
  const save = async () => {
    try {
      await saveGoal(uid, { days, from: today, target: Math.round(p.score), start: Math.round(data.score) });
      flash(`Saved: ${Math.round(p.score)} by ${dateIn(today, days)}`);
    } catch {
      flash('Could not save the goal');
    }
  };

  return (
    <Screen contentStyle={{ paddingTop: S.md }}>
      {flashNode}
      <BackLink label="Today" />
      <View style={{ gap: 4 }}>
        <H2>Projection</H2>
        <Small>{data.basis}</Small>
      </View>

      <Section title="How many days ahead?">
        <Row style={{ flexWrap: 'wrap' }} gap={S.sm}>
          {HORIZONS.map((h) => (
            <Chip key={h} small label={`${h} days`} active={!custom && days === h} onPress={() => { setCustom(false); setDays(h); }} />
          ))}
          <Chip small label="Custom" active={custom} onPress={() => setCustom(true)} />
        </Row>
        {custom ? (
          <Row gap={S.sm} style={{ alignItems: 'center' }}>
            <Stepper
              label={`${days} days`}
              name="days ahead"
              onDec={() => setDays((d) => Math.max(1, d - (d > 30 ? 10 : 1)))}
              onInc={() => setDays((d) => Math.min(365, d + (d >= 30 ? 10 : 1)))}
              decDisabled={days <= 1}
              incDisabled={days >= 365}
            />
          </Row>
        ) : null}
      </Section>

      <Card>
        <Text style={typo.small}>{`If every day goes like ${data.basis.startsWith('Today has') ? 'that day' : 'today'}, on ${dateIn(today, days)}`}</Text>
        <Row gap={S.sm} style={{ alignItems: 'baseline' }}>
          <Text style={num(44, 'extrabold')}>{Math.round(p.score)}</Text>
          <Text style={typo.small}>/ 1000 score</Text>
          <View style={styles.delta}>
            <Text style={typo.bodySemibold}>{signed(Math.round(p.delta))}</Text>
          </View>
        </Row>
        <Small>{`Possible range ${Math.round(p.low)}–${Math.round(p.high)} · today ${Math.round(data.score)}`}</Small>
        <ProjectionChart p={p} />
      </Card>

      <View style={styles.grid}>
        <Stat
          label="Weight"
          value={data.weightKg !== null && p.weightChange !== null ? n1(data.weightKg + p.weightChange) : data.weightKg !== null ? n1(data.weightKg) : '—'}
          unit="kg"
          change={p.weightChange !== null ? `${signed(p.weightChange, 1)} kg` : 'needs 2+ meals logged'}
          note={data.weightKg !== null ? `now ${n1(data.weightKg)}` : undefined}
        />
        <Stat
          label="Resting heart rate"
          value={data.restingHr !== null && p.hrChange !== null ? n0(data.restingHr + p.hrChange) : data.restingHr !== null ? n0(data.restingHr) : '—'}
          unit="bpm"
          change={p.hrChange !== null ? `${signed(Math.round(p.hrChange))} bpm` : 'needs steps or exercise'}
          note={data.restingHr !== null ? `now ${data.restingHr} · sample data` : undefined}
        />
        <Stat
          label="Total steps"
          value={p.totalSteps !== null ? (p.totalSteps >= 10000 ? `${n0(Math.round(p.totalSteps / 1000))}k` : n0(p.totalSteps)) : '—'}
          change={p.km !== null ? `≈ ${n0(Math.round(p.km))} km` : 'log your steps'}
          note={p.route ?? undefined}
        />
        <Stat label="Badges" value={signed(p.badges)} unit={p.badges === 1 ? 'badge' : 'badges'} change={p.badges ? `${data.streak + days}-day streak` : 'none to unlock'} note={`streak now ${data.streak}`} />
      </View>

      <Section title={`What counts · ${counted} / ${data.counted.length} logged`}>
        <ListCard>
          {data.counted.map((c, i) => (
            <View key={c.key} style={[styles.countRow, i < data.counted.length - 1 && styles.line]}>
              <View style={[styles.check, c.counted ? styles.checkOn : null]}>{c.counted ? <Glyph name="check" size={14} strokeWidth={3} /> : <Text style={typo.tiny}>–</Text>}</View>
              <View style={{ flex: 1 }}>
                <Text style={typo.body}>{c.label}</Text>
                <Text style={typo.small}>{c.detail}</Text>
              </View>
              <Text style={[typo.bodyMedium, { fontVariant: ['tabular-nums'] }]}>{c.value}</Text>
            </View>
          ))}
        </ListCard>
      </Section>

      {early ? (
        <Notice tone="tip" title="You’re in your first days, when the score moves fastest">
          The score climbs quickly in the first weeks of regular logging. If tomorrow goes like today too, the projection gets sharper.
        </Notice>
      ) : (
        <Notice tone="tip" title="Small days add up">
          {`Each closed day moves your score ${Math.round(0.07 * 100)}% of the way toward that day’s points, so a steady week beats one perfect day.`}
        </Notice>
      )}

      <Small>This is an estimate: it shows what happens if you repeat this day for {days} days. Not medical advice.</Small>

      <Row gap={S.sm}>
        <Button label="Share card" icon="share" onPress={() => router.push({ pathname: '/you/projection-share', params: { days: String(days) } })} style={{ flex: 1 }} />
        <Button label="Save as goal" variant="outline" onPress={() => void save()} style={{ flex: 1 }} />
      </Row>
    </Screen>
  );
}

const styles = StyleSheet.create({
  delta: { backgroundColor: C.yellow, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 'auto' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
  stat: { flexBasis: '47%', flexGrow: 1, backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: S.md, gap: 2 },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.sm },
  line: { borderBottomWidth: 1, borderBottomColor: C.line },
  check: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft },
  checkOn: { backgroundColor: C.yellow },
});

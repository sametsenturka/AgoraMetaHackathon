import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DayItems } from '@/components/DayItems';
import type { DayDoc, HealthSetupDoc } from '@/data/types';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { dur, hm } from '@/lib/format';
import { closeDay, getDay, getHealthSetup, parseDayNote, reopenToday } from '@/services/health';
import type { ClosedDay, LogEntry } from '@/services/health';
import { recordActivity } from '@/services/scoring';
import { Card, Field, Ghost, H1, H3, Mono, Notice, Pill, Row, Screen, Small } from '@/ui/components';
import { C, S } from '@/ui/theme';

/** Tell the app about your day in your own words; the server reads it and scores the day. */
export default function CheckInScreen() {
  const router = useRouter();
  const { uid, profile } = useSignedIn();
  const [setup, setSetup] = useState<HealthSetupDoc | null | undefined>(undefined);
  const [closed, setClosed] = useState<ClosedDay | null>(null);
  const [note, setNote] = useState('');
  const [parsed, setParsed] = useState<{ entry: LogEntry; questions: string[] } | null>(null);
  const [busy, setBusy] = useState<'read' | 'close' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getHealthSetup(uid), getDay(uid)]).then(
      ([s, d]: [HealthSetupDoc | null, DayDoc | null]) => {
        setSetup(s);
        if (d) setClosed({ dayScore: d.dayScore, scoreBefore: d.scoreBefore, scoreAfter: d.scoreAfter, items: d.items });
      },
      (e) => setError(friendlyError(e)),
    );
  }, [uid]);

  const read = async () => {
    setBusy('read');
    setError(null);
    try {
      const tracks = setup ? setup.tobacco.cigarettes.kind === 'current' || setup.tobacco.hookahPerWeek > 0 : false;
      setParsed(await parseDayNote(note, tracks));
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const close = async () => {
    if (!setup || profile?.healthScore === undefined) return;
    setBusy('close');
    setError(null);
    try {
      setClosed(await closeDay(uid, setup, profile.healthScore, parsed?.entry ?? {}));
      await recordActivity(uid, { type: 'checkin_done' }, profile.badges ?? []);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  if (setup === undefined) return <Screen edges={['bottom']}>{error ? <Notice tone="error">{error}</Notice> : <Small>Loading…</Small>}</Screen>;

  if (setup === null)
    return (
      <Screen edges={['bottom']}>
        <Notice>Fill in the short survey first: it sets your starting score and daily targets.</Notice>
        <Pill label="Start the survey" onPress={() => router.replace('/health/setup')} />
      </Screen>
    );

  if (closed) {
    const delta = closed.scoreAfter - closed.scoreBefore;
    return (
      <Screen edges={['bottom']}>
        <Mono>Today is closed</Mono>
        <H1>
          {Math.round(closed.scoreAfter)}{' '}
          <Text style={{ fontSize: 20, color: delta >= 0 ? C.acc : C.mute }}>
            ({delta >= 0 ? '+' : '−'}
            {Math.abs(delta).toFixed(1)})
          </Text>
        </H1>
        <Small>Today's points: {Math.round(closed.dayScore)}. Each day your score takes a small step toward that day's points.</Small>
        <Card>
          <DayItems items={closed.items} />
        </Card>
        <Small>Items you skip count at your current level: skipping neither gains nor loses points.</Small>
        <Pill label="Done" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <Ghost
          small
          label="Reopen the day (demo)"
          onPress={async () => {
            await reopenToday(uid, closed.scoreBefore);
            setClosed(null);
            setParsed(null);
          }}
        />
      </Screen>
    );
  }

  const e = parsed?.entry;
  const rows: [string, string | undefined][] = e
    ? [
        ['Sleep', e.sleep ? `${dur(e.sleep.hours)}${e.sleep.bedtime !== undefined ? `, bed ${hm(e.sleep.bedtime)}` : ''}` : undefined],
        ['Steps', e.steps?.toLocaleString('en-US')],
        ['Exercise', e.exerciseMinutes !== undefined ? `${e.exerciseMinutes} min` : undefined],
        ['Water', e.waterMl !== undefined ? `${e.waterMl} ml` : undefined],
        ['Cigarettes', e.cigarettes?.toString()],
        ['Hookah', e.hookahSessions?.toString()],
        ['Alcohol', e.alcoholDrinks !== undefined ? `${e.alcoholDrinks} drinks` : undefined],
      ]
    : [];

  return (
    <Screen edges={['bottom']}>
      {error && <Notice tone="error">{error}</Notice>}
      <Field
        label="How was your day? Sleep, steps or exercise, water, smoking, alcohol."
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={1000}
        placeholder="Went to bed at 23:30, up at 7, walked 8000 steps, drank 2 liters of water, no cigarettes."
      />
      <Pill label="Read my day" onPress={read} loading={busy === 'read'} disabled={!note.trim() || busy !== null} />

      {parsed && (
        <Card>
          <H3>What I understood</H3>
          {rows.map(([label, value]) => (
            <Row key={label} style={styles.item}>
              <Text style={styles.itemName}>{label}</Text>
              <Small style={{ color: value ? C.ink : C.mute }}>{value ?? 'belirtilmedi'}</Small>
            </Row>
          ))}
          {parsed.questions.length > 0 && (
            <View style={{ gap: 4 }}>
              <Mono>Missing or unclear</Mono>
              {parsed.questions.map((q) => (
                <Small key={q}>• {q}</Small>
              ))}
              <Small>Add the answers to your note and read it again, or close the day as is.</Small>
            </View>
          )}
          <Small>Meals from the Food tab and your night log are added automatically.</Small>
          <Pill label="Close the day" onPress={close} loading={busy === 'close'} disabled={busy !== null} />
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.sm, gap: S.sm },
  itemName: { width: 96, fontSize: 15, color: C.ink },
});

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { BodyInput, SurveyAnswers, TobaccoInput } from '@/data/types';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { startHealthScore } from '@/services/health';
import { recordActivity } from '@/services/scoring';
import { Card, H3, LabeledSlider, Mono, Notice, Pill, Screen, Segmented, Small } from '@/ui/components';
import { C, S } from '@/ui/theme';

/** Answer 0 is the least healthy, 4 the most; the server turns them into the engine's fractions. */
const QUESTIONS: { key: keyof SurveyAnswers; q: string; options: string[] }[] = [
  { key: 'activity', q: 'How active are you in a normal week?', options: ['Hardly at all', 'A little', 'Moderately', 'Often', 'Every day'] },
  { key: 'sleep', q: 'How do you usually sleep?', options: ['Very badly', 'Badly', 'OK', 'Well', 'Very well'] },
  { key: 'diet', q: 'How balanced is your diet?', options: ['Not at all', 'Rarely', 'Sometimes', 'Mostly', 'Always'] },
  { key: 'alcohol', q: 'How much alcohol do you drink?', options: ['Every day', 'A lot each week', 'A little each week', 'Rarely', 'Never'] },
  { key: 'stress', q: 'How stressed do you feel during the day?', options: ['Always', 'Often', 'Sometimes', 'Rarely', 'Never'] },
  { key: 'sugaryDrinks', q: 'How often do you have sugary drinks?', options: ['Every day', 'Most days', 'Weekly', 'Rarely', 'Never'] },
];

type Smoking = 'never' | 'former' | 'current';

/** The sign-up survey behind the starting health score. */
export default function HealthSetupScreen() {
  const router = useRouter();
  const { uid, profile } = useSignedIn();
  const [body, setBody] = useState<BodyInput>({ heightCm: 172, weightKg: 70, age: 22, sex: 'female' });
  const [smoking, setSmoking] = useState<Smoking>('never');
  const [perDay, setPerDay] = useState(5);
  const [yearsSinceQuit, setYearsSinceQuit] = useState(2);
  const [hookahPerWeek, setHookah] = useState(0);
  const [eCigarette, setECig] = useState(false);
  const [passive, setPassive] = useState(false);
  const [survey, setSurvey] = useState<SurveyAnswers>({ activity: 2, sleep: 2, diet: 2, alcohol: 3, stress: 2, sugaryDrinks: 2 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const tobacco: TobaccoInput = {
      cigarettes: smoking === 'current' ? { kind: 'current', perDay } : smoking === 'former' ? { kind: 'former', yearsSinceQuit } : { kind: 'never' },
      hookahPerWeek,
      eCigarette,
      passive,
    };
    try {
      await startHealthScore(uid, { body, tobacco, survey });
      await recordActivity(uid, { type: 'survey_done' }, profile?.badges ?? []);
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  };

  const yesNo = [
    { value: 0, label: 'No' },
    { value: 1, label: 'Yes' },
  ];

  return (
    <Screen edges={['bottom']}>
      <Small>About two minutes. Your answers stay private; only your score appears in the ranking.</Small>
      {error && <Notice tone="error">{error}</Notice>}

      <Card>
        <Mono>Body</Mono>
        <Segmented
          options={[
            { value: 'female', label: 'Female' },
            { value: 'male', label: 'Male' },
          ]}
          value={body.sex}
          onChange={(sex) => setBody((b) => ({ ...b, sex }))}
        />
        <LabeledSlider label="Age" value={body.age} min={18} max={80} step={1} format={(v) => `${v}`} onChange={(age) => setBody((b) => ({ ...b, age }))} />
        <LabeledSlider label="Height" value={body.heightCm} min={140} max={210} step={1} format={(v) => `${v} cm`} onChange={(heightCm) => setBody((b) => ({ ...b, heightCm }))} />
        <LabeledSlider label="Weight" value={body.weightKg} min={40} max={160} step={1} format={(v) => `${v} kg`} onChange={(weightKg) => setBody((b) => ({ ...b, weightKg }))} />
      </Card>

      <Card>
        <Mono>Tobacco</Mono>
        <Segmented
          options={[
            { value: 'never', label: 'Never smoked' },
            { value: 'former', label: 'Quit' },
            { value: 'current', label: 'I smoke' },
          ]}
          value={smoking}
          onChange={setSmoking}
        />
        {smoking === 'current' && <LabeledSlider label="Cigarettes a day" value={perDay} min={1} max={40} step={1} format={(v) => `${v}`} onChange={setPerDay} />}
        {smoking === 'former' && <LabeledSlider label="Years since quitting" value={yearsSinceQuit} min={0} max={30} step={1} format={(v) => `${v} yr`} onChange={setYearsSinceQuit} />}
        <LabeledSlider label="Hookah per week" value={hookahPerWeek} min={0} max={14} step={1} format={(v) => `${v}`} onChange={setHookah} />
        <Small style={{ color: C.ink }}>E-cigarettes</Small>
        <Segmented options={yesNo} value={eCigarette ? 1 : 0} onChange={(v) => setECig(v === 1)} />
        <Small style={{ color: C.ink }}>Regular secondhand smoke at home or work</Small>
        <Segmented options={yesNo} value={passive ? 1 : 0} onChange={(v) => setPassive(v === 1)} />
      </Card>

      <Card>
        <Mono>Lifestyle</Mono>
        {QUESTIONS.map((q) => (
          <View key={q.key} style={styles.question}>
            <H3 style={{ fontSize: 16 }}>{q.q}</H3>
            <Segmented
              options={q.options.map((label, i) => ({ value: i, label }))}
              value={survey[q.key]}
              onChange={(v) => setSurvey((s) => ({ ...s, [q.key]: v }))}
            />
          </View>
        ))}
      </Card>

      <Pill label="Show my score" onPress={submit} loading={busy} />
      <Text style={styles.fine}>A habit score, not a diagnosis. Not medical advice.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  question: { gap: S.sm, borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.md },
  fine: { fontSize: 12, color: C.mute, textAlign: 'center' },
});

import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Sex } from '@/data/types';
import { signOutUser, useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { SERVER_URL } from '@/services/api';
import { recordActivity } from '@/services/scoring';
import { FOLLOW_UPS, startScore } from '@/services/survey';
import type { FollowUpKey } from '@/services/survey';
import { Button, H1, Notice, ProgressBar, Screen, SegmentBar } from '@/ui/components';
import { C, F, PAD, RADIUS, typo } from '@/ui/theme';

/** The habits asked at the start; the rest of the survey comes one question a day in the chat. */
const QUESTIONS = FOLLOW_UPS.filter((f) => f.key === 'tobacco' || f.key === 'activity' || f.key === 'sleep');
const STEPS = 1 + QUESTIONS.length;

const NOT_CONNECTED = 'The server is not connected, so the score can\'t be calculated. Add EXPO_PUBLIC_AI_URL to mobile/.env and restart the app.';

/** The demo seed scores the account within seconds; after this long the server is probably unreachable. */
const DEMO_PATIENCE_MS = 20_000;

/** The body questions, with the ranges the server's scoring accepts. */
const FIELDS = [
  { key: 'height', label: 'Height', unit: 'cm', a11y: 'Height, centimeters', placeholder: '175', min: 120, max: 230, whole: false },
  { key: 'weight', label: 'Weight', unit: 'kg', a11y: 'Weight, kilograms', placeholder: '70', min: 35, max: 250, whole: false },
  { key: 'age', label: 'Age', unit: 'years', a11y: 'Age, years', placeholder: '25', min: 18, max: 100, whole: true },
] as const;

const PROBLEM: Record<FieldKey, string> = {
  height: 'Height must be between 120 and 230 cm.',
  weight: 'Weight must be between 35 and 250 kg.',
  age: 'Age must be a whole number between 18 and 100.',
};

type Field = (typeof FIELDS)[number];
type FieldKey = Field['key'];

const SEXES = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
] as const;

/** "70,5" → 70.5; anything that is not a plain number → NaN. */
function parseNumber(text: string): number {
  const t = text.trim();
  return /^\d+([.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : NaN;
}

function isValid(f: Field, text: string): boolean {
  const v = parseNumber(text);
  return v >= f.min && v <= f.max && (!f.whole || Number.isInteger(v));
}

/** The start in four steps: body, then tobacco, activity and sleep. The first score follows. */
export default function OnboardingScreen() {
  const router = useRouter();
  const { uid, profile } = useSignedIn();
  const [step, setStep] = useState(1);
  const [values, setValues] = useState<Record<FieldKey, string>>({ height: '', weight: '', age: '' });
  const [focused, setFocused] = useState<FieldKey | null>(null);
  const [sex, setSex] = useState<Sex | null>(null);
  const [answers, setAnswers] = useState<Partial<Record<FollowUpKey, number>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slowDemo, setSlowDemo] = useState(false);

  // Android's back button walks back through the steps.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (busy) return true;
      if (step === 1) return false;
      setStep(step - 1);
      return true;
    });
    return () => sub.remove();
  }, [step, busy]);

  // A demo seed that failed would leave the spinner up forever: after a while, offer a way out.
  const waitingForDemo = profile?.persona === 'ece' && profile.healthScore === undefined;
  useEffect(() => {
    if (!waitingForDemo) return;
    const timer = setTimeout(() => setSlowDemo(true), DEMO_PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [waitingForDemo]);

  // While the last step is saving, finish() navigates itself once the answers and the badge are written.
  if (profile?.healthScore !== undefined && !busy) return <Redirect href="/" />;
  if (!profile) return <Centered />;
  if (profile.persona === 'ece') {
    if (SERVER_URL) {
      return (
        <Centered>
          <Text style={[typo.body, { color: C.mute }]}>Setting up your demo account…</Text>
          {slowDemo ? (
            <>
              <Text style={[typo.small, { textAlign: 'center' }]}>
                This is taking longer than expected; the server may be unreachable. You can sign out and open the demo account again.
              </Text>
              <Button label="Sign out" variant="quiet" size="md" onPress={() => signOutUser().catch(() => undefined)} />
            </>
          ) : null}
        </Centered>
      );
    }
    return (
      <Screen edges={['top', 'bottom']} contentStyle={{ flexGrow: 1, justifyContent: 'center' }}>
        <Notice tone="error" title="Server not connected">
          The health score is computed on the server; without it the demo account's score can't be calculated. Add EXPO_PUBLIC_AI_URL to mobile/.env and
          restart the app.
        </Notice>
        <Button label="Sign out" variant="quiet" size="md" onPress={() => signOutUser().catch(() => undefined)} />
      </Screen>
    );
  }

  const question = step > 1 ? QUESTIONS[step - 2] : null;
  const canContinue = question ? answers[question.key] !== undefined : FIELDS.every((f) => isValid(f, values[f.key])) && sex !== null;

  const finish = async () => {
    if (!sex) return;
    if (!SERVER_URL) {
      setError(NOT_CONNECTED);
      return;
    }
    // Computed outside the try: the React Compiler cannot compile `??` inside a try block.
    const body = { heightCm: parseNumber(values.height), weightKg: parseNumber(values.weight), age: parseNumber(values.age), sex };
    const badges = profile.badges ?? [];
    setBusy(true);
    setError(null);
    try {
      await startScore(uid, body, answers);
      // The score is saved at this point; points and the badge are extras that must not block the start.
      await recordActivity(uid, { type: 'survey_done' }, badges).catch(() => []);
      router.replace('/');
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  };

  const next = () => {
    if (step === STEPS) {
      finish();
      return;
    }
    Keyboard.dismiss();
    setError(null);
    setStep(step + 1);
  };

  const footer = (
    <View style={styles.footer}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {/* While the score is computed the label says so; the button stays fully black. */}
      <Button label={busy ? 'Calculating your score…' : 'Continue'} onPress={next} disabled={!canContinue || busy} style={busy ? { opacity: 1 } : undefined} />
      {step > 1 ? <Button label="Back" variant="quiet" size="md" onPress={() => setStep(step - 1)} disabled={busy} /> : null}
    </View>
  );

  return (
    <Screen edges={['top', 'bottom']} gap={24} contentStyle={styles.content} footer={footer}>
      <View style={{ gap: 8 }}>
        <View style={styles.progressHead}>
          <Text style={typo.small}>Starting score</Text>
          <Text style={[typo.small, { fontVariant: ['tabular-nums'] }]}>
            {step} / {STEPS}
          </Text>
        </View>
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Setup steps" accessibilityValue={{ min: 0, max: STEPS, now: step }}>
          <ProgressBar value={step / STEPS} />
        </View>
      </View>

      {question ? (
        <>
          <H1 style={styles.title}>{question.question}</H1>
          <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={question.question}>
            {question.options.map((label, i) => (
              <Choice
                key={label}
                label={label}
                selected={answers[question.key] === i}
                disabled={busy}
                onPress={() => setAnswers({ ...answers, [question.key]: i })}
              />
            ))}
          </View>
        </>
      ) : (
        <>
          <View style={{ gap: 8 }}>
            <H1 style={styles.title}>Let's get to know you</H1>
            <Text style={[typo.body, { color: C.mute }]}>Four short questions, then your first score is ready. We've split the lifestyle survey across the next few days.</Text>
          </View>
          <View style={{ gap: 16 }}>
            {/* A problem is shown once the person leaves the field, not while they type. */}
            {FIELDS.map((f) => (
              <NumberField
                key={f.key}
                field={f}
                value={values[f.key]}
                onChangeText={(t) => setValues((v) => ({ ...v, [f.key]: t }))}
                onFocus={() => setFocused(f.key)}
                onBlur={() => setFocused(null)}
                error={values[f.key].trim() !== '' && focused !== f.key && !isValid(f, values[f.key]) ? PROBLEM[f.key] : null}
              />
            ))}
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Sex</Text>
              <SegmentBar
                variant="buttons"
                options={SEXES}
                value={sex}
                onChange={(v) => {
                  Keyboard.dismiss();
                  setSex(v);
                }}
              />
            </View>
          </View>
        </>
      )}
    </Screen>
  );
}

function Centered({ children }: { children?: ReactNode }) {
  return (
    <Screen scroll={false} edges={['top', 'bottom']} gap={12} contentStyle={styles.center}>
      <ActivityIndicator color={C.ink} />
      {children}
    </Screen>
  );
}

/** A 52px number input with its unit at the right and the problem, if any, under it. */
function NumberField({
  field,
  value,
  onChangeText,
  onFocus,
  onBlur,
  error,
}: {
  field: Field;
  value: string;
  onChangeText: (text: string) => void;
  onFocus: () => void;
  onBlur: () => void;
  error: string | null;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{field.label}</Text>
      <View style={styles.inputRow}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onFocus={onFocus}
          onBlur={onBlur}
          placeholder={field.placeholder}
          placeholderTextColor={C.faint}
          keyboardType={field.whole ? 'number-pad' : 'decimal-pad'}
          inputMode={field.whole ? 'numeric' : 'decimal'}
          returnKeyType="done"
          maxLength={field.whole ? 3 : 5}
          accessibilityLabel={field.a11y}
          style={styles.input}
        />
        <Text style={[typo.body, styles.unit]}>{field.unit}</Text>
      </View>
      {error ? (
        <Text style={[typo.small, { color: C.error }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** A full-width answer row; the chosen one turns black. */
function Choice({ label, selected, disabled, onPress }: { label: string; selected: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled: Boolean(disabled) }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.choice, selected && styles.choiceOn, pressed && !selected && { opacity: 0.6 }]}>
      <Text style={[typo.bodyMedium, selected && { color: C.white, fontFamily: F.semibold }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 24, paddingBottom: 24 },
  center: { alignItems: 'center', justifyContent: 'center' },
  progressHead: { flexDirection: 'row', justifyContent: 'space-between' },
  title: { fontFamily: F.bold },
  label: { ...typo.small, fontFamily: F.semibold, color: C.ink },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    flex: 1,
    height: 52,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: C.faint,
    borderRadius: RADIUS.button,
    backgroundColor: C.card,
    fontFamily: F.regular,
    fontSize: 17,
    color: C.ink,
  },
  unit: { width: 28, color: C.mute },
  choice: {
    height: 52,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: C.faint,
    borderRadius: RADIUS.button,
    backgroundColor: C.card,
  },
  choiceOn: { backgroundColor: C.ink, borderColor: C.ink },
  footer: { paddingHorizontal: PAD, paddingTop: 8, paddingBottom: 24, gap: 8 },
});

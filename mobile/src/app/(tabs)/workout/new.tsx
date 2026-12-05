import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { HealthSetupDoc, Intensity, WorkoutType } from '@/data/types';
import { INTENSITIES, logWorkout, WORKOUT_TYPES, workoutKcal } from '@/data/workouts';
import { FormGroup } from '@/features/workout/FormGroup';
import { minutesProblem, parseMinutes } from '@/features/workout/helpers';
import { useHealthSetup, useTodayClosed } from '@/features/workout/hooks';
import { PointsChip } from '@/features/workout/PointsChip';
import { useSignedIn } from '@/lib/auth';
import { daysAgo } from '@/lib/dates';
import { friendlyError } from '@/lib/errors';
import { n0 } from '@/lib/format';
import { getHealthSetup } from '@/services/health';
import { POINTS, recordActivity } from '@/services/scoring';
import { BackLink, Button, Card, Field, H2, Notice, Row, Screen, SegmentBar, Segmented, useFlash } from '@/ui/components';
import { C, PAD, S, typo } from '@/ui/theme';

const TYPES = WORKOUT_TYPES.map((t) => ({ value: t.id, label: t.label }));
const LEVELS = INTENSITIES.map((i) => ({ value: i.id, label: i.label }));
/** Days back from today. */
const DAYS = [
  { value: 0, label: 'Today' },
  { value: 1, label: 'Yesterday' },
  { value: 2, label: '2 days ago' },
];
/** Used for the kcal estimate when the health survey has no body weight. */
const DEFAULT_WEIGHT_KG = 70;

const bodyWeight = (setup: HealthSetupDoc | null) => setup?.body?.weightKg || null;

/** The weight for the saved kcal estimate. A save before the survey has loaded reads it first instead of quietly using 70 kg. */
async function weightForSave(uid: string, health: { setup: HealthSetupDoc | null; loading: boolean }): Promise<number> {
  const setup = health.loading ? await getHealthSetup(uid).catch(() => null) : health.setup;
  return bodyWeight(setup) ?? DEFAULT_WEIGHT_KG;
}

/** Adds a workout by hand: kind, minutes, day and intensity. It earns app points; today's minutes also count when the day is closed. */
export default function AddWorkoutScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { uid, profile } = useSignedIn();
  const health = useHealthSetup(uid);
  const todayClosed = useTodayClosed(uid);
  const [type, setType] = useState<WorkoutType>('fitness');
  const [text, setText] = useState('');
  const [ago, setAgo] = useState(0);
  const [intensity, setIntensity] = useState<Intensity>('moderate');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flashNode, flash] = useFlash();
  const mounted = useRef(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (leaveTimer.current) clearTimeout(leaveTimer.current);
    };
  }, []);

  const minutes = parseMinutes(text);
  const problem = minutesProblem(text, tried);
  const weight = bodyWeight(health.setup);
  const kcal = minutes === null || health.loading ? null : workoutKcal(type, minutes, intensity, weight ?? DEFAULT_WEIGHT_KG);
  const kcalLine = kcal === null ? 'About – kcal' : `About ${n0(kcal)} kcal${weight === null ? ` (assuming ${DEFAULT_WEIGHT_KG} kg)` : ''}`;
  const scoreLine =
    ago > 0
      ? 'Past days are closed, so this does not change your score.'
      : todayClosed
        ? 'Today is closed, so this does not change your score.'
        : 'It is added to your activity points when you close today.';

  // This screen's own stack, not router.back(): after the badge flash another tab may be in front.
  const leave = () => (navigation.canGoBack() ? navigation.goBack() : router.replace('/workout'));

  const save = async () => {
    setTried(true);
    if (minutes === null) return;
    const badgesBefore = profile?.badges ?? [];
    setBusy(true);
    setError(null);
    try {
      const weightKg = await weightForSave(uid, health);
      await logWorkout(uid, { type, minutes, intensity, date: daysAgo(ago), weightKg });
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
      return;
    }
    let message: string | null = null;
    try {
      const badges = await recordActivity(uid, { type: 'workout_logged', meta: { minutes } }, badgesBefore);
      if (badges.length > 0) message = `New badge: ${badges.join(', ')}`;
    } catch {
      // The workout is saved: staying here to retry would save it twice.
      message = 'Workout saved, but points could not be added.';
    }
    // Already left with ‹ Workout or the back gesture: going back again would leave the Workout tab.
    if (!mounted.current) return;
    if (message) {
      flash(message);
      leaveTimer.current = setTimeout(leave, 1600);
    } else {
      leave();
    }
  };

  return (
    <Screen
      contentStyle={styles.content}
      footer={
        <View style={styles.footer}>
          {/* Floats just above the button: inside the scroll view it could sit below the fold or under the keyboard. */}
          <View style={styles.flashAnchor}>{flashNode}</View>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button label="Save" onPress={save} loading={busy} />
        </View>
      }>
      <BackLink label="Workout" />
      <H2>Add workout</H2>

      <FormGroup label="Type">
        <Segmented options={TYPES} value={type} onChange={setType} />
      </FormGroup>

      <FormGroup label="Duration">
        <View style={styles.minutes}>
          <View style={styles.grow}>
            <Field
              value={text}
              onChangeText={(t) => setText(t.replace(/\D/g, ''))}
              keyboardType="number-pad"
              returnKeyType="done"
              maxLength={3}
              placeholder="30"
              accessibilityLabel="Duration, minutes"
              style={styles.input}
            />
          </View>
          <Text style={styles.unit} accessibilityElementsHidden importantForAccessibility="no">
            min
          </Text>
        </View>
        {problem ? (
          <Text style={styles.problem} accessibilityLiveRegion="polite">
            {problem}
          </Text>
        ) : null}
      </FormGroup>

      <FormGroup label="Day">
        <Segmented options={DAYS} value={ago} onChange={setAgo} />
      </FormGroup>

      <FormGroup label="Intensity">
        <SegmentBar variant="buttons" options={LEVELS} value={intensity} onChange={setIntensity} />
      </FormGroup>

      <Card style={styles.effect}>
        <Row style={styles.effectHead}>
          <Text style={typo.body}>Points you'll earn</Text>
          <PointsChip small label={`+${POINTS.workout_logged}`} />
        </Row>
        <Text style={typo.small}>{kcalLine}</Text>
        <Text style={typo.small}>{scoreLine}</Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: S.md },
  // The design's left half column (the 12px gap split between the halves), with "dk" beside the input.
  minutes: { width: '50%', paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: S.sm },
  grow: { flex: 1 },
  input: { height: 52, paddingHorizontal: 14, fontSize: 17 },
  unit: { ...typo.body, width: 28, color: C.mute },
  problem: { ...typo.small, color: C.error },
  effect: { paddingVertical: S.md, gap: S.xs },
  effectHead: { justifyContent: 'space-between' },
  footer: { paddingHorizontal: PAD, paddingVertical: S.sm, gap: S.sm },
  flashAnchor: { position: 'absolute', top: 0, left: 0, right: 0 },
});

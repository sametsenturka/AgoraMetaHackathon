import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import type { WithId, WorkoutDoc } from '@/data/types';
import { useLive } from '@/data/useLive';
import { deleteWorkout, watchWorkouts } from '@/data/workouts';
import { minutesByDay, newestFirst, WEEKLY_GOAL } from '@/features/workout/helpers';
import { useToday } from '@/lib/useToday';
import { PointsChip } from '@/features/workout/PointsChip';
import { RecentWorkouts } from '@/features/workout/RecentWorkouts';
import { WeekChart } from '@/features/workout/WeekChart';
import { useSignedIn } from '@/lib/auth';
import { fromIso, weekDates, weekRange } from '@/lib/dates';
import { friendlyError } from '@/lib/errors';
import { POINTS } from '@/services/scoring';
import { Button, Card, EmptyState, ListCard, Notice, Row, Screen, Section, useFlash } from '@/ui/components';
import { C, num, S, typo } from '@/ui/theme';

/** The Workout tab: this week's workouts against the weekly goal, minutes per day, and the latest workouts. */
export default function WorkoutScreen() {
  const router = useRouter();
  const { uid } = useSignedIn();
  const today = useToday();
  const workouts = useLive(uid, watchWorkouts(uid, 90), []);
  const [flashNode, flash] = useFlash();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const week = weekDates(fromIso(today));
  const thisWeek = workouts.data.filter((w) => week.includes(w.date));
  const recent = [...workouts.data].sort(newestFirst).slice(0, 10);
  const add = () => router.push('/workout/new');

  const remove = async (workout: WithId<WorkoutDoc>) => {
    setDeleteError(null);
    try {
      await deleteWorkout(uid, workout.id);
      flash('Workout deleted.');
    } catch (e) {
      setDeleteError(friendlyError(e));
    }
  };

  return (
    <Screen gap={24} contentStyle={styles.content} overlay={flashNode}>
      <Row style={styles.header}>
        <Text style={typo.bodySemibold} accessibilityRole="header">
          Workout
        </Text>
        <Text style={typo.small}>{weekRange(week)}</Text>
      </Row>

      {workouts.error ? (
        <>
          <Notice tone="error">{friendlyError(workouts.error)}</Notice>
          <Button label="Add workout" onPress={add} style={styles.add} />
        </>
      ) : workouts.loading ? (
        <ActivityIndicator color={C.ink} style={styles.loading} accessibilityLabel="Loading" />
      ) : (
        <>
          <View style={styles.summary}>
            <View style={styles.countRow} accessible accessibilityLabel={`${thisWeek.length} workouts this week, weekly goal ${WEEKLY_GOAL}`}>
              <Text style={styles.count}>{thisWeek.length}</Text>
              <Text style={[typo.body, { color: C.mute }]}>/ {WEEKLY_GOAL} workouts this week</Text>
            </View>
            {thisWeek.length > 0 ? (
              <PointsChip label={`Added ${thisWeek.length * POINTS.workout_logged} points this week`} style={styles.start} />
            ) : (
              <PointsChip quiet label={`Each workout earns ${POINTS.workout_logged} points`} style={styles.start} />
            )}
          </View>

          <Card>
            <Text style={typo.section} accessibilityRole="header">
              Daily time, minutes
            </Text>
            <WeekChart days={minutesByDay(thisWeek, week)} today={today} />
          </Card>

          {recent.length > 0 ? <Button label="Add workout" onPress={add} style={styles.add} /> : null}

          <Section title="Recent workouts">
            {deleteError ? <Notice tone="error">{deleteError}</Notice> : null}
            {recent.length > 0 ? (
              <RecentWorkouts items={recent} today={today} onDelete={remove} />
            ) : (
              <ListCard>
                <EmptyState
                  title="No workouts in the last 90 days"
                  body="Add a run, walk, gym session or any other workout with its duration."
                  action={<Button label="Add workout" onPress={add} style={styles.emptyAdd} />}
                />
              </ListCard>
            )}
          </Section>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 24 },
  header: { justifyContent: 'space-between', alignItems: 'baseline' },
  loading: { paddingVertical: S.xxl },
  summary: { gap: 4 },
  countRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  count: { ...num(88, 'extrabold'), lineHeight: 88, letterSpacing: -3 },
  start: { alignSelf: 'flex-start' },
  add: { height: 48 },
  emptyAdd: { alignSelf: 'stretch', marginTop: S.sm },
});

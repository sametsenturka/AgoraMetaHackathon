import { addDoc, collection, deleteDoc, doc, getDocs, onSnapshot, orderBy, query, serverTimestamp, where } from 'firebase/firestore';

import { daysAgo } from '@/lib/dates';
import { db } from '@/lib/firebase';

import type { Subscribe } from './useLive';
import { withId } from './types';
import type { Intensity, WithId, WorkoutDoc, WorkoutType } from './types';

const workoutsCol = (uid: string) => collection(db, 'users', uid, 'workouts');

/** Workout kinds with their MET (energy per kg per hour at a moderate pace). */
export const WORKOUT_TYPES: readonly { id: WorkoutType; label: string; met: number }[] = [
  { id: 'kosu', label: 'Run', met: 9.8 },
  { id: 'yuruyus', label: 'Walk', met: 3.8 },
  { id: 'fitness', label: 'Fitness', met: 5 },
  { id: 'bisiklet', label: 'Cycling', met: 7.5 },
  { id: 'yuzme', label: 'Swimming', met: 7 },
  { id: 'diger', label: 'Other', met: 4 },
];

export const INTENSITIES: readonly { id: Intensity; label: string; factor: number }[] = [
  { id: 'light', label: 'Light', factor: 0.75 },
  { id: 'moderate', label: 'Moderate', factor: 1 },
  { id: 'high', label: 'High', factor: 1.25 },
];

export const workoutLabel = (type: WorkoutType) => WORKOUT_TYPES.find((t) => t.id === type)?.label ?? 'Workout';

/** Estimated kcal: MET × intensity × kg × hours. */
export function workoutKcal(type: WorkoutType, minutes: number, intensity: Intensity, weightKg = 70): number {
  const met = WORKOUT_TYPES.find((t) => t.id === type)?.met ?? 4;
  const factor = INTENSITIES.find((i) => i.id === intensity)?.factor ?? 1;
  return Math.round((met * factor * weightKg * minutes) / 60);
}

/** Saves a workout. The minutes count towards that day's activity when the day is closed. */
export async function logWorkout(
  uid: string,
  w: { type: WorkoutType; minutes: number; intensity: Intensity; date: string; weightKg?: number },
): Promise<void> {
  await addDoc(workoutsCol(uid), {
    type: w.type,
    minutes: w.minutes,
    intensity: w.intensity,
    date: w.date,
    kcal: workoutKcal(w.type, w.minutes, w.intensity, w.weightKg),
    createdAt: serverTimestamp(),
  });
}

export async function deleteWorkout(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(workoutsCol(uid), id));
}

/** Workouts of the last `days` days, newest first. */
export const watchWorkouts =
  (uid: string, days = 90): Subscribe<WithId<WorkoutDoc>[]> =>
  (onData, onError) =>
    onSnapshot(
      query(workoutsCol(uid), where('date', '>=', daysAgo(days - 1)), orderBy('date', 'desc')),
      (s) => onData(s.docs.map((d) => withId<WorkoutDoc>(d))),
      onError,
    );

/** Total workout minutes on one day (for the day score). */
export async function workoutMinutesOn(uid: string, date: string): Promise<number> {
  const snap = await getDocs(query(workoutsCol(uid), where('date', '==', date)));
  return snap.docs.reduce((s, d) => s + ((d.data() as WorkoutDoc).minutes ?? 0), 0);
}

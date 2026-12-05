import { addDoc, arrayUnion, collection, doc, increment, serverTimestamp, updateDoc } from 'firebase/firestore';

import type { ActivityType } from '@/data/types';
import { db } from '@/lib/firebase';

/**
 * The scoring system's single entry point. Screens call `recordActivity` when something worth
 * points happens; everything about how many points and which badges lives in this file.
 * XP and badges reward using the app; the health score itself comes from the server (services/health.ts).
 */

export type ActivityMeta = Record<string, string | number | boolean>;

export interface Activity {
  type: ActivityType;
  meta?: ActivityMeta;
}

/** Points per activity. Placeholder values. */
export const POINTS: Record<ActivityType, number> = {
  survey_done: 20,
  checkin_done: 10,
  night_logged: 5,
  meal_logged: 5,
  workout_logged: 5,
  post_created: 5,
  post_liked: 1,
};

export interface Badge {
  id: string;
  name: string;
  /** How to earn it, shown under a locked badge. */
  hint: string;
  /** For progress badges: the count to reach (the streak badge: 7 days). */
  goal?: number;
  /** Placeholder rule: decides from the activity just recorded. */
  earnedBy: (a: Required<Activity>) => boolean;
}

/** Days in a row a streak badge counts: closed days (checkin_done) or logged nights. */
export const STREAK_GOAL = 7;

/** Badges shown on the You tab. */
export const BADGES: readonly Badge[] = [
  { id: 'first_score', name: 'First health score', hint: 'Get your starting score', earnedBy: (a) => a.type === 'survey_done' },
  { id: 'first_checkin', name: 'First day closed', hint: 'Close a day in the chat', earnedBy: (a) => a.type === 'checkin_done' },
  {
    id: 'logging_streak_7',
    name: '7-day logging streak',
    hint: 'Close the day 7 days in a row',
    goal: STREAK_GOAL,
    earnedBy: (a) => (a.type === 'checkin_done' || a.type === 'night_logged') && Number(a.meta.streak ?? 0) >= STREAK_GOAL,
  },
  { id: 'first_meal', name: 'First meal', hint: 'Log a meal with a photo or in words', earnedBy: (a) => a.type === 'meal_logged' },
  { id: 'first_workout', name: 'First workout', hint: 'Add a workout from the Workout tab', earnedBy: (a) => a.type === 'workout_logged' },
];

/**
 * Logs the activity to users/{uid}/events and adds its points and any new badges to the profile.
 * Returns the names of badges earned just now, so the screen can celebrate them.
 *
 * Points are written by the client, so a determined user could cheat. Moving this to a
 * server (Cloud Functions needs the paid Blaze plan) is the fix if it ever matters.
 */
export async function recordActivity(uid: string, activity: Activity, earnedBefore: readonly string[] = []): Promise<string[]> {
  const a = { type: activity.type, meta: activity.meta ?? {} };
  const points = POINTS[a.type] ?? 0;
  const fresh = BADGES.filter((b) => !earnedBefore.includes(b.id) && b.earnedBy(a));
  await addDoc(collection(db, 'users', uid, 'events'), { ...a, points, at: serverTimestamp() });
  await updateDoc(doc(db, 'users', uid), {
    points: increment(points),
    ...(fresh.length ? { badges: arrayUnion(...fresh.map((b) => b.id)) } : {}),
  });
  return fresh.map((b) => b.name);
}

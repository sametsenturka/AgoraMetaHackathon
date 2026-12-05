import { collection, doc, getDoc, getDocs, limitToLast, onSnapshot, orderBy, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';

import { isoDate } from '@/data/nights';
import { workoutMinutesOn } from '@/data/workouts';
import { currentStreak, daysAgo } from '@/lib/dates';
import { withId } from '@/data/types';
import type { Subscribe } from '@/data/useLive';
import type { BodyInput, DayDoc, WithId, DayInput, HealthSetupDoc, LogEntry, MealDoc, NightDoc, SurveyAnswers, Targets, TobaccoInput } from '@/data/types';
import { db } from '@/lib/firebase';

import { apiPost } from './api';

/**
 * The health score (0–1000). The server's scoring engine (server/lib/scoring) does every
 * calculation with weights the app never sees; this file collects the inputs, calls it and
 * stores the result. The score lives on the public profile so the leaderboard can rank it.
 */

const setupDoc = (uid: string) => doc(db, 'users', uid, 'settings', 'health');
const dayDoc = (uid: string, date: string) => doc(db, 'users', uid, 'days', date);

export async function getHealthSetup(uid: string): Promise<HealthSetupDoc | null> {
  const s = await getDoc(setupDoc(uid));
  return s.exists() ? (s.data() as HealthSetupDoc) : null;
}

/** Sign-up survey → starting score and daily targets, saved to the profile and settings. */
export async function startHealthScore(uid: string, input: { body: BodyInput; tobacco: TobaccoInput; survey: SurveyAnswers }): Promise<number> {
  const res = await apiPost<{ score: number; targets: Targets; tobaccoBaselinePerDay: number }>('/score/initial', input);
  const batch = writeBatch(db);
  batch.set(setupDoc(uid), { ...input, targets: res.targets, tobaccoBaselinePerDay: res.tobaccoBaselinePerDay, startScore: res.score, updatedAt: serverTimestamp() });
  batch.update(doc(db, 'users', uid), { healthScore: res.score, scoreDate: isoDate(new Date()) });
  await batch.commit();
  return res.score;
}

/** What one free-text daily note says, as read by the server (/api/log-parse). Defined in data/types.ts. */
export type { LogEntry } from '@/data/types';

export function parseDayNote(text: string, tracksTobacco: boolean) {
  return apiPost<{ entry: LogEntry; questions: string[] }>('/log-parse', { text, tracksTobacco });
}

export const todayId = () => isoDate(new Date());

/** The last 30 closed days, oldest first: the score trend on the home screen. */
export const watchDays =
  (uid: string): Subscribe<WithId<DayDoc>[]> =>
  (onData, onError) =>
    onSnapshot(
      query(collection(db, 'users', uid, 'days'), orderBy('date', 'asc'), limitToLast(30)),
      (s) => onData(s.docs.map((d) => withId<DayDoc>(d))),
      onError,
    );

export async function getDay(uid: string, date = todayId()): Promise<DayDoc | null> {
  const s = await getDoc(dayDoc(uid, date));
  return s.exists() ? (s.data() as DayDoc) : null;
}

/** Sums today's meals that have full nutrition (estimated by the server, not the mock). */
async function todaysNutrition(uid: string): Promise<DayInput['nutrition']> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const snap = await getDocs(query(collection(db, 'users', uid, 'meals'), where('createdAt', '>=', start), orderBy('createdAt', 'asc')));
  const meals = snap.docs.map((d) => d.data() as MealDoc).filter((m) => m.totals);
  if (meals.length === 0) return undefined;
  const sum = (k: keyof NonNullable<MealDoc['totals']>) => meals.reduce((s, m) => s + (m.totals?.[k] ?? 0), 0);
  return {
    mealsLogged: meals.length,
    kcal: sum('kcal'),
    protein: sum('protein'),
    fiber: sum('fiber'),
    sugar: sum('freeSugar'),
    salt: sum('salt'),
    satFat: sum('satFat'),
    fruitVegPortions: sum('fruitVegPortions'),
  };
}

/** Last night from the note, or else from the Nights log; bedtime drift against the usual bedtime. */
async function lastNight(uid: string, entry: LogEntry): Promise<DayInput['sleep']> {
  const nights = (await getDocs(query(collection(db, 'users', uid, 'nights'), orderBy('date', 'asc'), limitToLast(14)))).docs.map((d) => d.data() as NightDoc);
  const usual = nights.length ? nights.reduce((s, n) => s + n.bedtime, 0) / nights.length : undefined;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const logged = nights.find((n) => n.date === isoDate(yesterday));
  const hours = entry.sleep?.hours ?? logged?.sleepHours;
  const bedtime = entry.sleep?.bedtime ?? logged?.bedtime;
  if (hours === undefined) return undefined;
  return { hours, ...(bedtime !== undefined && usual !== undefined ? { bedtimeDeviationH: Math.abs(bedtime - usual) } : {}) };
}

/** Drinks over the last 7 days: today's plus the six closed days before it. */
async function weeklyDrinks(uid: string, today: number | undefined): Promise<number | undefined> {
  const since = new Date();
  since.setDate(since.getDate() - 6);
  const days = await getDocs(query(collection(db, 'users', uid, 'days'), where('date', '>=', isoDate(since)), where('date', '<', todayId())));
  const before = days.docs.reduce((s, d) => s + ((d.data() as DayDoc).alcoholDrinks ?? 0), 0);
  if (today === undefined && days.empty) return undefined;
  return before + (today ?? 0);
}

/** Puts the note, today's meals, today's workouts and last night together into the day the engine scores. */
export async function buildDayInput(uid: string, entry: LogEntry): Promise<DayInput> {
  const [nutrition, sleep, drinks, workoutMinutes] = await Promise.all([
    todaysNutrition(uid),
    lastNight(uid, entry),
    weeklyDrinks(uid, entry.alcoholDrinks),
    workoutMinutesOn(uid, todayId()),
  ]);
  const day: DayInput = {};
  if (nutrition) day.nutrition = nutrition;
  if (sleep) day.sleep = sleep;
  // Workouts from the Workout tab add to exercise the note mentions.
  const exerciseMinutes = entry.exerciseMinutes !== undefined || workoutMinutes > 0 ? (entry.exerciseMinutes ?? 0) + workoutMinutes : undefined;
  if (entry.steps !== undefined || exerciseMinutes !== undefined) day.activity = { steps: entry.steps, exerciseMinutes };
  if (entry.cigarettes !== undefined || entry.hookahSessions !== undefined) day.tobacco = { cigarettes: entry.cigarettes ?? 0, hookahSessions: entry.hookahSessions ?? 0 };
  if (entry.waterMl !== undefined) day.waterMl = entry.waterMl;
  if (drinks !== undefined) day.alcohol = { drinksLast7Days: drinks };
  return day;
}

export interface ClosedDay {
  dayScore: number;
  scoreBefore: number;
  scoreAfter: number;
  items: Record<string, number | null>;
  /** Closed days in a row including today. */
  streak?: number;
}

/** Closed days in a row ending today (or yesterday while today is open). */
export async function closedStreak(uid: string, includeToday = false): Promise<number> {
  const snap = await getDocs(query(collection(db, 'users', uid, 'days'), where('date', '>=', daysAgo(90))));
  const dates = snap.docs.map((d) => (d.data() as DayDoc).date);
  if (includeToday) dates.push(todayId());
  return currentStreak(dates, todayId());
}

/** Closes today: the server scores the day and moves the health score a step towards it. One close per day. */
export async function closeDay(uid: string, setup: HealthSetupDoc, currentScore: number, entry: LogEntry): Promise<ClosedDay> {
  const date = todayId();
  if (await getDay(uid, date)) throw new Error('Today is already closed. Come back tomorrow.');
  const [input, streak] = await Promise.all([buildDayInput(uid, entry), closedStreak(uid, true)]);
  const res = await apiPost<{ dayScore: number; score: number; items: Record<string, number | null> }>('/score/day', {
    currentScore,
    body: setup.body,
    tobaccoBaselinePerDay: setup.tobaccoBaselinePerDay,
    day: input,
  });
  const batch = writeBatch(db);
  batch.set(dayDoc(uid, date), {
    date,
    input,
    alcoholDrinks: entry.alcoholDrinks ?? 0,
    dayScore: res.dayScore,
    items: res.items,
    scoreBefore: currentScore,
    scoreAfter: res.score,
    createdAt: serverTimestamp(),
  });
  // scoreDelta and streak are public so friends can see "dünden +3" and the streak.
  batch.update(doc(db, 'users', uid), { healthScore: res.score, scoreDate: date, scoreDelta: Math.round((res.score - currentScore) * 10) / 10, streak });
  await batch.commit();
  return { dayScore: res.dayScore, scoreBefore: currentScore, scoreAfter: res.score, items: res.items, streak };
}

/** Demo helper: undo today's close so the check-in can be shown again. */
export async function reopenToday(uid: string, scoreBefore: number): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(dayDoc(uid, todayId()));
  batch.update(doc(db, 'users', uid), { healthScore: scoreBefore });
  await batch.commit();
}


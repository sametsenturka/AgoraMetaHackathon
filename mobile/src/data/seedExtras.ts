import { arrayUnion, collection, doc, getDocs, increment, limitToLast, orderBy, query, serverTimestamp, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';

import { currentStreak, daysAgo, fromIso } from '@/lib/dates';
import { db } from '@/lib/firebase';
import { BADGES, POINTS } from '@/services/scoring';
import type { ActivityMeta } from '@/services/scoring';

import { workoutKcal } from './workouts';
import type { ActivityType, DayDoc, Intensity, MealItem, NutritionTotals, WorkoutType } from './types';

/**
 * The demo account's data for the newer tabs, on top of seed.ts (nights and closed days):
 * two weeks of meals (and this morning's breakfast), recent workouts, a month of weights,
 * three corporate group memberships, the profile's public streak and last change, and the points
 * and badges all of that would have earned through recordActivity.
 */

type Meal = { items: MealItem[]; totals: NutritionTotals };

const meal = (items: MealItem[], extra: Omit<NutritionTotals, 'kcal' | 'protein' | 'carbs' | 'fat'>): Meal => ({
  items,
  totals: {
    kcal: items.reduce((s, i) => s + i.kcal, 0),
    protein: items.reduce((s, i) => s + i.protein, 0),
    carbs: items.reduce((s, i) => s + i.carbs, 0),
    fat: items.reduce((s, i) => s + i.fat, 0),
    ...extra,
  },
});

const BREAKFASTS: Meal[] = [
  meal(
    [
      { name: 'Menemen (eggs with tomato), 1 serving', kcal: 240, protein: 14, carbs: 8, fat: 17 },
      { name: 'Bread, 2 slices', kcal: 160, protein: 6, carbs: 30, fat: 2 },
      { name: 'Tea, 1 glass', kcal: 2, protein: 0, carbs: 0, fat: 0 },
    ],
    { freeSugar: 1, satFat: 5, fiber: 4, salt: 1.6, fruitVegPortions: 1.5 },
  ),
  meal(
    [
      { name: 'Simit (sesame bagel), 1 piece', kcal: 280, protein: 9, carbs: 52, fat: 4 },
      { name: 'Tea, 1 glass', kcal: 2, protein: 0, carbs: 0, fat: 0 },
    ],
    { freeSugar: 3, satFat: 1, fiber: 2, salt: 1.2, fruitVegPortions: 0 },
  ),
];

const LUNCHES: Meal[] = [
  meal(
    [
      { name: 'Chicken wrap, 1 piece', kcal: 520, protein: 32, carbs: 48, fat: 21 },
      { name: 'Ayran (yogurt drink), 1 glass', kcal: 95, protein: 5, carbs: 7, fat: 5 },
    ],
    { freeSugar: 2, satFat: 7, fiber: 3, salt: 2.6, fruitVegPortions: 0.5 },
  ),
  meal(
    [
      { name: 'Lentil soup, 1 bowl', kcal: 188, protein: 10, carbs: 28, fat: 4 },
      { name: 'White bread, 2 slices', kcal: 159, protein: 5, carbs: 31, fat: 1 },
      { name: 'Shepherd salad, 1 serving', kcal: 100, protein: 2, carbs: 8, fat: 7 },
    ],
    { freeSugar: 1, satFat: 1, fiber: 8, salt: 1.9, fruitVegPortions: 2 },
  ),
];

const DINNERS: Meal[] = [
  meal(
    [
      { name: 'Grilled meatballs, 1 serving', kcal: 410, protein: 30, carbs: 8, fat: 28 },
      { name: 'Rice pilaf, 1 serving', kcal: 280, protein: 5, carbs: 55, fat: 5 },
      { name: 'Shepherd salad, 1 serving', kcal: 100, protein: 2, carbs: 8, fat: 7 },
    ],
    { freeSugar: 1, satFat: 11, fiber: 4, salt: 2.4, fruitVegPortions: 2 },
  ),
  meal(
    [
      { name: 'Roast chicken, 1 serving', kcal: 330, protein: 38, carbs: 2, fat: 18 },
      { name: 'Bulgur pilaf, 1 serving', kcal: 220, protein: 6, carbs: 42, fat: 4 },
      { name: 'Yogurt, 1 bowl', kcal: 120, protein: 7, carbs: 9, fat: 6 },
    ],
    { freeSugar: 0, satFat: 6, fiber: 6, salt: 1.8, fruitVegPortions: 0.5 },
  ),
];

const WORKOUTS: { ago: number; type: WorkoutType; minutes: number; intensity: Intensity }[] = [
  { ago: 1, type: 'fitness', minutes: 50, intensity: 'moderate' },
  { ago: 2, type: 'yuruyus', minutes: 45, intensity: 'light' },
  { ago: 3, type: 'kosu', minutes: 32, intensity: 'high' },
  { ago: 6, type: 'fitness', minutes: 40, intensity: 'moderate' },
  { ago: 8, type: 'kosu', minutes: 28, intensity: 'moderate' },
  { ago: 10, type: 'yuruyus', minutes: 60, intensity: 'light' },
];

const at = (iso: string, hour: number, minute = 0) => {
  const d = fromIso(iso);
  d.setHours(hour, minute, 0, 0);
  return Timestamp.fromDate(d);
};

export async function seedDemoExtras(uid: string, weightKg = 63): Promise<void> {
  const batch = writeBatch(db);
  const meals = collection(db, 'users', uid, 'meals');
  const activities: { type: ActivityType; meta: ActivityMeta; at: Timestamp }[] = [];
  const add = (m: Meal, createdAt: Timestamp) => {
    batch.set(doc(meals), { photo: null, items: m.items, totalKcal: m.totals.kcal, source: 'manual', model: null, totals: m.totals, createdAt });
    activities.push({ type: 'meal_logged', meta: {}, at: createdAt });
  };

  // Days 14…1 ago: breakfast and lunch, dinner on most days; today: breakfast, no later than a few minutes ago.
  // The three meals cycle at different rates so daily totals mix instead of flipping between two values.
  for (let ago = 14; ago >= 1; ago--) {
    const iso = daysAgo(ago);
    add(BREAKFASTS[ago % 2], at(iso, 8, 40));
    add(LUNCHES[Math.floor(ago / 2) % 2], at(iso, 13, 10));
    if (ago % 5 !== 0) add(DINNERS[Math.floor(ago / 3) % 2], at(iso, 19, 30));
  }
  add(BREAKFASTS[0], Timestamp.fromMillis(Math.min(at(daysAgo(0), 8, 40).toMillis(), Date.now() - 5 * 60_000)));

  for (const w of WORKOUTS) {
    batch.set(doc(collection(db, 'users', uid, 'workouts')), {
      type: w.type,
      minutes: w.minutes,
      intensity: w.intensity,
      date: daysAgo(w.ago),
      kcal: workoutKcal(w.type, w.minutes, w.intensity, weightKg),
      createdAt: serverTimestamp(),
    });
    activities.push({ type: 'workout_logged', meta: { minutes: w.minutes }, at: at(daysAgo(w.ago), 18) });
  }

  // A weigh-in every other day for a month: about 64.4 kg down to 63.
  for (let ago = 30; ago >= 0; ago -= 2) {
    const iso = daysAgo(ago);
    const kg = Math.round((weightKg + 1.4 * (ago / 30) + (((ago * 7) % 5) - 2) * 0.1) * 10) / 10;
    batch.set(doc(db, 'users', uid, 'weights', iso), { date: iso, kg, createdAt: serverTimestamp() });
  }

  for (const groupId of ['urun-ekibi', 'kuzey-yazilim', 'kosu-kulubu']) {
    batch.set(doc(db, 'users', uid, 'groups', groupId), { groupId, joinedAt: serverTimestamp() });
  }
  await batch.commit();

  // Public streak and last change, from the closed days seed.ts wrote (none without the server).
  const days = (await getDocs(query(collection(db, 'users', uid, 'days'), orderBy('date', 'asc'), limitToLast(60)))).docs.map((d) => d.data() as DayDoc);
  const last = days[days.length - 1];
  if (last) {
    await updateDoc(doc(db, 'users', uid), {
      scoreDelta: Math.round((last.scoreAfter - last.scoreBefore) * 10) / 10,
      streak: currentStreak(days.map((d) => d.date)),
    });
    // The start survey came before the first closed day; each closed day was a check-in with its streak.
    activities.push({ type: 'survey_done', meta: {}, at: at(daysAgo(1, fromIso(days[0].date)), 21) });
    days.forEach((d, i) => {
      const streak = currentStreak(days.slice(0, i + 1).map((x) => x.date), d.date);
      activities.push({ type: 'checkin_done', meta: { streak }, at: at(d.date, 22) });
    });
  }

  // XP and badges for all of it, the way recordActivity awards them (events are private, the total is public).
  const events = writeBatch(db);
  const earned = new Set<string>();
  let points = 0;
  for (const a of activities) {
    events.set(doc(collection(db, 'users', uid, 'events')), { type: a.type, meta: a.meta, points: POINTS[a.type], at: a.at });
    points += POINTS[a.type];
    for (const b of BADGES) if (b.earnedBy(a)) earned.add(b.id);
  }
  await events.commit();
  await updateDoc(doc(db, 'users', uid), { points: increment(points), ...(earned.size ? { badges: arrayUnion(...earned) } : {}) });
}

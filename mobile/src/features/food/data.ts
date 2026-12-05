import { deleteDoc, doc } from 'firebase/firestore';

import type { MealDoc, WithId } from '@/data/types';
import { db } from '@/lib/firebase';

import { dishName } from './names';

/** Removes one meal for good: users/{uid}/meals/{id}. */
export function deleteMeal(uid: string, id: string): Promise<void> {
  return deleteDoc(doc(db, 'users', uid, 'meals', id));
}

/** When the meal was logged (a pending write counts as now). */
export function mealTime(m: Pick<MealDoc, 'createdAt'>): Date {
  return m.createdAt?.toDate?.() ?? new Date();
}

/** The day's three slots, in order. `addLabel` is what the "+ Ekle" button says to a screen reader. */
export const SLOTS = [
  { id: 'breakfast', label: 'Breakfast', addLabel: 'Add breakfast' },
  { id: 'lunch', label: 'Lunch', addLabel: 'Add lunch' },
  { id: 'dinner', label: 'Dinner', addLabel: 'Add dinner' },
] as const;

export type Slot = (typeof SLOTS)[number];

/** Kahvaltı before 11:00, Öğle from 11:00 to 16:00, Akşam from 16:00. */
export function slotOf(time: Date): Slot['id'] {
  const h = time.getHours();
  return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : 'dinner';
}

export interface Favorite {
  /** The meal's foods, normalized: meals with the same foods share it. */
  key: string;
  /** The latest meal with these foods: what a tap saves again. */
  meal: WithId<MealDoc>;
  count: number;
}

/** Meals grouped by their foods, the most frequent first (ties: the most recent), up to `max`. */
export function favoriteMeals(meals: readonly WithId<MealDoc>[], max = 4): Favorite[] {
  const groups = new Map<string, Favorite & { at: number }>();
  for (const meal of meals) {
    if (!meal.items?.length) continue;
    const key = meal.items
      .map((i) => dishName(i.name).toLocaleLowerCase('en'))
      .sort()
      .join('|');
    const at = mealTime(meal).getTime();
    const seen = groups.get(key);
    if (!seen) groups.set(key, { key, meal, count: 1, at });
    else groups.set(key, at >= seen.at ? { key, meal, count: seen.count + 1, at } : { ...seen, count: seen.count + 1 });
  }
  return [...groups.values()]
    .sort((a, b) => b.count - a.count || b.at - a.at)
    .slice(0, max)
    .map(({ key, meal, count }) => ({ key, meal, count }));
}

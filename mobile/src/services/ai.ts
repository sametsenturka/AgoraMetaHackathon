import type { MealItem, NutritionTotals } from '@/data/types';

import { apiPost, SERVER_URL } from './api';

/**
 * The meal photo estimate. With EXPO_PUBLIC_AI_URL set, the server (server/app/api/meal-estimate)
 * recognizes the foods and takes the nutrition from its food table; the model's API key stays there.
 * Without it, a fixed sample estimate keeps the Öğün screen usable offline.
 */

export interface MealPhoto {
  /** JPEG bytes, base64, already resized by services/media.ts (under ~300 KB). */
  base64: string;
  mimeType: 'image/jpeg';
}

/**
 * One food of an estimate. The server adds the food id, the portion and full nutrition to each
 * item (server/lib/foods/meal.ts), which lets the app rescale a portion (services/portions.ts).
 */
export type EstimatedItem = MealItem &
  Partial<{
    foodId: string;
    amount: number;
    unit: string;
    grams: number;
    confidence: 'low' | 'medium' | 'high';
    freeSugar: number;
    satFat: number;
    fiber: number;
    salt: number;
    fruitVegPortions: number;
  }>;

export interface MealEstimate {
  items: EstimatedItem[];
  totalKcal: number;
  confidence: 'low' | 'medium' | 'high';
  /** Model id, or "mock". */
  model: string;
  note?: string;
  /** Full nutrition from the server's food table; the day score uses it. Absent in the mock. */
  totals?: NutritionTotals;
}

const SAMPLE_MEALS: MealItem[][] = [
  [
    { name: 'Chicken wrap', kcal: 520, protein: 32, carbs: 48, fat: 21 },
    { name: 'Ayran (yogurt drink), 250 ml', kcal: 95, protein: 5, carbs: 7, fat: 5 },
  ],
  [
    { name: 'Latte, 350 ml', kcal: 190, protein: 10, carbs: 18, fat: 7 },
    { name: 'Simit', kcal: 280, protein: 9, carbs: 52, fat: 4 },
  ],
  [
    { name: 'Lentil soup', kcal: 230, protein: 12, carbs: 34, fat: 5 },
    { name: 'Bread, 2 slices', kcal: 160, protein: 6, carbs: 30, fat: 2 },
  ],
];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function mockEstimate(photo: MealPhoto): Promise<MealEstimate> {
  await wait(900);
  const items = SAMPLE_MEALS[photo.base64.length % SAMPLE_MEALS.length];
  return {
    items,
    totalKcal: items.reduce((s, i) => s + i.kcal, 0),
    confidence: 'low',
    model: 'mock',
    note: 'Sample estimate: the server is not connected.',
  };
}

export const estimateMeal = (photo: MealPhoto): Promise<MealEstimate> =>
  SERVER_URL ? apiPost<MealEstimate>('/meal-estimate', { image: photo.base64, mimeType: photo.mimeType }) : mockEstimate(photo);

/**
 * A typed meal ("öğlen mercimek çorbası ve 2 dilim ekmek") → the same estimate, from server/app/api/meal-text.
 * There is no offline sample here, unlike photos: foods unrelated to what was typed would read as an answer.
 */
export const estimateMealText = (text: string): Promise<MealEstimate> => apiPost<MealEstimate>('/meal-text', { text });

export const aiMode: 'remote' | 'mock' = SERVER_URL ? 'remote' : 'mock';

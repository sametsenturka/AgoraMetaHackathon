import type { NutritionTotals } from '@/data/types';

import type { EstimatedItem } from './ai';

/**
 * Portion edits on a meal estimate. Server items carry their portion (amount + unit) and full
 * nutrition, all linear in the amount, so changing a portion rescales every value. Items without a
 * portion (the offline sample, hand-added foods) keep their values.
 */

/** Unit ids from server/lib/foods/data.ts → English. */
export const UNIT_LABELS: Record<string, string> = {
  porsiyon: 'serving',
  kase: 'bowl',
  adet: 'piece',
  dilim: 'slice',
  bardak: 'glass',
  kutu: 'can',
  sise: 'bottle',
  fincan: 'cup',
  paket: 'pack',
  yemek_kasigi: 'tbsp',
  tatli_kasigi: 'tsp',
  avuc: 'handful',
  gram: 'g',
};

const NUTRIENT_KEYS = ['kcal', 'protein', 'carbs', 'freeSugar', 'fat', 'satFat', 'fiber', 'salt', 'fruitVegPortions'] as const;

/** True when the item can be rescaled. */
export const hasPortion = (i: EstimatedItem) => typeof i.amount === 'number' && i.amount > 0 && typeof i.unit === 'string';

/** "Mercimek çorbası, 1 kase" → "Mercimek çorbası" (the portion is shown by the stepper). */
export function foodName(i: EstimatedItem): string {
  // The server names an item "<food>, <amount> <unit>"; the amount may have a decimal comma ("0,5 kase").
  return hasPortion(i) ? i.name.replace(/,\s*\d+(?:[.,]\d+)?\s*[^,]*$/, '') : i.name;
}

/** "1 kase", "0,5 porsiyon", "150 g". */
export function portionLabel(i: EstimatedItem): string {
  if (!hasPortion(i)) return '';
  const amount = i.amount as number;
  const unit = UNIT_LABELS[i.unit as string] ?? (i.unit as string);
  return unit === 'g' ? `${Math.round(amount)} g` : `${String(amount).replace('.', ',')} ${unit}`;
}

/** The next portion up or down: half units (min 0.5, max 10), or 25 g steps (min 25, max 1500). */
export function stepAmount(i: EstimatedItem, dir: 1 | -1): number | null {
  if (!hasPortion(i)) return null;
  const amount = i.amount as number;
  const grams = i.unit === 'gram';
  const step = grams ? 25 : 0.5;
  const next = Math.round((amount + dir * step) / step) * step;
  const [lo, hi] = grams ? [25, 1500] : [0.5, 10];
  return next < lo || next > hi ? null : next;
}

const round = (n: number, key: string) => (key === 'kcal' ? Math.round(n) : key === 'salt' ? Math.round(n * 100) / 100 : Math.round(n * 10) / 10);

/** The item at a new amount, every value scaled. */
export function scaleItem(i: EstimatedItem, amount: number): EstimatedItem {
  if (!hasPortion(i)) return i;
  const f = amount / (i.amount as number);
  const out: EstimatedItem = { ...i, amount };
  for (const k of NUTRIENT_KEYS) {
    const v = i[k];
    if (typeof v === 'number') out[k] = round(v * f, k);
  }
  if (typeof i.grams === 'number') out.grams = Math.round(i.grams * f);
  const label = portionLabel(out);
  if (label) out.name = `${foodName(i)}, ${label}`;
  return out;
}

/** Full nutrition of the items, or null when any item lacks it (then the day score skips the meal). */
export function totalsOf(items: readonly EstimatedItem[]): NutritionTotals | null {
  if (items.length === 0) return null;
  const full = items.every((i) => NUTRIENT_KEYS.every((k) => typeof i[k] === 'number'));
  if (!full) return null;
  const t = {} as NutritionTotals;
  for (const k of NUTRIENT_KEYS) t[k] = round(items.reduce((s, i) => s + (i[k] as number), 0), k);
  return t;
}

/** Protein, carbs and fat of a list of meal items, in grams. */
export function macros(items: readonly { protein: number; carbs: number; fat: number }[]) {
  return {
    protein: Math.round(items.reduce((s, i) => s + (i.protein || 0), 0)),
    carbs: Math.round(items.reduce((s, i) => s + (i.carbs || 0), 0)),
    fat: Math.round(items.reduce((s, i) => s + (i.fat || 0), 0)),
  };
}

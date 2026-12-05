import { z } from "zod";
import { FOOD_BY_ID, NUTRIENTS, UNITS, type Food, type Nutrients, type UnitId } from "./data.ts";

export const CONFIDENCE = ["low", "medium", "high"] as const;
export type Confidence = (typeof CONFIDENCE)[number];

/** What the vision model returns: names and portions only, never nutrition values. */
export const MealModelSchema = z.object({
  items: z
    .array(
      z.object({
        foodId: z.string().nullable().describe("An id from the list; null when the list has no match"),
        name: z.string().describe("Short English name"),
        unit: z.string().describe("One of this food's units from the list, or gram"),
        amount: z.number().describe("Number of units (e.g. 0.5, 1, 2) or grams"),
        confidence: z.enum(CONFIDENCE).describe("How sure you are about the food and the portion"),
      }),
    )
    .describe("Every food and drink seen in the photo; an empty list if none"),
});
export type MealModelOutput = z.infer<typeof MealModelSchema>;

type Totals = Nutrients & { fruitVegPortions: number };

/** One line of the estimate. The first five fields are the app's MealItem; the rest feed the day score. */
export interface EstimatedItem extends Totals {
  name: string;
  foodId: string;
  amount: number;
  unit: UnitId;
  grams: number;
  confidence: Confidence;
}

/** Response of POST /api/meal-estimate; matches the app's MealEstimate and adds `totals`. */
export interface MealEstimate {
  items: EstimatedItem[];
  totalKcal: number;
  confidence: Confidence;
  model: string;
  note?: string;
  /** Sum of the items: what the day score counts once the user confirms the meal. */
  totals: Totals;
}

const MAX_ITEMS = 12;
const FRUIT_VEG_PORTION_G = 80;
const RANK: Record<Confidence, number> = { low: 0, medium: 1, high: 2 };

const ascii = (s: string) =>
  s
    .trim()
    .toLocaleLowerCase("tr")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/\s+/g, "_");

/** Unit ids (Turkish words) and their English labels and plurals, plus the usual ways a model writes grams. */
const UNIT_ALIASES = new Map<string, UnitId>([
  ...(Object.keys(UNITS) as UnitId[]).map((id) => [id, id] as const),
  ...(Object.entries(UNITS) as [UnitId, string][]).map(([id, label]) => [ascii(label), id] as const),
  ...(Object.entries(UNITS) as [UnitId, string][]).map(([id, label]) => [ascii(label) + "s", id] as const),
  ["glasses", "bardak"],
  ["tablespoon", "yemek_kasigi"],
  ["teaspoon", "tatli_kasigi"],
  ["gr", "gram"],
  ["ml", "gram"],
]);

export function toUnitId(unit: string): UnitId | undefined {
  return UNIT_ALIASES.get(ascii(unit));
}

const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

/** Amount kept inside sensible bounds: 5–1500 g, or 0.25–10 units in quarter steps. */
export function clampAmount(unit: UnitId, amount: number): number {
  if (unit === "gram") return Math.round(Math.min(1500, Math.max(5, amount)));
  return Math.round(Math.min(10, Math.max(0.25, amount)) * 4) / 4;
}

/** Nutrition of `amount` units of a food, from the table. */
export function nutritionFor(food: Food, unit: UnitId, amount: number): { grams: number } & Totals {
  const perUnit = unit === "gram" ? 1 : food.units.find(([u]) => u === unit)?.[1];
  if (perUnit === undefined) throw new Error(`${food.id} has no unit ${unit}`);
  const grams = perUnit * amount;
  const out = { grams: Math.round(grams) } as { grams: number } & Totals;
  for (const n of NUTRIENTS) out[n] = round((food.per100[n] * grams) / 100, n === "kcal" ? 0 : n === "salt" ? 2 : 1);
  out.fruitVegPortions = round((grams * food.fruitVegShare) / FRUIT_VEG_PORTION_G, 1);
  return out;
}

const plural = (word: string, amount: number) =>
  amount === 1 || word === "tbsp" || word === "tsp" ? word : word.endsWith("s") ? `${word}es` : `${word}s`;
const formatAmount = (amount: number, unit: UnitId) =>
  unit === "gram" ? `${amount} g` : `${amount} ${plural(UNITS[unit], amount)}`;

/** Turns the model's picks into an estimate with values from the table. `source` only words the empty-meal note. */
export function buildMealEstimate(raw: MealModelOutput, model: string, source: "photo" | "text" = "photo"): MealEstimate {
  const items: EstimatedItem[] = [];
  const unknown: string[] = [];
  let adjusted = false;

  for (const pick of raw.items.slice(0, MAX_ITEMS)) {
    const food = pick.foodId ? FOOD_BY_ID.get(pick.foodId.trim()) : undefined;
    if (!food) {
      const name = pick.name.trim().slice(0, 40);
      if (name) unknown.push(name);
      continue;
    }
    let unit = toUnitId(pick.unit);
    let amount = pick.amount;
    let confidence = pick.confidence;
    if (!unit || (unit !== "gram" && !food.units.some(([u]) => u === unit))) {
      // The amount was counted in a unit this food does not have: fall back to one default portion.
      unit = food.units[0][0];
      amount = 1;
      confidence = "low";
      adjusted = true;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      amount = unit === "gram" ? food.units[0][1] : 1;
      confidence = "low";
      adjusted = true;
    }
    const clamped = clampAmount(unit, amount);
    if (clamped !== amount) adjusted = true;
    items.push({ name: `${food.name}, ${formatAmount(clamped, unit)}`, foodId: food.id, amount: clamped, unit, confidence, ...nutritionFor(food, unit, clamped) });
  }

  const totals = {} as Totals;
  for (const n of [...NUTRIENTS, "fruitVegPortions"] as const) {
    totals[n] = round(items.reduce((sum, i) => sum + i[n], 0), n === "kcal" ? 0 : n === "salt" ? 2 : 1);
  }

  const notes: string[] = [];
  if (items.length === 0 && unknown.length === 0)
    notes.push(source === "photo" ? "No food or drink found in the photo." : "No food or drink found in what you wrote.");
  if (unknown.length > 0) notes.push(`Not in the list: ${unknown.join(", ")}. You can add them by hand.`);
  if (adjusted) notes.push("Some portions were changed to the default measure; check them before confirming.");

  const lowest = items.reduce<Confidence>((low, i) => (RANK[i.confidence] < RANK[low] ? i.confidence : low), "high");
  const confidence: Confidence = items.length === 0 || unknown.length > 0 ? "low" : lowest;

  return {
    items,
    totalKcal: totals.kcal,
    confidence,
    model,
    ...(notes.length > 0 ? { note: notes.join(" ") } : {}),
    totals,
  };
}

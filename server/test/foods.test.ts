import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { z } from "zod";
import { FOOD_BY_ID, FOODS, NUTRIENTS, UNITS } from "../lib/foods/data.ts";
import { buildMealEstimate, clampAmount, MealModelSchema, toUnitId, type MealModelOutput } from "../lib/foods/meal.ts";
import { LogModelSchema } from "../lib/log/normalize.ts";

type Pick = MealModelOutput["items"][number];
const pick = (foodId: string | null, unit: string, amount: number, confidence: Pick["confidence"] = "high", name = "x"): Pick => ({
  foodId,
  name,
  unit,
  amount,
  confidence,
});

describe("food table", () => {
  test("ids are unique and every unit exists", () => {
    assert.equal(FOOD_BY_ID.size, FOODS.length);
    for (const food of FOODS) {
      assert.match(food.id, /^[a-z_]+$/);
      assert.ok(food.units.length > 0, food.id);
      for (const [unit, grams] of food.units) {
        // The table is typed, but a hand-edited unit could still slip in as "gram" via a cast.
        assert.ok(unit in UNITS && (unit as string) !== "gram", `${food.id}: ${unit}`);
        assert.ok(grams > 0, `${food.id}: ${unit}`);
      }
    }
  });

  test("values are consistent: Atwater energy, fat and sugar parts", () => {
    for (const food of FOODS) {
      const v = food.per100;
      for (const n of NUTRIENTS) assert.ok(v[n] >= 0, `${food.id}.${n}`);
      assert.ok(v.satFat <= v.fat, `${food.id}: saturated fat above total fat`);
      assert.ok(v.freeSugar <= v.carbs, `${food.id}: free sugar above carbohydrate`);
      assert.ok(v.fiber <= v.carbs, `${food.id}: fiber above carbohydrate`);
      assert.ok(food.fruitVegShare >= 0 && food.fruitVegShare <= 1, food.id);
      if (food.alcohol) continue;
      const atwater = 4 * v.protein + 4 * v.carbs + 9 * v.fat;
      assert.ok(Math.abs(atwater - v.kcal) <= Math.max(15, 0.15 * v.kcal), `${food.id}: ${v.kcal} kcal, macros give ${atwater.toFixed(0)}`);
    }
  });

  test("model schemas suit strict structured output: every field required, no numeric bounds", () => {
    for (const schema of [MealModelSchema, LogModelSchema]) {
      const text = JSON.stringify(z.toJSONSchema(schema));
      assert.ok(!/"(minimum|maximum|exclusiveMinimum|exclusiveMaximum)"/.test(text), text);
    }
    const log = z.toJSONSchema(LogModelSchema) as { properties: object; required: string[] };
    assert.deepEqual([...log.required].sort(), Object.keys(log.properties).sort());
  });
});

describe("meal estimate", () => {
  test("values come from the table and add up", () => {
    const e = buildMealEstimate(
      {
        items: [
          pick("mercimek_corbasi", "kase", 1),
          pick("beyaz_ekmek", "dilim", 2, "medium"),
          pick("coban_salata", "porsiyon", 1),
        ],
      },
      "test-model",
    );
    assert.deepEqual(
      e.items.map((i) => [i.name, i.grams, i.kcal]),
      [
        ["Lentil soup, 1 bowl", 250, 188],
        ["White bread, 2 slices", 60, 159],
        ["Shepherd salad, 1 serving", 200, 100],
      ],
    );
    assert.equal(e.totalKcal, 447);
    assert.equal(e.totals.kcal, 447);
    assert.equal(e.totals.salt, 3.02);
    assert.equal(e.totals.fruitVegPortions, 2.7);
    assert.equal(e.confidence, "medium");
    assert.equal(e.model, "test-model");
    assert.equal(e.note, undefined);
  });

  test("items carry the fields the app's MealItem expects", () => {
    const [item] = buildMealEstimate({ items: [pick("simit", "adet", 1)] }, "m").items;
    for (const key of ["name", "kcal", "protein", "carbs", "fat"] as const) assert.ok(key in item, key);
    assert.equal(typeof item.name, "string");
  });

  test("grams, ml and Turkish unit labels are understood", () => {
    const e = buildMealEstimate(
      { items: [pick("pirinc_pilavi", "gram", 150), pick("ayran", "ml", 300), pick("ayran", "şişe", 1), pick("bal", "Tatlı kaşığı", 2)] },
      "m",
    );
    assert.deepEqual(
      e.items.map((i) => [i.name, i.kcal]),
      [
        ["Rice pilaf, 150 g", 255],
        ["Ayran (yogurt drink), 300 g", 111],
        ["Ayran (yogurt drink), 1 bottle", 111],
        ["Honey, 2 tsp", 43],
      ],
    );
    assert.equal(toUnitId("YEMEK KAŞIĞI"), "yemek_kasigi");
    assert.equal(toUnitId("litre"), undefined);
  });

  test("a unit the food does not have falls back to one default portion", () => {
    const e = buildMealEstimate({ items: [pick("ayran", "dilim", 3)] }, "m");
    assert.deepEqual([e.items[0].unit, e.items[0].amount, e.items[0].kcal, e.items[0].confidence], ["bardak", 1, 74, "low"]);
    assert.match(e.note ?? "", /default measure/);
    assert.equal(e.confidence, "low");
  });

  test("foods outside the table are listed for manual entry", () => {
    const e = buildMealEstimate({ items: [pick(null, "porsiyon", 1, "high", "Suşi"), pick("sushi_roll", "adet", 6, "high", "Maki"), pick("cay", "bardak", 1)] }, "m");
    assert.equal(e.items.length, 1);
    assert.equal(e.note, "Not in the list: Suşi, Maki. You can add them by hand.");
    assert.equal(e.confidence, "low");
  });

  test("an empty photo says so", () => {
    const e = buildMealEstimate({ items: [] }, "m");
    assert.deepEqual([e.items.length, e.totalKcal, e.confidence, e.note], [0, 0, "low", "No food or drink found in the photo."]);
  });

  test("amounts are kept in bounds", () => {
    assert.equal(clampAmount("kase", 50), 10);
    assert.equal(clampAmount("kase", 0.1), 0.25);
    assert.equal(clampAmount("kase", 1.3), 1.25);
    assert.equal(clampAmount("gram", 5000), 1500);
    const e = buildMealEstimate({ items: [pick("simit", "adet", -2)] }, "m");
    assert.deepEqual([e.items[0].amount, e.items[0].confidence], [1, "low"]);
  });
});

/**
 * Food table for the meal camera. The model only names the food and the portion; every number
 * comes from here, so the same plate always gives the same values.
 *
 * - Values are per 100 g (drinks per 100 ml): approximate typical values for home-style Turkish
 *   dishes (names in English). Check them against TürKomp before launch.
 * - `carbs` is total carbohydrate including fiber.
 * - `freeSugar` follows the WHO definition: added sugar plus the sugar in honey, syrups and fruit
 *   juice, not the sugar in whole fruit, vegetables or milk.
 * - `fruitVegShare` is the share of the weight that is fruit or vegetables. Potatoes, pulses and
 *   juice do not count. 80 g makes one portion.
 */

export const UNITS = {
  porsiyon: "serving",
  kase: "bowl",
  adet: "piece",
  dilim: "slice",
  bardak: "glass",
  kutu: "can",
  sise: "bottle",
  fincan: "cup",
  paket: "pack",
  yemek_kasigi: "tbsp",
  tatli_kasigi: "tsp",
  avuc: "handful",
  gram: "g",
} as const;
export type UnitId = keyof typeof UNITS;
export type PortionUnit = Exclude<UnitId, "gram">;

export const NUTRIENTS = ["kcal", "protein", "carbs", "freeSugar", "fat", "satFat", "fiber", "salt"] as const;
export type Nutrient = (typeof NUTRIENTS)[number];
export type Nutrients = Record<Nutrient, number>;

export interface Food {
  id: string;
  name: string;
  /** Grams (or ml) in one unit; the first one is the default. */
  units: [PortionUnit, number][];
  per100: Nutrients;
  fruitVegShare: number;
  /** Energy includes alcohol (7 kcal/g), so it is not the sum of the macros. */
  alcohol?: boolean;
}

type Row = [kcal: number, protein: number, carbs: number, freeSugar: number, fat: number, satFat: number, fiber: number, salt: number];

function f(id: string, name: string, units: [PortionUnit, number][], v: Row, fruitVegShare = 0, alcohol = false): Food {
  const [kcal, protein, carbs, freeSugar, fat, satFat, fiber, salt] = v;
  return { id, name, units, per100: { kcal, protein, carbs, freeSugar, fat, satFat, fiber, salt }, fruitVegShare, ...(alcohol ? { alcohol } : {}) };
}

//                                                                kcal  prot carbs fSug  fat   sFat  fib  salt
export const FOODS: Food[] = [
  // Breakfast and bakery
  f("simit", "Simit (sesame bagel)", [["adet", 110]],                              [330, 10, 58, 4, 5.5, 1, 3, 1.2]),
  f("beyaz_peynir", "White cheese (feta)", [["dilim", 30], ["porsiyon", 60]], [270, 17, 1.5, 0, 21, 14, 0, 3]),
  f("kasar", "Kashar cheese", [["dilim", 20], ["porsiyon", 40]],     [360, 26, 1.5, 0, 28, 18, 0, 1.8]),
  f("zeytin", "Olives", [["adet", 4], ["porsiyon", 40]],             [160, 1, 4, 0, 16, 2.2, 3, 3.5]),
  f("yumurta_haslanmis", "Boiled egg", [["adet", 50]],        [155, 12.6, 1.1, 0, 10.6, 3.3, 0, 0.3]),
  f("yumurta_sahanda", "Fried egg / omelette", [["adet", 55], ["porsiyon", 120]], [196, 13.6, 0.8, 0, 15, 4.3, 0, 0.6]),
  f("menemen", "Menemen (eggs with tomato)", [["porsiyon", 250]],                       [110, 5.5, 4.5, 0, 8, 2, 1.2, 0.8], 0.5),
  f("sucuk", "Sucuk (spicy sausage)", [["dilim", 10], ["porsiyon", 50]],             [450, 20, 2, 0, 40, 15, 0, 4]),
  f("bal", "Honey", [["tatli_kasigi", 7], ["yemek_kasigi", 21]],       [304, 0.3, 82, 82, 0, 0, 0.2, 0]),
  f("recel", "Jam", [["tatli_kasigi", 8], ["yemek_kasigi", 20]],   [250, 0.4, 63, 50, 0.1, 0, 1, 0.05]),
  f("tereyagi", "Butter", [["tatli_kasigi", 5], ["yemek_kasigi", 14]], [717, 0.9, 0.1, 0, 81, 51, 0, 0.1]),
  f("beyaz_ekmek", "White bread", [["dilim", 30], ["adet", 250]],    [265, 9, 49, 1, 3.2, 0.7, 2.7, 1.2]),
  f("tam_bugday_ekmek", "Whole wheat bread", [["dilim", 30]],        [247, 13, 41, 2, 3.4, 0.7, 7, 1.1]),
  f("pogaca", "Pogaca / acma (savory pastry)", [["adet", 80]],                       [380, 8, 42, 3, 20, 8, 1.5, 1.2]),
  f("borek", "Borek (filo pie)", [["dilim", 120], ["porsiyon", 180]],           [280, 9, 25, 0.5, 16, 7, 1, 1.1]),
  f("gozleme", "Gozleme (stuffed flatbread)", [["adet", 250]],                           [240, 9, 30, 0, 9, 4, 2, 1.1], 0.1),
  f("tost", "Cheese toastie", [["adet", 150]],                         [290, 13, 30, 1, 13, 7, 1.5, 1.4]),

  // Soups and main dishes
  f("mercimek_corbasi", "Lentil soup", [["kase", 250]],         [75, 4, 11, 0, 2, 0.5, 2, 0.6], 0.1),
  f("ezogelin_corbasi", "Ezogelin soup (red lentil and bulgur)", [["kase", 250]],         [70, 3.5, 11, 0, 1.8, 0.5, 2, 0.7], 0.1),
  f("domates_corbasi", "Tomato soup", [["kase", 250]],           [55, 1.5, 7, 1, 2.5, 1, 1, 0.7], 0.5),
  f("kuru_fasulye", "White bean stew", [["porsiyon", 250], ["kase", 250]], [130, 6.5, 15, 0, 5, 1.5, 5, 0.7], 0.1),
  f("nohut_yemegi", "Chickpea stew", [["porsiyon", 250]],             [140, 6.5, 17, 0, 5.5, 1.5, 5, 0.7], 0.1),
  f("pirinc_pilavi", "Rice pilaf", [["porsiyon", 180], ["yemek_kasigi", 25]], [170, 3, 30, 0, 4.5, 2, 0.4, 0.5]),
  f("bulgur_pilavi", "Bulgur pilaf", [["porsiyon", 180], ["yemek_kasigi", 25]], [140, 3.5, 23, 0, 4, 1, 4, 0.6], 0.1),
  f("makarna", "Pasta", [["porsiyon", 200]],                       [160, 5.8, 31, 0, 1.5, 0.3, 1.8, 0.4]),
  f("karniyarik", "Karniyarik (stuffed eggplant)", [["porsiyon", 250]],                 [130, 5, 6, 0, 10, 3, 2.5, 0.8], 0.6),
  f("taze_fasulye", "Green beans in olive oil", [["porsiyon", 200]], [80, 1.8, 7, 0.5, 5, 0.7, 2.8, 0.6], 0.85),
  f("ispanak", "Spinach dish", [["porsiyon", 200]],                [60, 2.5, 4, 0, 4, 0.7, 2.2, 0.6], 0.8),
  f("yaprak_sarma", "Stuffed vine leaves", [["adet", 25], ["porsiyon", 150]], [170, 2.5, 20, 1, 9, 1.3, 2.5, 0.9], 0.15),
  f("manti", "Manti (Turkish dumplings)", [["porsiyon", 300]],                           [190, 8, 22, 0, 8, 4, 1, 0.8]),
  f("kofte", "Grilled meatballs", [["adet", 30], ["porsiyon", 150]],      [250, 18, 6, 0, 17, 7, 0.5, 1.2]),
  f("tavuk_gogsu", "Grilled chicken breast", [["porsiyon", 150]],        [165, 31, 0, 0, 3.6, 1, 0, 0.5]),
  f("tavuk_durum", "Chicken wrap", [["adet", 300]],                   [220, 13, 22, 1, 9, 2.5, 1.5, 1.3], 0.1),
  f("doner_ekmek", "Doner sandwich", [["adet", 300]],             [250, 13, 25, 1, 11, 4, 1.5, 1.4], 0.05),
  f("lahmacun", "Lahmacun (Turkish flatbread pizza)", [["adet", 150]],                         [230, 10, 30, 1, 7.5, 2.5, 2, 1.2], 0.1),
  f("pide", "Pide (Turkish flatbread)", [["adet", 350], ["dilim", 80]],                  [260, 12, 30, 0.5, 10, 4.5, 1.5, 1.2]),
  f("iskender", "Iskender kebab", [["porsiyon", 350]],                     [200, 12, 12, 1, 12, 6, 0.8, 1.1], 0.05),
  f("balik_izgara", "Grilled fish", [["porsiyon", 200]],             [170, 22, 0, 0, 9, 2, 0, 0.4]),
  f("hamburger", "Hamburger", [["adet", 220]],                       [250, 13, 25, 4, 11, 4, 1.5, 1.2], 0.05),
  f("pizza", "Pizza", [["dilim", 110]],                              [266, 11, 33, 2, 10, 4.5, 2.3, 1.5]),
  f("patates_kizartmasi", "French fries", [["porsiyon", 120]], [312, 3.4, 41, 0, 15, 2.3, 3.8, 0.5]),
  f("patates", "Boiled / baked potato", [["porsiyon", 150], ["adet", 170]], [87, 1.9, 20, 0, 0.1, 0, 1.8, 0.2]),

  // Salads and sides
  f("coban_salata", "Shepherd salad", [["porsiyon", 200], ["kase", 200]], [50, 1, 4, 0, 3.5, 0.5, 1.5, 0.4], 0.95),
  f("yesil_salata", "Green salad", [["porsiyon", 150], ["kase", 150]], [35, 1.2, 3.5, 0, 2, 0.3, 1.8, 0.3], 0.95),
  f("kisir", "Kisir (bulgur salad)", [["porsiyon", 150]],                           [150, 3.5, 22, 0, 5.5, 0.8, 4, 0.8], 0.25),
  f("cacik", "Cacik (yogurt with cucumber)", [["kase", 200]],                               [50, 3, 4, 0, 2.5, 1.5, 0.3, 0.4], 0.25),
  f("yogurt", "Yogurt", [["kase", 200], ["yemek_kasigi", 20]],       [61, 3.5, 4.7, 0, 3.3, 2.1, 0, 0.12]),
  f("ayran", "Ayran (yogurt drink)", [["bardak", 200], ["sise", 300]],              [37, 1.8, 2.6, 0, 1.9, 1.2, 0, 0.5]),
  f("sut", "Milk", [["bardak", 200]],                                 [46, 3.3, 4.8, 0, 1.5, 1, 0, 0.1]),

  // Fruit, vegetables and nuts (edible part)
  f("elma", "Apple", [["adet", 180]],                                 [52, 0.3, 14, 0, 0.2, 0, 2.4, 0], 1),
  f("muz", "Banana", [["adet", 120]],                                   [89, 1.1, 23, 0, 0.3, 0.1, 2.6, 0], 1),
  f("portakal", "Orange", [["adet", 150]],                         [47, 0.9, 12, 0, 0.1, 0, 2.4, 0], 1),
  f("mandalina", "Tangerine", [["adet", 75]],                        [53, 0.8, 13, 0, 0.3, 0, 1.8, 0], 1),
  f("uzum", "Grapes", [["avuc", 80], ["kase", 150]],                   [69, 0.7, 18, 0, 0.2, 0.1, 0.9, 0], 1),
  f("karpuz", "Watermelon", [["dilim", 300]],                            [30, 0.6, 7.6, 0, 0.2, 0, 0.4, 0], 1),
  f("domates", "Tomato", [["adet", 120]],                           [18, 0.9, 3.9, 0, 0.2, 0, 1.2, 0], 1),
  f("salatalik", "Cucumber", [["adet", 150]],                       [15, 0.7, 3.6, 0, 0.1, 0, 0.5, 0], 1),
  f("kuruyemis", "Raw nuts (hazelnut, walnut, almond)", [["avuc", 30]], [620, 18, 15, 0, 55, 5, 9, 0]),

  // Sweets and snacks
  f("baklava", "Baklava", [["dilim", 40], ["porsiyon", 120]],        [430, 6, 50, 30, 23, 8, 2, 0.3]),
  f("sutlac", "Rice pudding", [["kase", 200]],                             [120, 3.5, 21, 13, 2.5, 1.6, 0.1, 0.1]),
  f("cikolata", "Milk chocolate", [["paket", 40]],                   [535, 7.7, 59, 52, 30, 18.5, 3.4, 0.2]),
  f("biskuvi", "Biscuits", [["adet", 10], ["paket", 80]],             [470, 7, 68, 22, 19, 9, 2.5, 0.8]),
  f("cips", "Potato chips", [["paket", 50]],                        [536, 7, 53, 0.5, 34, 3.5, 4.4, 1.4]),
  f("dondurma", "Ice cream", [["adet", 70], ["porsiyon", 100]],       [207, 3.5, 24, 20, 11, 7, 0.7, 0.2]),

  // Drinks (per 100 ml)
  f("cay", "Tea (unsweetened)", [["bardak", 100]],                      [1, 0, 0.3, 0, 0, 0, 0, 0]),
  f("seker", "Sugar (cube or spoon)", [["adet", 4], ["tatli_kasigi", 5]], [387, 0, 100, 100, 0, 0, 0, 0]),
  f("kahve", "Coffee (black, unsweetened)", [["fincan", 70], ["bardak", 250]], [2, 0.1, 0.3, 0, 0, 0, 0, 0]),
  f("latte", "Latte", [["bardak", 350]],               [54, 3, 4.5, 0, 2.8, 1.8, 0, 0.1]),
  f("kola", "Cola (sugary)", [["kutu", 330], ["sise", 500], ["bardak", 200]], [42, 0, 10.6, 10.6, 0, 0, 0, 0.01]),
  f("kola_sekersiz", "Cola (sugar-free)", [["kutu", 330], ["sise", 500], ["bardak", 200]], [0.3, 0, 0, 0, 0, 0, 0, 0.02]),
  f("meyve_suyu", "Fruit juice", [["kutu", 200], ["bardak", 200]],    [45, 0.3, 11, 10, 0.1, 0, 0.2, 0]),
  f("bira", "Beer", [["sise", 500], ["kutu", 500], ["bardak", 300]], [43, 0.5, 3.6, 0, 0, 0, 0, 0.01], 0, true),
  f("sarap", "Wine", [["bardak", 150]],                             [83, 0.1, 2.6, 0, 0, 0, 0, 0.01], 0, true),
  f("su", "Water", [["bardak", 200], ["sise", 500]],                    [0, 0, 0, 0, 0, 0, 0, 0]),
];

export const FOOD_BY_ID: ReadonlyMap<string, Food> = new Map(FOODS.map((food) => [food.id, food]));

import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeLog, type LogModelOutput } from "../lib/log/normalize.ts";

const empty: LogModelOutput = {
  bedtime: null,
  wakeTime: null,
  sleepHours: null,
  steps: null,
  exerciseMinutes: null,
  waterMl: null,
  cigarettes: null,
  hookahSessions: null,
  alcoholDrinks: null,
};
const Q = {
  sleep: "What time did you go to bed last night and get up?",
  activity: "How many steps did you walk or how many minutes did you exercise today?",
  water: "How much water did you drink today?",
  tobacco: "How many cigarettes did you smoke today?",
  alcohol: "Did you drink any alcohol today?",
};
const smoker = { tracksTobacco: true };
const nonSmoker = { tracksTobacco: false };

test("sleep length from bed and wake times; bedtime in the app's clock convention", () => {
  assert.deepEqual(normalizeLog({ ...empty, bedtime: "23:30", wakeTime: "07:15" }, nonSmoker).entry.sleep, { hours: 7.75, bedtime: 23.5 });
  assert.deepEqual(normalizeLog({ ...empty, bedtime: "00:30", wakeTime: "08:00" }, nonSmoker).entry.sleep, { hours: 7.5, bedtime: 24.5 });
  assert.deepEqual(normalizeLog({ ...empty, bedtime: "1.15", wakeTime: "9.15" }, nonSmoker).entry.sleep, { hours: 8, bedtime: 25.25 });
});

test("hours the user stated win over clock times", () => {
  assert.deepEqual(normalizeLog({ ...empty, sleepHours: 6, bedtime: "23:00", wakeTime: "08:00" }, nonSmoker).entry.sleep, { hours: 6, bedtime: 23 });
});

test("a complete note asks nothing", () => {
  const r = normalizeLog(
    { ...empty, bedtime: "23:00", wakeTime: "07:00", steps: 8500, waterMl: 2000, cigarettes: 0, alcoholDrinks: 0 },
    smoker,
  );
  assert.deepEqual(r.questions, []);
  assert.deepEqual(r.entry, { sleep: { hours: 8, bedtime: 23 }, steps: 8500, waterMl: 2000, cigarettes: 0, alcoholDrinks: 0 });
});

test("missing topics are asked in order; cigarettes only for people who track tobacco", () => {
  assert.deepEqual(normalizeLog(empty, nonSmoker).questions, [Q.sleep, Q.activity, Q.water, Q.alcohol]);
  assert.deepEqual(normalizeLog(empty, smoker).questions, [Q.sleep, Q.activity, Q.water, Q.tobacco, Q.alcohol]);
  assert.ok(!normalizeLog({ ...empty, exerciseMinutes: 40 }, nonSmoker).questions.includes(Q.activity));
  assert.ok(!normalizeLog({ ...empty, hookahSessions: 1 }, smoker).questions.includes(Q.tobacco));
});

test("implausible values are asked again instead of stored", () => {
  const r = normalizeLog({ ...empty, steps: 120000, cigarettes: 200, waterMl: 1500 }, nonSmoker);
  assert.equal(r.entry.steps, undefined);
  assert.equal(r.entry.cigarettes, undefined);
  assert.equal(r.entry.waterMl, 1500);
  assert.ok(r.questions.includes("The step count I understood (120000) is outside the usual range. Could you write the correct value?"));
  assert.ok(r.questions.includes("The cigarette count I understood (200) is outside the usual range. Could you write the correct value?"));
  assert.ok(!r.questions.includes(Q.activity));
  assert.ok(!r.questions.includes(Q.water));
});

test("a sleep span over 16 hours and non-clock times are not stored", () => {
  const long = normalizeLog({ ...empty, bedtime: "20:00", wakeTime: "14:00" }, nonSmoker);
  assert.equal(long.entry.sleep, undefined);
  assert.equal(long.questions[0], "The sleep duration I understood (18) is outside the usual range. Could you write the correct value?");
  const vague = normalizeLog({ ...empty, bedtime: "gece", wakeTime: "25:00" }, nonSmoker);
  assert.equal(vague.entry.sleep, undefined);
  assert.equal(vague.questions[0], Q.sleep);
});

test("rounding: whole cigarettes and steps, half drinks", () => {
  const r = normalizeLog({ ...empty, cigarettes: 2.6, steps: 4321.7, alcoholDrinks: 1.3 }, smoker);
  assert.deepEqual([r.entry.cigarettes, r.entry.steps, r.entry.alcoholDrinks], [3, 4322, 1.5]);
});

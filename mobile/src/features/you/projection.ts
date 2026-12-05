import { watchDayLog } from '@/data/daylog';
import { watchTodayMeals } from '@/data/meals';
import type { DayDoc, HealthSetupDoc, LogEntry, MealDoc, WithId } from '@/data/types';
import { useLive } from '@/data/useLive';
import { currentStreak, dayMonth, daysAgo, fromIso, MONTHS_LONG } from '@/lib/dates';
import { BADGES, STREAK_GOAL } from '@/services/scoring';

import { useHealthSetup, watchDaysSince } from './data';
import { SLEEP_TARGET_H } from './metrics';

/**
 * "What if every day went like today?" The score moves like the server's day close
 * (score = (1 − α) · yesterday + α · day, α = 0.07), so repeating one day for n days gives
 * score_n = S + (D − S)(1 − (1 − α)^n). Today's day score D is the closed day's when today is
 * closed, otherwise an estimate from today's notes and meals with the server's item weights.
 */

export const ALPHA = 0.07;
const WEIGHTS = { nutrition: 250, activity: 250, tobacco: 200, sleep: 200, water: 50, alcohol: 50 } as const;
type Item = keyof typeof WEIGHTS;
const KCAL_PER_KG = 7700;
const STEP_M = 0.72;

export const HORIZONS = [7, 30, 90] as const;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ratio = (v: number, target: number) => (target > 0 ? clamp01(v / target) : 0);

export interface CountedItem {
  key: string;
  label: string;
  detail: string;
  value: string;
  counted: boolean;
}

export interface ProjectionInputs {
  score: number;
  dayScore: number;
  /** True when today's day score comes from a closed day, not an estimate. */
  exact: boolean;
  /** Which day is repeated, in words. */
  basis: string;
  spread: number;
  weightKg: number | null;
  restingHr: number | null;
  steps: number | null;
  kcal: number | null;
  kcalTarget: number | null;
  sleepH: number | null;
  exerciseMin: number | null;
  waterMl: number | null;
  streak: number;
  badgesLeft: number;
  counted: CountedItem[];
}

export interface Projection {
  days: number;
  score: number;
  low: number;
  high: number;
  delta: number;
  weightChange: number | null;
  hrChange: number | null;
  totalSteps: number | null;
  km: number | null;
  route: string | null;
  badges: number;
  /** Score after each day 0..n, for the chart: expected, low and high. */
  path: { expected: number[]; low: number[]; high: number[] };
}

/** Score after n repeats of a day worth `day`, starting from `start`. */
export function scoreAfter(start: number, day: number, n: number): number {
  return start + (day - start) * (1 - Math.pow(1 - ALPHA, n));
}

const ROUTES: [number, string][] = [
  [20, 'across the Bosphorus and back'],
  [60, 'around the Princes’ Islands'],
  [120, 'Istanbul → Izmit'],
  [200, 'Istanbul → Bursa'],
  [380, 'Istanbul → Eskişehir'],
  [520, 'Istanbul → Ankara'],
  [1000, 'Istanbul → Antalya'],
  [Infinity, 'Istanbul → Trabzon'],
];

export function project(input: ProjectionInputs, days: number): Projection {
  const expected: number[] = [];
  const low: number[] = [];
  const high: number[] = [];
  for (let n = 0; n <= days; n++) {
    expected.push(scoreAfter(input.score, input.dayScore, n));
    low.push(scoreAfter(input.score, input.dayScore - input.spread, n));
    high.push(scoreAfter(input.score, input.dayScore + input.spread, n));
  }
  const score = expected[days];
  // The daily gap is capped at ±1000 kcal (about 0.9 kg a week): one heavy day repeated for months is not a real trend.
  const gap = input.kcal !== null && input.kcalTarget !== null ? Math.max(-1000, Math.min(1000, input.kcal - input.kcalTarget)) : null;
  const weightChange = gap !== null && input.weightKg !== null ? (gap * days) / KCAL_PER_KG : null;
  // Resting heart rate drifts down with regular activity: up to −1 bpm a week at or above the step target, capped at −6.
  const activeShare = input.steps !== null ? clamp01(input.steps / 8000) : input.exerciseMin !== null ? clamp01(input.exerciseMin / 30) : null;
  const hrChange = input.restingHr !== null && activeShare !== null ? -Math.min(6, (days / 7) * activeShare * (activeShare >= 0.75 ? 1 : 0.3)) : null;
  const totalSteps = input.steps !== null ? input.steps * days : null;
  const km = totalSteps !== null ? (totalSteps * STEP_M) / 1000 : null;
  const route = km !== null && km >= 5 ? (ROUTES.find(([max]) => km <= max)?.[1] ?? null) : null;
  const streakAfter = input.streak + days;
  const badges = input.badgesLeft > 0 && streakAfter >= STREAK_GOAL ? input.badgesLeft : 0;
  return {
    days,
    score,
    low: Math.min(low[days], high[days]),
    high: Math.max(low[days], high[days]),
    delta: score - input.score,
    weightChange,
    hrChange,
    totalSteps,
    km,
    route,
    badges,
    path: { expected, low, high },
  };
}

/** Today's items as the server would score them, from the chat notes and today's meals. */
function estimateDay(entry: LogEntry, meals: readonly WithId<MealDoc>[], setup: HealthSetupDoc, score: number, last: DayDoc | undefined) {
  const t = setup.targets;
  const kcal = meals.length ? meals.reduce((s, m) => s + (m.totalKcal ?? 0), 0) : null;
  const items: Record<Item, number | null> = {
    nutrition: kcal !== null && meals.length >= 2 ? kcalFraction(kcal, t.kcal) : null,
    activity:
      entry.steps !== undefined || entry.exerciseMinutes !== undefined
        ? Math.max(entry.steps !== undefined ? ratio(entry.steps, t.steps) : 0, entry.exerciseMinutes !== undefined ? ratio(entry.exerciseMinutes, t.exerciseMinutes) : 0)
        : null,
    sleep: entry.sleep ? clamp01(1 - 0.25 * (entry.sleep.hours < 7 ? 7 - entry.sleep.hours : entry.sleep.hours > 9 ? entry.sleep.hours - 9 : 0)) : null,
    water: entry.waterMl !== undefined ? ratio(entry.waterMl, t.waterMl) : null,
    tobacco:
      entry.cigarettes !== undefined || entry.hookahSessions !== undefined
        ? tobaccoFraction((entry.cigarettes ?? 0) + (entry.hookahSessions ?? 0) * 10, setup.tobaccoBaselinePerDay)
        : (last?.items?.tobacco ?? null),
    alcohol: entry.alcoholDrinks !== undefined ? clamp01(1 - ((last?.alcoholDrinks ?? 0) + entry.alcoholDrinks) / 14) : (last?.items?.alcohol ?? null),
  };
  const neutral = clamp01(score / 1000);
  let weighted = 0;
  let sum = 0;
  for (const k of Object.keys(WEIGHTS) as Item[]) {
    weighted += WEIGHTS[k] * (items[k] ?? neutral);
    sum += WEIGHTS[k];
  }
  return { total: (1000 * weighted) / sum, kcal };
}

function kcalFraction(kcal: number, target: number): number {
  const off = Math.abs(kcal - target) / target;
  // Only the calorie part (30%) is known from the meal totals; the rest of nutrition counts as average.
  const kcalPart = off <= 0.1 ? 1 : off >= 0.5 ? 0 : 1 - (off - 0.1) / 0.4;
  return 0.3 * kcalPart + 0.7 * 0.6;
}

function tobaccoFraction(equivalents: number, baseline: number): number {
  if (equivalents <= 0) return 1;
  if (baseline > 0 && equivalents < baseline) return 1 - equivalents / baseline;
  return 0;
}

function sd(xs: readonly number[]): number {
  if (xs.length < 2) return 0;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

/** Everything the projection needs, live. `data` is null until the profile, setup and days are in. */
export function useProjection(uid: string, today: string, score: number | null, ownedBadges: readonly string[], restingHr: number | null, weightKg: number | null) {
  const setup = useHealthSetup(uid);
  const days = useLive(`${uid}|30`, watchDaysSince(uid, 30), []);
  const log = useLive(`${uid}|${today}`, watchDayLog(uid, today), {} as LogEntry);
  const meals = useLive(`${uid}:${today}`, watchTodayMeals(uid), []);
  const loading = setup.loading || days.loading || log.loading || meals.loading;
  if (loading || score === null || !setup.data?.targets) return { loading, data: null as ProjectionInputs | null };

  const s = setup.data;
  const closedToday = days.data.find((d) => d.date === today);
  const past = days.data.filter((d) => d.date < today);
  const last = past[past.length - 1];
  const todayLogged =
    [log.data.steps ?? log.data.exerciseMinutes, log.data.sleep, log.data.waterMl].filter((v) => v !== undefined).length + (meals.data.length >= 2 ? 1 : 0);
  // Early in the day there is too little to repeat: fall back to the last closed day.
  const ref: DayDoc | undefined = closedToday ?? (todayLogged >= 2 ? undefined : last);
  // A closed today already moved the score: project from the score it started at.
  const start = closedToday ? closedToday.scoreBefore : score;
  const est = estimateDay(log.data, meals.data, s, start, last);
  const dayScore = ref ? ref.dayScore : est.total;
  const kcal = ref ? (ref.input?.nutrition && ref.input.nutrition.mealsLogged >= 2 ? ref.input.nutrition.kcal : null) : meals.data.length >= 2 ? est.kcal : null;
  const basis = closedToday ? 'From today’s closed day' : ref ? `Today has little logged yet, so this repeats your last closed day (${dayMonth(ref.date)})` : 'Based only on today’s activity so far';
  const recent = days.data.slice(-14).map((d) => d.dayScore);
  const spread = Math.max(40, sd(recent));
  const entry: LogEntry = ref
    ? {
        sleep: ref.input?.sleep ? { hours: ref.input.sleep.hours } : undefined,
        steps: ref.input?.activity?.steps,
        exerciseMinutes: ref.input?.activity?.exerciseMinutes,
        waterMl: ref.input?.waterMl,
      }
    : log.data;
  const t = s.targets;
  const steps = entry.steps ?? null;
  const sleepH = entry.sleep?.hours ?? null;
  const counted: CountedItem[] = [
    {
      key: 'steps',
      label: 'Steps',
      detail: steps === null ? 'not counted' : steps >= t.steps ? 'at or above your target' : `${Math.round((steps / t.steps) * 100)}% of your target`,
      value: steps === null ? 'not logged' : steps.toLocaleString('en-US'),
      counted: steps !== null,
    },
    {
      key: 'kcal',
      label: 'Calories',
      detail: kcal === null ? 'not counted (needs 2+ meals)' : kcal <= t.kcal ? `${Math.round(t.kcal - kcal)} kcal under target` : `${Math.round(kcal - t.kcal)} kcal over target`,
      value: kcal === null ? 'not enough meals' : `${Math.round(kcal).toLocaleString('en-US')} / ${Math.round(t.kcal).toLocaleString('en-US')} kcal`,
      counted: kcal !== null,
    },
    {
      key: 'sleep',
      label: 'Sleep',
      detail: sleepH === null ? 'not counted' : sleepH >= SLEEP_TARGET_H ? 'target reached' : `${Math.round((SLEEP_TARGET_H - sleepH) * 60)} min short of target`,
      value: sleepH === null ? 'not logged' : `${Math.floor(sleepH)} h ${String(Math.round((sleepH % 1) * 60)).padStart(2, '0')} min`,
      counted: sleepH !== null,
    },
    {
      key: 'exercise',
      label: 'Exercise',
      detail: entry.exerciseMinutes === undefined ? 'not counted' : entry.exerciseMinutes >= t.exerciseMinutes ? 'target reached' : 'below target',
      value: entry.exerciseMinutes === undefined ? 'not logged' : `${entry.exerciseMinutes} min`,
      counted: entry.exerciseMinutes !== undefined,
    },
    {
      key: 'water',
      label: 'Water',
      detail: entry.waterMl === undefined ? 'not counted' : `${Math.round((entry.waterMl / t.waterMl) * 100)}% of your target`,
      value: entry.waterMl === undefined ? 'not logged' : `${(entry.waterMl / 1000).toFixed(1)} L`,
      counted: entry.waterMl !== undefined,
    },
  ];
  const closedDates = days.data.map((d) => d.date);
  const streak = currentStreak(closedDates, today) || currentStreak(closedDates, daysAgo(1, fromIso(today)));
  const streakBadges = BADGES.filter((b) => b.goal !== undefined && !ownedBadges.includes(b.id)).length;
  return {
    loading: false,
    data: {
      score: start,
      dayScore,
      exact: !!ref,
      spread,
      weightKg: weightKg ?? s.body?.weightKg ?? null,
      restingHr,
      steps,
      kcal,
      kcalTarget: kcal !== null ? t.kcal : null,
      basis,
      sleepH,
      exerciseMin: entry.exerciseMinutes ?? null,
      waterMl: entry.waterMl ?? null,
      streak,
      badgesLeft: streakBadges,
      counted,
    } satisfies ProjectionInputs,
  };
}

/** The date n days after `today`, as "January 5". */
export function dateIn(today: string, days: number): string {
  const d = fromIso(today);
  d.setDate(d.getDate() + days);
  return `${MONTHS_LONG[d.getMonth()]} ${d.getDate()}`;
}

import { restingHeartRate } from '@/data/demo';
import { kcalByDay, watchMealsSince } from '@/data/meals';
import { watchNights } from '@/data/nights';
import type { DayDoc, HealthSetupDoc, NightDoc } from '@/data/types';
import { useLive } from '@/data/useLive';
import { watchWeights } from '@/data/weights';
import { daysAgo, fromIso, isoDay } from '@/lib/dates';
import { n0, n1, signed } from '@/lib/format';

import { useHealthSetup, watchDaysSince } from './data';

/**
 * The four "Değişimin" series of the You tab and the trend screen, one { date, value } per day:
 * kalori = logged meals, kilo = weigh-ins, nabız = sample data (no phone or watch link yet),
 * uyku = closed days and the nights log.
 */

export type MetricId = 'kalori' | 'kilo' | 'nabiz' | 'uyku';
export const METRIC_IDS: readonly MetricId[] = ['kalori', 'kilo', 'nabiz', 'uyku'];
export const isMetric = (v: unknown): v is MetricId => typeof v === 'string' && (METRIC_IDS as readonly string[]).includes(v);

export interface MetricInfo {
  /** Label on the trend screen's switch. */
  tab: string;
  /** Card and chart title. */
  title: string;
  unit: string;
  /** Decimals shown. */
  digits: number;
  /** The headline is the latest value (kilo) instead of the 7-day average. */
  latest: boolean;
  /** Sample data, marked "Örnek" wherever it shows. */
  sample: boolean;
}

export const METRIC: Record<MetricId, MetricInfo> = {
  kalori: { tab: 'Calories', title: 'Calories, daily', unit: 'kcal', digits: 0, latest: false, sample: false },
  kilo: { tab: 'Weight', title: 'Weight', unit: 'kg', digits: 1, latest: true, sample: false },
  nabiz: { tab: 'Heart rate', title: 'Resting heart rate', unit: 'bpm', digits: 0, latest: false, sample: true },
  uyku: { tab: 'Sleep', title: 'Sleep', unit: 'h', digits: 1, latest: false, sample: false },
};

/** Hours of sleep a night the app aims for. */
export const SLEEP_TARGET_H = 8;

export interface Point {
  /** yyyy-mm-dd. */
  date: string;
  value: number;
}

const byDate = (a: Point, b: Point) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
const toPoints = (m: Map<string, number>): Point[] => [...m].map(([date, value]) => ({ date, value })).sort(byDate);
const mean = (values: readonly number[]) => values.reduce((s, v) => s + v, 0) / values.length;

/** Sleep hours by date: a closed day's input (what the score used) wins over the nights log. */
function sleepPoints(nights: readonly NightDoc[], days: readonly DayDoc[]): Point[] {
  const hours = new Map<string, number>();
  for (const n of nights) if (Number.isFinite(n.sleepHours)) hours.set(n.date, n.sleepHours);
  for (const d of days) {
    const h = d.input?.sleep?.hours;
    if (typeof h === 'number') hours.set(d.date, h);
  }
  return toPoints(hours);
}

/** Live series of the last `span` days up to `today` (30 on the You tab, 90 on the trend screen). */
export function useMetricSeries(uid: string, span: number, today: string) {
  const key = `${uid}|${span}`;
  const meals = useLive(key, watchMealsSince(uid, span), []);
  const weights = useLive(key, watchWeights(uid, span), []);
  const nights = useLive(uid, watchNights(uid), []);
  const days = useLive(key, watchDaysSince(uid, span), []);
  const setup = useHealthSetup(uid);

  const since = daysAgo(span - 1, fromIso(today));
  const inSpan = (p: Point) => p.date >= since;
  const weighIns = weights.data.map((w) => ({ date: w.date, value: w.kg }));
  const bodyKg = setup.data?.body?.weightKg;
  // Without weigh-ins, the weight given in the health survey is the one measurement there is.
  const kilo =
    weighIns.length > 0 || !bodyKg ? weighIns : [{ date: isoDay(setup.data?.updatedAt?.toDate?.() ?? fromIso(today)), value: bodyKg }];

  const series: Record<MetricId, Point[]> = {
    // Today is still being eaten: its partial total would read as a low day and pull the average down.
    kalori: toPoints(kcalByDay(meals.data)).filter((p) => inSpan(p) && p.date < today),
    kilo,
    nabiz: restingHeartRate(90, fromIso(today))
      .map((r) => ({ date: r.date, value: r.bpm }))
      .filter(inSpan),
    uyku: sleepPoints(nights.data, days.data).filter(inSpan),
  };
  const loading: Record<MetricId, boolean> = {
    kalori: meals.loading,
    kilo: weights.loading || (weighIns.length === 0 && setup.loading),
    nabiz: false,
    uyku: nights.loading || days.loading,
  };
  return {
    series,
    loading,
    error: meals.error ?? weights.error ?? nights.error ?? days.error ?? setup.error,
    /** Closed days in the span, oldest first. */
    days: days.data,
    daysLoading: days.loading,
    setup: setup.data,
    setupLoading: setup.loading,
  };
}

/** Points of the last `days` days up to `today`. */
export function lastDays(points: readonly Point[], days: number, today: string): Point[] {
  const since = daysAgo(days - 1, fromIso(today));
  return points.filter((p) => p.date >= since);
}

/** The big number: kilo's latest weigh-in, for the others the average of the last 7 days. */
export function headline(metric: MetricId, points: readonly Point[], today: string): number | null {
  if (METRIC[metric].latest) return points.length ? points[points.length - 1].value : null;
  const week = lastDays(points, 7, today);
  return week.length ? mean(week.map((p) => p.value)) : null;
}

/** The headline minus the first value of the last 30 days; null without two values in that window. */
export function change30(metric: MetricId, points: readonly Point[], today: string): number | null {
  const month = lastDays(points, 30, today);
  const now = headline(metric, points, today);
  return month.length >= 2 && now !== null ? now - month[0].value : null;
}

export function stats(points: readonly Point[]): { avg: number; min: number; max: number } | null {
  if (!points.length) return null;
  const values = points.map((p) => p.value);
  return { avg: mean(values), min: Math.min(...values), max: Math.max(...values) };
}

/** The daily target drawn on the chart: kalori from the health setup, uyku 8 hours. */
export function target(metric: MetricId, setup: HealthSetupDoc | null): number | null {
  if (metric === 'uyku') return SLEEP_TARGET_H;
  if (metric === 'kalori') return setup?.targets?.kcal ?? null;
  return null;
}

/** "1.875", "78,4". */
export const formatValue = (metric: MetricId, v: number) => (METRIC[metric].digits ? n1(v, METRIC[metric].digits) : n0(v));

/** "−289", "+0,7". */
export const formatChange = (metric: MetricId, v: number) => signed(v, METRIC[metric].digits);

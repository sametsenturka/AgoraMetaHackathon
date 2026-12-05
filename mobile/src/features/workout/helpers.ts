import type { WorkoutDoc } from '@/data/types';
import { workoutLabel } from '@/data/workouts';
import { dayMonth, daysBetween, fromIso, WEEKDAYS } from '@/lib/dates';

/** Workouts a week the Workout tab counts towards: "3 / 4 antrenman bu hafta". */
export const WEEKLY_GOAL = 4;

/** The duration a workout may have, in minutes. */
export const MIN_MINUTES = 1;
export const MAX_MINUTES = 600;

/** Typed minutes as a whole number in range, else null. */
export function parseMinutes(text: string): number | null {
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  return n >= MIN_MINUTES && n <= MAX_MINUTES ? n : null;
}

/** The message under the duration field, or null. An empty field only counts once saving was tried. */
export function minutesProblem(text: string, tried: boolean): string | null {
  if (parseMinutes(text) !== null) return null;
  if (text !== '') return `Duration must be between ${MIN_MINUTES} and ${MAX_MINUTES} minutes.`;
  return tried ? 'Enter the duration in minutes.' : null;
}

/** "Bugün", "Dün", the weekday within the last week, else "5 Ara". */
export function dayLabel(date: string, today: string): string {
  const ago = daysBetween(date, today);
  if (ago === 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  if (ago > 1 && ago < 7) return WEEKDAYS[fromIso(date).getDay()];
  return dayMonth(date);
}

/** Latest day first; on the same day, the one added last first. */
export function newestFirst(a: WorkoutDoc, b: WorkoutDoc): number {
  return b.date.localeCompare(a.date) || (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0);
}

/** Each of `dates` with its total minutes and the kinds of workout done, in the same order. */
export function minutesByDay(workouts: readonly WorkoutDoc[], dates: readonly string[]): { date: string; minutes: number; kinds: string[] }[] {
  return dates.map((date) => {
    const done = workouts.filter((w) => w.date === date);
    return { date, minutes: done.reduce((sum, w) => sum + w.minutes, 0), kinds: [...new Set(done.map((w) => workoutLabel(w.type)))] };
  });
}

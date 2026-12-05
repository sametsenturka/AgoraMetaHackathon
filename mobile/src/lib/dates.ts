/** Calendar helpers. Dates are local yyyy-mm-dd strings, as the Firestore documents use. */

export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Index = Date.getDay() (0 = Sunday). */
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const WEEKDAYS_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date as yyyy-mm-dd (same as isoDate in data/nights.ts). */
export function isoDay(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** yyyy-mm-dd → Date at local noon (safe from DST edges). */
export function fromIso(iso: string): Date {
  return new Date(`${iso}T12:00:00`);
}

/** The date `n` days before `from` (default today), as yyyy-mm-dd. */
export function daysAgo(n: number, from: Date = new Date()): string {
  const d = new Date(from);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return isoDay(d);
}

/** Whole days from `a` to `b` (b − a), both yyyy-mm-dd. */
export function daysBetween(a: string, b: string): number {
  return Math.round((fromIso(b).getTime() - fromIso(a).getTime()) / 86_400_000);
}

/** "Saturday, December 5". */
export function longDate(d: Date = new Date()): string {
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS_LONG[d.getMonth()]} ${d.getDate()}`;
}

/** "November 28, 2026". */
export function fullDate(d: Date): string {
  return `${MONTHS_LONG[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** yyyy-mm-dd → "Dec 5". */
export function dayMonth(iso: string): string {
  const d = fromIso(iso);
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`;
}

/** "08:40". */
export function clock(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Monday to Sunday of the week that contains `d`, as yyyy-mm-dd. */
export function weekDates(d: Date = new Date()): string[] {
  const monday = new Date(d);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return [...Array(7)].map((_, i) => {
    const x = new Date(monday);
    x.setDate(monday.getDate() + i);
    return isoDay(x);
  });
}

/** "November 30 – December 6" for a week from weekDates(). */
export function weekRange(dates: readonly string[]): string {
  const a = fromIso(dates[0]);
  const b = fromIso(dates[dates.length - 1]);
  const right = a.getMonth() === b.getMonth() ? `${b.getDate()}` : `${MONTHS_LONG[b.getMonth()]} ${b.getDate()}`;
  return `${MONTHS_LONG[a.getMonth()]} ${a.getDate()} – ${right}`;
}

/** Days in a row ending today, or ending yesterday while today is still open. */
export function currentStreak(dates: Iterable<string>, today: string = isoDay()): number {
  const set = new Set(dates);
  let cursor = set.has(today) ? today : daysAgo(1, fromIso(today));
  let n = 0;
  while (set.has(cursor)) {
    n++;
    cursor = daysAgo(1, fromIso(cursor));
  }
  return n;
}

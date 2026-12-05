import type { DayDoc, HealthSetupDoc, LogEntry } from '@/data/types';
import { dur, n0, signed, water } from '@/lib/format';

/**
 * The chat's answers about the score, written from the person's own closed days. No model is
 * involved: every sentence comes from numbers the app already has.
 */

const ITEMS = ['nutrition', 'activity', 'sleep', 'water', 'tobacco', 'alcohol'] as const;
type Item = (typeof ITEMS)[number];

const NAME: Record<Item, string> = { nutrition: 'nutrition', activity: 'activity', sleep: 'sleep', water: 'water', tobacco: 'smoking', alcohol: 'alcohol' };

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Average share (0–1) each item earned over some days; null when never entered. */
function averages(days: readonly DayDoc[]): Record<Item, number | null> {
  const out = {} as Record<Item, number | null>;
  for (const k of ITEMS) {
    const vals = days.map((d) => d.items?.[k]).filter((v): v is number => typeof v === 'number');
    out[k] = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
  }
  return out;
}

const ranked = (avg: Record<Item, number | null>) =>
  ITEMS.filter((k) => avg[k] !== null).sort((a, b) => (avg[a] as number) - (avg[b] as number));

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '');

/** "Why did my score drop?": the change over the last `window` closed days and what pulled it. */
export function explainChange(days: readonly DayDoc[], window = 7): string {
  if (days.length < 2) return 'Not enough days yet. Once you have closed a few days I can explain how your score changed.';
  const recent = days.slice(-window);
  const before = days.slice(-2 * window, -window);
  const start = recent[0].scoreBefore;
  const end = recent[recent.length - 1].scoreAfter;
  const delta = end - start;
  const now = averages(recent);
  const weakest = ranked(now).slice(0, 2);
  let text =
    delta < 0
      ? `Over the last ${recent.length} days your score went ${n0(start)} → ${n0(end)} (${signed(delta)}).`
      : `Your score did not drop: ${n0(start)} → ${n0(end)} over the last ${recent.length} days (${signed(delta)}).`;
  if (weakest.length) text += ` Your weakest areas are ${list(weakest.map((k) => `${NAME[k]} (${pct(now[k] as number)})`))}.`;
  if (before.length) {
    const prev = averages(before);
    const drops = ITEMS.filter((k) => now[k] !== null && prev[k] !== null && (now[k] as number) < (prev[k] as number) - 0.05).sort(
      (a, b) => (now[a] as number) - (prev[a] as number) - ((now[b] as number) - (prev[b] as number)),
    );
    if (drops.length) text += ` Compared with the days before, ${NAME[drops[0]]} dropped the most.`;
  }
  return text;
}

/** "Summarize this week". */
export function weekSummary(days: readonly DayDoc[]): string {
  const week = days.slice(-7);
  if (week.length === 0) return 'You have not closed a day this week yet. Close today this evening and I can summarize it.';
  const avgDay = week.reduce((s, d) => s + d.dayScore, 0) / week.length;
  const start = week[0].scoreBefore;
  const end = week[week.length - 1].scoreAfter;
  const order = ranked(averages(week));
  const avg = averages(week);
  let text = `You closed the last ${week.length} days. Your average day score is ${n0(avgDay)}, and your score went ${n0(start)} → ${n0(end)} (${signed(end - start)}).`;
  const best = order[order.length - 1];
  const worst = order[0];
  if (best) text += ` Going best: ${NAME[best]} (${pct(avg[best] as number)}).`;
  if (worst && worst !== best) text += ` Room to improve: ${NAME[worst]} (${pct(avg[worst] as number)}).`;
  return text;
}

/** "What would help most today?": the weakest recent item and one concrete step for it. */
export function bestNextStep(days: readonly DayDoc[], setup: HealthSetupDoc | null, today: LogEntry): string {
  const t = setup?.targets;
  const order = ranked(averages(days.slice(-3)));
  const weakest = order[0];
  const waterLeft = t ? Math.max(0, t.waterMl - (today.waterMl ?? 0)) : 0;
  switch (weakest) {
    case 'water':
      return t && waterLeft > 0
        ? `Water has been your weakest area lately. You have had ${water(today.waterMl ?? 0)} today and your target is ${water(t.waterMl)}: drink ${water(waterLeft)} more to max it out.`
        : 'Water has been your weakest area lately. Keeping a bottle of water with you all day is the easiest step.';
    case 'activity':
      return t
        ? `Activity has been your weakest area lately. Your target is ${n0(t.steps)} steps or ${t.exerciseMinutes} minutes of exercise a day; a brisk 30-minute walk is the quickest win.`
        : 'Activity has been your weakest area lately. A brisk 30-minute walk is the quickest win.';
    case 'sleep':
      return 'Sleep has been your weakest area lately. Aim for 7–9 hours tonight; going to bed at the same time every day also earns points.';
    case 'nutrition':
      return 'Nutrition has been your weakest area lately. Log your meals with a photo or in words; vegetables, fruit and fiber raise the nutrition score the most.';
    case 'tobacco':
      return setup?.tobaccoBaselinePerDay
        ? `Smoking has been your weakest area lately. Every day under your starting ${setup.tobaccoBaselinePerDay} cigarettes a day earns points; even one fewer today counts.`
        : 'Smoking has been your weakest area lately. Even one fewer today counts.';
    case 'alcohol':
      return 'Alcohol has been your weakest area lately. Every alcohol-free day this week brings it back up.';
    default:
      return t
        ? `The surest steps for today: ${water(t.waterMl)} of water, ${n0(t.steps)} steps and closing the day this evening.`
        : 'Logging water, steps and sleep today and closing the day this evening helps most.';
  }
}

/** Rows for a confirmation card: what a note adds to today ("Water", "+500 ml"). */
export function describeEntry(e: LogEntry): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  if (e.waterMl !== undefined) rows.push({ label: 'Water', value: `+${water(e.waterMl)}` });
  if (e.steps !== undefined) rows.push({ label: 'Steps', value: n0(e.steps) });
  if (e.exerciseMinutes !== undefined) rows.push({ label: 'Exercise', value: `+${e.exerciseMinutes} min` });
  if (e.sleep) rows.push({ label: 'Sleep', value: dur(e.sleep.hours) });
  if (e.cigarettes !== undefined) rows.push({ label: 'Cigarettes', value: e.cigarettes === 0 ? 'None' : `+${e.cigarettes}` });
  if (e.hookahSessions !== undefined) rows.push({ label: 'Hookah', value: e.hookahSessions === 0 ? 'None' : `+${e.hookahSessions}` });
  if (e.alcoholDrinks !== undefined) rows.push({ label: 'Alcohol', value: e.alcoholDrinks === 0 ? 'None' : `+${e.alcoholDrinks} ${e.alcoholDrinks === 1 ? 'drink' : 'drinks'}` });
  return rows;
}

/** The reply after a note is added: where today stands against the targets. */
export function afterAdd(added: LogEntry, total: LogEntry, setup: HealthSetupDoc | null): string {
  const t = setup?.targets;
  const parts: string[] = [];
  if (added.waterMl !== undefined && total.waterMl !== undefined) {
    const left = t ? t.waterMl - total.waterMl : null;
    parts.push(
      left === null
        ? `Water today: ${water(total.waterMl)}.`
        : left > 0
          ? `Water today: ${water(total.waterMl)}, ${water(left)} to go.`
          : `Water today: ${water(total.waterMl)}, target reached.`,
    );
  }
  if (added.steps !== undefined && total.steps !== undefined)
    parts.push(t ? `Steps: ${n0(total.steps)} / ${n0(t.steps)}.` : `Steps: ${n0(total.steps)}.`);
  if (added.exerciseMinutes !== undefined && total.exerciseMinutes !== undefined) parts.push(`${total.exerciseMinutes} min of exercise today.`);
  if (added.sleep) parts.push(`Sleep logged as ${dur(added.sleep.hours)}.`);
  if (added.cigarettes !== undefined && total.cigarettes !== undefined) parts.push(`${total.cigarettes} cigarettes today.`);
  if (added.alcoholDrinks !== undefined && total.alcoholDrinks !== undefined) parts.push(`${total.alcoholDrinks} drinks today.`);
  return ['Added.', ...parts].join(' ');
}

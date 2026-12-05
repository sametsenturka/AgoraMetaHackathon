import { z } from "zod";

/** What the text model returns from a free-text daily note. null means the note does not say. */
export const LogModelSchema = z.object({
  bedtime: z.string().nullable().describe('Bedtime last night, 24-hour "HH:MM"; null if not mentioned'),
  wakeTime: z.string().nullable().describe('Wake-up time, 24-hour "HH:MM"; null if not mentioned'),
  sleepHours: z.number().nullable().describe("Sleep duration the user states directly, hours; null if not mentioned"),
  steps: z.number().nullable().describe("Step count; null if not mentioned"),
  exerciseMinutes: z.number().nullable().describe("Exercise duration, minutes; null if not mentioned"),
  waterMl: z.number().nullable().describe("Water drunk, ml; null if not mentioned"),
  cigarettes: z.number().nullable().describe("Cigarettes today; 0 if none, null if not mentioned"),
  hookahSessions: z.number().nullable().describe("Hookah sessions today; 0 if none, null if not mentioned"),
  alcoholDrinks: z.number().nullable().describe("Standard drinks today; 0 if none, null if not mentioned"),
});
export type LogModelOutput = z.infer<typeof LogModelSchema>;

/** A parsed note, for the user to confirm. Fields the note did not cover are absent. */
export interface LogEntry {
  sleep?: {
    hours: number;
    /** Clock hours since the previous midnight, as in the app's NightDoc: 23.5 = 23:30, 24.5 = 00:30. */
    bedtime?: number;
  };
  steps?: number;
  exerciseMinutes?: number;
  waterMl?: number;
  cigarettes?: number;
  hookahSessions?: number;
  alcoholDrinks?: number;
}

export interface LogParse {
  entry: LogEntry;
  /** Follow-up questions for missing topics and for values outside the usual range. */
  questions: string[];
}

type Field = "sleepHours" | "steps" | "exerciseMinutes" | "waterMl" | "cigarettes" | "hookahSessions" | "alcoholDrinks";

/** Plausible range and rounding step per field. Anything outside is asked again, not stored. */
const LIMITS: Record<Field, { max: number; step: number; label: string }> = {
  sleepHours: { max: 16, step: 0.01, label: "Sleep duration" },
  steps: { max: 60_000, step: 1, label: "Step count" },
  exerciseMinutes: { max: 600, step: 1, label: "Exercise duration" },
  waterMl: { max: 8000, step: 1, label: "Water amount" },
  cigarettes: { max: 80, step: 1, label: "Cigarette count" },
  hookahSessions: { max: 10, step: 1, label: "Hookah count" },
  alcoholDrinks: { max: 30, step: 0.5, label: "Drink count" },
};

const QUESTIONS = {
  sleep: "What time did you go to bed last night and get up?",
  activity: "How many steps did you walk or how many minutes did you exercise today?",
  water: "How much water did you drink today?",
  tobacco: "How many cigarettes did you smoke today?",
  alcohol: "Did you drink any alcohol today?",
};

const formatValue = (n: number) => String(Math.round(n * 100) / 100);

/** "HH:MM" (or "HH.MM") to hours and minutes; null when it is not a clock time. */
export function parseClock(s: string | null): { h: number; m: number } | null {
  const match = s ? /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(s) : null;
  if (!match) return null;
  const h = Number(match[1]) % 24;
  const m = Number(match[2]);
  if (Number(match[1]) > 24 || m > 59) return null;
  return { h, m };
}

/** Bedtime in the app's convention: hours before noon belong to the night before, so 00:30 is 24.5. */
export function bedtimeHours(t: { h: number; m: number }): number {
  return t.h + t.m / 60 + (t.h < 12 ? 24 : 0);
}

/**
 * Checks the model's reading against plausible ranges, works out sleep length from bed and wake
 * times, and lists what to ask next. `tracksTobacco` decides whether a missing cigarette count is
 * asked about; an implausible one is always asked again.
 */
export function normalizeLog(raw: LogModelOutput, opts: { tracksTobacco: boolean }): LogParse {
  const entry: LogEntry = {};
  const rejected = new Map<Field, number>();

  const accept = (field: Field, value: number | null): number | undefined => {
    if (value === null || !Number.isFinite(value)) return undefined;
    const { max, step } = LIMITS[field];
    if (value < 0 || value > max) {
      rejected.set(field, value);
      return undefined;
    }
    return Math.round(value / step) * step;
  };

  const bed = parseClock(raw.bedtime);
  const wake = parseClock(raw.wakeTime);
  let hours = raw.sleepHours;
  if ((hours === null || !Number.isFinite(hours)) && bed && wake) {
    const span = (wake.h + wake.m / 60 - (bed.h + bed.m / 60) + 24) % 24;
    hours = span > 0 ? span : null;
  }
  const sleepHours = accept("sleepHours", hours);
  if (sleepHours !== undefined) {
    entry.sleep = { hours: Math.round(sleepHours * 100) / 100, ...(bed ? { bedtime: Math.round(bedtimeHours(bed) * 100) / 100 } : {}) };
  }

  for (const field of ["steps", "exerciseMinutes", "waterMl", "cigarettes", "hookahSessions", "alcoholDrinks"] as const) {
    const value = accept(field, raw[field]);
    if (value !== undefined) entry[field] = value;
  }

  const questions: string[] = [];
  const askAgain = (field: Field) => {
    const value = rejected.get(field);
    if (value === undefined) return false;
    questions.push(`The ${LIMITS[field].label.toLowerCase()} I understood (${formatValue(value)}) is outside the usual range. Could you write the correct value?`);
    return true;
  };

  if (!askAgain("sleepHours") && !entry.sleep) questions.push(QUESTIONS.sleep);

  const stepsAsked = askAgain("steps");
  const minutesAsked = askAgain("exerciseMinutes");
  if (!stepsAsked && !minutesAsked && entry.steps === undefined && entry.exerciseMinutes === undefined) {
    questions.push(QUESTIONS.activity);
  }

  if (!askAgain("waterMl") && entry.waterMl === undefined) questions.push(QUESTIONS.water);

  const cigarettesAsked = askAgain("cigarettes");
  const hookahAsked = askAgain("hookahSessions");
  if (opts.tracksTobacco && !cigarettesAsked && !hookahAsked && entry.cigarettes === undefined && entry.hookahSessions === undefined) {
    questions.push(QUESTIONS.tobacco);
  }

  if (!askAgain("alcoholDrinks") && entry.alcoholDrinks === undefined) questions.push(QUESTIONS.alcohol);

  return { entry, questions };
}

import AsyncStorage from '@react-native-async-storage/async-storage';

import { addToDayLog, getDayLog, isEmptyEntry } from '@/data/daylog';
import { saveMeal } from '@/data/meals';
import type { DayDoc, HealthSetupDoc, LogEntry, UserProfile, WithId } from '@/data/types';
import { isoDay } from '@/lib/dates';
import { friendlyError } from '@/lib/errors';
import { firstName, n0, n1, signed } from '@/lib/format';
import { estimateMealText } from '@/services/ai';
import { SERVER_URL } from '@/services/api';
import { closeDay, getDay, getHealthSetup, parseDayNote } from '@/services/health';
import { afterAdd, bestNextStep, explainChange, weekSummary } from '@/services/insights';
import { totalsOf } from '@/services/portions';
import { recordActivity } from '@/services/scoring';
import { answerFollowUp, pendingFollowUps } from '@/services/survey';

import { busy, current, ensure, findMessage, patchConfirm, patchFollowUp, post, say, update } from './store';

/**
 * What the assistant answers. No model writes the replies: questions about the score are answered
 * from the person's closed days (services/insights.ts), and notes are read by the server
 * (log-parse and meal-text) and shown for confirmation before anything is saved.
 */

export const LOG_PROMPT = 'What did you eat and drink? Type it and I\'ll log it. For example: lentil soup and 2 slices of bread for lunch, 2 glasses of water.';
const NOT_UNDERSTOOD =
  'I couldn\'t read that as a log. You can tell me what you ate, water, steps, sleep, smoking or alcohol, or ask about your score.';
const SETUP_FIRST = 'Let\'s answer the starter questions first: your score and daily targets are based on them.';
const NOT_CONNECTED = 'The server is not connected, so your score can\'t be calculated. Add EXPO_PUBLIC_AI_URL to mobile/.env and restart the app.';
const FOLLOW_UP_KEY = 'agora.followup.asked';

/** What the chat screen knows live: the profile, the closed days and today's log. */
export interface Live {
  uid: string;
  profile: WithId<UserProfile>;
  days: DayDoc[];
  todayLog: LogEntry;
}

let live: Live | null = null;
let waiting: (() => void)[] = [];

function wake() {
  const resolve = waiting;
  waiting = [];
  for (const r of resolve) r();
}

/** The chat screen hands over its data whenever it changes. */
export function provide(next: Live): void {
  live = next;
  wake();
}

/** The screen closed: replies still waiting for data wait for the next open. */
export function withdraw(old: Live): void {
  if (live === old) live = null;
}

function readyNow(uid: string): Live | null {
  const s = current();
  return live?.uid === uid && s.uid === uid && (s.setup !== undefined || s.setupError !== null) ? live : null;
}

/** Waits until the screen's data and the health setup have loaded. */
async function ready(uid: string): Promise<Live> {
  let ctx = readyNow(uid);
  while (!ctx) {
    await new Promise<void>((resolve) => waiting.push(resolve));
    ctx = readyNow(uid);
  }
  return ctx;
}

/** Loads (or refreshes) the health setup; the screen calls it when it opens. */
export function loadSetup(uid: string): void {
  ensure(uid);
  getHealthSetup(uid).then(
    (setup) => {
      update(uid, () => ({ setup, setupError: null }));
      wake();
    },
    (e) => {
      if (current().setup === undefined) update(uid, () => ({ setupError: friendlyError(e) }));
      wake();
    },
  );
}

/** What a message asks for: a question about the score, closing the day, or a note to log. */
export function intentOf(text: string): 'why' | 'summary' | 'next' | 'close' | 'note' {
  const t = text.toLocaleLowerCase('tr');
  if (t.includes('günü kapat') || t.includes('close the day') || t.includes('close my day') || t.includes('close today')) return 'close';
  if ((t.includes('neden') || t.includes('why')) && (t.includes('düş') || t.includes('skor') || t.includes('drop') || t.includes('score') || t.includes('down'))) return 'why';
  if (t.includes('özet') || t.includes('summar') || t.includes('recap')) return 'summary';
  if (t.includes('ne yapsam') || t.includes('işe yarar') || t.includes('ne yapmalı') || t.includes('help most') || t.includes('what should i do') || t.includes('what would help')) return 'next';
  return 'note';
}

/** "712 → 715 (+3)"; with one decimal when the score moved less than a whole point. */
function scoreMove(a: number, b: number): string {
  const whole = Math.round(b) - Math.round(a);
  if (whole !== 0) return `${n0(a)} → ${n0(b)} (${signed(whole)})`;
  return `${n1(a)} → ${n1(b)} (${signed(b - a, 1)})`;
}

const badgeLines = (names: string[]) => names.map((name) => `New badge: ${name}.`);

function postSetupFirst(uid: string) {
  const { messages } = current();
  const last = messages[messages.length - 1];
  if (last?.kind !== 'setup') post(uid, { kind: 'setup', text: SETUP_FIRST });
}

/** Opens the chat: sends `q` as the first message, or starts with the log prompt or a greeting. */
export async function open(uid: string, params: { q?: string; intent?: string }): Promise<void> {
  ensure(uid);
  const q = params.q?.trim();
  if (q) return send(uid, q);
  const logIntent = params.intent === 'log';
  // Coming back to an ongoing conversation needs no opener and no typing bubble.
  const quiet = !logIntent && current().messages.length > 0;
  if (!quiet) busy(uid, 1);
  try {
    const ctx = await ready(uid);
    const s = current();
    if (s.setup === null) return postSetupFirst(uid);
    if (logIntent) {
      const last = s.messages[s.messages.length - 1];
      if (!(last?.kind === 'text' && last.text === LOG_PROMPT)) say(uid, LOG_PROMPT);
      return;
    }
    if (s.messages.length === 0) {
      say(uid, `Hi ${firstName(ctx.profile.displayName)}. You can ask about your score or tell me what you ate and drank today.`);
    }
  } finally {
    if (!quiet) busy(uid, -1);
  }
  await askFollowUp(uid);
}

/** A message from the person: shown at once, answered when the data is there. */
export async function send(uid: string, raw: string): Promise<void> {
  const text = raw.trim();
  if (!text) return;
  post(uid, { kind: 'user', text });
  busy(uid, 1);
  let awaitsDecision = false;
  try {
    const ctx = await ready(uid);
    awaitsDecision = await reply(uid, ctx, text);
  } catch (e) {
    say(uid, friendlyError(e));
  } finally {
    busy(uid, -1);
  }
  // A follow-up question would crowd an open confirmation card; it comes after Ekle instead.
  if (!awaitsDecision) await askFollowUp(uid);
}

/** Answers one message; true when it left a confirmation card waiting for Ekle or Düzelt. */
async function reply(uid: string, ctx: Live, text: string): Promise<boolean> {
  const { setup } = current();
  if (setup === null) {
    postSetupFirst(uid);
    return false;
  }
  switch (intentOf(text)) {
    case 'why':
      say(uid, explainChange(ctx.days));
      return false;
    case 'summary':
      say(uid, weekSummary(ctx.days));
      return false;
    case 'next':
      say(uid, bestNextStep(ctx.days, setup ?? null, ctx.todayLog));
      return false;
    case 'close':
      await closeToday(uid, ctx);
      return false;
    default:
      return readNote(uid, setup ?? null, text);
  }
}

/** A note: the server reads the habits and the foods in it at the same time. */
async function readNote(uid: string, setup: HealthSetupDoc | null, text: string): Promise<boolean> {
  const tracksTobacco = setup ? setup.tobacco.cigarettes.kind === 'current' || setup.tobacco.hookahPerWeek > 0 : false;
  const [log, meal] = await Promise.allSettled([parseDayNote(text, tracksTobacco), estimateMealText(text)]);
  const entry = log.status === 'fulfilled' ? log.value.entry : {};
  const estimate = meal.status === 'fulfilled' && meal.value.items.length > 0 ? meal.value : null;
  if (isEmptyEntry(entry) && !estimate) {
    const failed = log.status === 'rejected' ? log : meal.status === 'rejected' ? meal : null;
    say(uid, failed ? friendlyError(failed.reason) : NOT_UNDERSTOOD);
    return false;
  }
  const questions = log.status === 'fulfilled' ? log.value.questions : [];
  post(uid, { kind: 'confirm', note: text, entry, meal: estimate, questions, state: 'open' });
  // One reading failed (both failing ends above): say which part of the note is missing from the card.
  if (log.status === 'rejected') {
    say(uid, SERVER_URL ? `I couldn\'t read water, steps, sleep, smoking and alcohol. ${friendlyError(log.reason)}` : 'The server is not connected, so I couldn\'t read water, steps, sleep, smoking and alcohol.');
  } else if (meal.status === 'rejected') {
    say(uid, `I couldn't read the foods. ${friendlyError(meal.reason)}`);
  }
  return true;
}

/** Ekle: adds the entry to today's log and saves the meal. Steps already done are not repeated on a retry. */
export async function add(uid: string, id: string): Promise<void> {
  const card = findMessage(id);
  if (card?.kind !== 'confirm' || card.state !== 'open') return;
  patchConfirm(uid, id, { state: 'adding' });
  post(uid, { kind: 'user', text: 'Add' });
  busy(uid, 1);
  try {
    const ctx = await ready(uid);
    const closed = (await getDay(uid)) !== null;
    const hasEntry = !isEmptyEntry(card.entry);
    let total = card.total;
    // Once today is closed its log is no longer read, so only the meal is saved.
    if (hasEntry && !closed && !total) {
      total = await addToDayLog(uid, card.entry);
      patchConfirm(uid, id, { total });
    }
    const meal = card.meal;
    let badges: string[] = [];
    if (meal && !card.mealSaved) {
      await saveMeal(uid, {
        photo: null,
        items: meal.items,
        totalKcal: meal.totalKcal,
        source: meal.model === 'mock' ? 'mock' : 'ai',
        model: meal.model,
        totals: totalsOf(meal.items),
      });
      patchConfirm(uid, id, { mealSaved: true });
      // Points and badges are extras: the meal is saved even if they fail.
      badges = await recordActivity(uid, { type: 'meal_logged' }, ctx.profile.badges ?? []).catch(() => []);
    }
    // The offline estimate is a fixed sample, not the person's meal: the reply says so.
    const mealLine = meal ? `${meal.model === 'mock' ? 'Sample meal' : 'Meal'} logged: ${n0(meal.totalKcal)} kcal.` : null;
    let lines: (string | null)[];
    if (!closed) lines = [afterAdd(card.entry, total ?? ctx.todayLog, current().setup ?? null), mealLine];
    else if (hasEntry) lines = [mealLine, 'Today\'s score is already closed; water, steps and the rest count from tomorrow.'];
    else lines = [mealLine, 'Today\'s score is already closed, so this meal doesn\'t count toward it.'];
    patchConfirm(uid, id, { state: 'added', outcome: !closed ? 'Added' : meal ? 'Meal added' : 'Not added' });
    say(uid, [...lines.filter((l) => l !== null), ...badgeLines(badges)].join(' '));
    if (!closed && card.questions?.length) say(uid, ['Before you close the day, you can also tell me:', ...card.questions].join('\n'));
  } catch (e) {
    patchConfirm(uid, id, { state: 'open' });
    say(uid, friendlyError(e));
  } finally {
    busy(uid, -1);
  }
  await askFollowUp(uid);
}

/** Düzelt: the card is set aside and its note goes back to the input. Returns the note, or null. */
export function fix(uid: string, id: string): string | null {
  const card = findMessage(id);
  if (card?.kind !== 'confirm' || card.state !== 'open') return null;
  patchConfirm(uid, id, { state: 'dismissed', outcome: 'Not added' });
  return card.note;
}

/** Closes today: the server scores the day and moves the health score. */
async function closeToday(uid: string, ctx: Live): Promise<void> {
  const { setup, setupError } = current();
  const score = ctx.profile.healthScore;
  if (!setup || score === undefined) {
    if (setupError) say(uid, setupError);
    else postSetupFirst(uid);
    return;
  }
  if (!SERVER_URL) {
    say(uid, NOT_CONNECTED);
    return;
  }
  try {
    const day = await closeDay(uid, setup, score, await getDayLog(uid));
    update(uid, () => ({ closedToday: true }));
    const badges = await recordActivity(uid, { type: 'checkin_done', meta: { streak: day.streak ?? 0 } }, ctx.profile.badges ?? []).catch(() => []);
    const move =
      Math.abs(day.scoreAfter - day.scoreBefore) < 0.05 ? `Your score is ${n0(day.scoreAfter)}, unchanged.` : `Your score: ${scoreMove(day.scoreBefore, day.scoreAfter)}.`;
    const text = [`Day closed. Today's points: ${n0(day.dayScore)}.`, move, ...badgeLines(badges)].join(' ');
    post(uid, { kind: 'closed', text, items: day.items });
  } catch (e) {
    say(uid, friendlyError(e));
  }
}

/** Asks the next skipped survey question, at most one a calendar day. Answers need the server, so none is asked without it. */
async function askFollowUp(uid: string): Promise<void> {
  const s = current();
  if (!SERVER_URL || s.uid !== uid || s.followUp !== 'unchecked' || s.pending > 0) return;
  const next = pendingFollowUps(s.setup ?? null)[0];
  if (!next) return;
  update(uid, () => ({ followUp: 'checking' }));
  const today = isoDay();
  const asked = await AsyncStorage.getItem(FOLLOW_UP_KEY).catch(() => null);
  update(uid, () => ({ followUp: 'done' }));
  if (asked === today) return;
  await AsyncStorage.setItem(FOLLOW_UP_KEY, today).catch(() => undefined);
  post(uid, { kind: 'followup', key: next.key, question: next.question, options: [...next.options], state: 'open' });
}

/** An answer to the follow-up question: the start score is recomputed and the health score shifts by the change. */
export async function choose(uid: string, id: string, option: number): Promise<void> {
  const question = findMessage(id);
  if (question?.kind !== 'followup' || question.state !== 'open') return;
  patchFollowUp(uid, id, { state: 'busy', chosen: option });
  post(uid, { kind: 'user', text: question.options[option] });
  busy(uid, 1);
  try {
    const ctx = await ready(uid);
    const { setup, setupError } = current();
    const score = ctx.profile.healthScore;
    if (!setup || score === undefined) throw new Error(setupError ?? SETUP_FIRST);
    if (!SERVER_URL) throw new Error(NOT_CONNECTED);
    const res = await answerFollowUp(uid, setup, score, question.key, option);
    update(uid, () => ({ setup: res.setup }));
    patchFollowUp(uid, id, { state: 'answered' });
    say(uid, Math.abs(res.score - score) < 0.05 ? 'Thanks, your score is unchanged.' : `Thanks. Your score was updated: ${scoreMove(score, res.score)}.`);
  } catch (e) {
    patchFollowUp(uid, id, { state: 'open', chosen: undefined });
    say(uid, friendlyError(e));
  } finally {
    busy(uid, -1);
  }
}

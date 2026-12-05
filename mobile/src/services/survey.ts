import { doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';

import type { BodyInput, HealthSetupDoc, SurveyAnswers, Targets, TobaccoInput } from '@/data/types';
import { db } from '@/lib/firebase';

import { apiPost } from './api';
import { startHealthScore } from './health';

/**
 * The start in four questions (height, weight, age, sex), then the rest of the survey one question
 * at a time in the chat over the next days. Until a question is answered the score assumes the
 * middle answer and no tobacco; each answer recomputes the start score and moves the health score
 * by the difference, so days already closed keep their effect.
 */

export const NEUTRAL_SURVEY: SurveyAnswers = { activity: 2, sleep: 2, diet: 2, alcohol: 2, stress: 2, sugaryDrinks: 2 };
export const NO_TOBACCO: TobaccoInput = { cigarettes: { kind: 'never' }, hookahPerWeek: 0, eCigarette: false, passive: false };

const setupDoc = (uid: string) => doc(db, 'users', uid, 'settings', 'health');

/**
 * The first score from the start screens: the body plus whatever follow-ups were answered there
 * (an option index per key, as FOLLOW_UPS). Everything else assumes the middle answer and no
 * tobacco until the chat asks. The caller records 'survey_done'.
 */
export async function startScore(uid: string, body: BodyInput, answers: Partial<Record<FollowUpKey, number>> = {}): Promise<number> {
  const { tobacco: tobaccoOption, ...rest } = answers;
  const tobacco = tobaccoOption === undefined ? NO_TOBACCO : tobaccoFrom(tobaccoOption);
  const survey: SurveyAnswers = { ...NEUTRAL_SURVEY, ...(rest as Partial<SurveyAnswers>) };
  const score = await startHealthScore(uid, { body, tobacco, survey });
  await updateDoc(setupDoc(uid), { answered: Object.keys(answers) });
  return score;
}

export type FollowUpKey = 'tobacco' | keyof SurveyAnswers;

export interface FollowUp {
  key: FollowUpKey;
  question: string;
  /** For survey items, index 0 is the least healthy answer and 4 the most (as app/health/setup.tsx). */
  options: string[];
}

export const FOLLOW_UPS: readonly FollowUp[] = [
  { key: 'tobacco', question: 'Do you smoke?', options: ['Never', 'I quit', '1–5 a day', '6–10 a day', 'More than 10 a day'] },
  { key: 'activity', question: 'How active are you in a normal week?', options: ['Hardly at all', 'A little', 'Moderately', 'Often', 'Every day'] },
  { key: 'sleep', question: 'How do you usually sleep?', options: ['Very badly', 'Badly', 'OK', 'Well', 'Very well'] },
  { key: 'diet', question: 'How balanced is your diet?', options: ['Not at all', 'Rarely', 'Sometimes', 'Mostly', 'Always'] },
  { key: 'alcohol', question: 'How much alcohol do you drink?', options: ['Every day', 'A lot each week', 'A little each week', 'Rarely', 'Never'] },
  { key: 'stress', question: 'How stressed do you feel during the day?', options: ['Always', 'Often', 'Sometimes', 'Rarely', 'Never'] },
  { key: 'sugaryDrinks', question: 'How often do you have sugary drinks?', options: ['Every day', 'Most days', 'Weekly', 'Rarely', 'Never'] },
];

/** Questions still open. Accounts that answered the whole survey at once have none. */
export function pendingFollowUps(setup: HealthSetupDoc | null): FollowUp[] {
  const answered = setup?.answered;
  if (!answered) return [];
  return FOLLOW_UPS.filter((f) => !answered.includes(f.key));
}

function tobaccoFrom(option: number): TobaccoInput {
  const rest = { hookahPerWeek: 0, eCigarette: false, passive: false };
  if (option <= 0) return { ...rest, cigarettes: { kind: 'never' } };
  if (option === 1) return { ...rest, cigarettes: { kind: 'former', yearsSinceQuit: 2 } };
  return { ...rest, cigarettes: { kind: 'current', perDay: option === 2 ? 3 : option === 3 ? 8 : 15 } };
}

/** Saves one answer, recomputes the start score and shifts the health score by the change. */
export async function answerFollowUp(
  uid: string,
  setup: HealthSetupDoc,
  currentScore: number,
  key: FollowUpKey,
  option: number,
): Promise<{ score: number; delta: number; setup: HealthSetupDoc }> {
  const tobacco = key === 'tobacco' ? tobaccoFrom(option) : setup.tobacco;
  const survey: SurveyAnswers = key === 'tobacco' ? setup.survey : { ...setup.survey, [key]: option };
  const res = await apiPost<{ score: number; targets: Targets; tobaccoBaselinePerDay: number }>('/score/initial', { body: setup.body, tobacco, survey });
  const delta = Math.round((res.score - setup.startScore) * 10) / 10;
  const score = Math.max(0, Math.min(1000, Math.round((currentScore + delta) * 10) / 10));
  const answered = [...new Set([...(setup.answered ?? []), key])];
  const batch = writeBatch(db);
  batch.update(setupDoc(uid), {
    tobacco,
    survey,
    targets: res.targets,
    tobaccoBaselinePerDay: res.tobaccoBaselinePerDay,
    startScore: res.score,
    answered,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', uid), { healthScore: score });
  await batch.commit();
  return {
    score,
    delta,
    setup: { ...setup, tobacco, survey, targets: res.targets, tobaccoBaselinePerDay: res.tobaccoBaselinePerDay, startScore: res.score, answered },
  };
}

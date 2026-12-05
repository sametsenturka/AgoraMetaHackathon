import { n0 } from '@/lib/format';

/** English wording for the Friends screens: possessives, counts, name lists, share texts. */

/** "Ece" → "Ece's", "James" → "James'". */
export function genitive(name: string): string {
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}

/** 24 → "24", 1000 → "1,000", as in "24 of 30 entries". */
export function countOf(n: number): string {
  return n0(n);
}

/** ["Ece", "Arda", "Emre"] → "Ece, Arda and Emre". */
export function listNames(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The ranking banner: "Ece, Arda and Emre went up since yesterday"; past three names, "2 more". */
export function risersLine(names: readonly string[]): string {
  const shown = names.length > 3 ? [...names.slice(0, 3), `${names.length - 3} more`] : names;
  return `${listNames(shown)} went up since yesterday`;
}

/** "4 points up from yesterday", "2 points down from last week", "Same as yesterday". */
export function changeText(delta: number, since: 'day' | 'week'): string {
  const d = Math.round(delta);
  if (d === 0) return since === 'day' ? 'Same as yesterday' : 'Same as last week';
  return `${Math.abs(d)} ${Math.abs(d) === 1 ? 'point' : 'points'} ${d > 0 ? 'up' : 'down'} from ${since === 'day' ? 'yesterday' : 'last week'}`;
}

/** The same change for screen readers: "up 4 since yesterday". */
export function changeWords(delta: number): string {
  const d = Math.round(delta);
  return d === 0 ? 'same as yesterday' : `${d > 0 ? 'up' : 'down'} ${Math.abs(d)} since yesterday`;
}

/** Share text of "Cheer" on the ranking: everyone who went up since yesterday. */
export function cheerRisers(names: readonly string[]): string {
  return names.length === 1
    ? `Congrats ${names[0]}! Your Agora health score went up since yesterday.`
    : `Congrats ${listNames(names)}! Your Agora health scores went up since yesterday.`;
}

/** Share text of "Cheer" on a friend's page, from what is public: the change, the streak or the score. */
export function cheerPerson(name: string, p: { score: number | null; delta: number | null; streak: number }): string {
  const up = p.delta === null ? 0 : Math.round(p.delta);
  if (up > 0) return `Congrats ${name}! Your Agora health score went up ${up} ${up === 1 ? 'point' : 'points'} since yesterday.`;
  if (p.streak >= 2) return `Congrats ${name}! You've kept your Agora logging streak going for ${p.streak} days.`;
  if (p.score !== null) return `Congrats ${name}! Your Agora health score is ${p.score} / 1000.`;
  return `Congrats ${name}! Keep it up on Agora.`;
}

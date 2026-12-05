import { groupStanding } from '@/data/groups';
import type { Group } from '@/data/groups';
import type { UserProfile } from '@/data/types';
import { freshDelta } from '@/data/useRanking';

/** The group with you in it as "Sen", or null until your score is known. */
export function myStanding(group: Group, profile: UserProfile | null) {
  if (profile?.healthScore === undefined) return null;
  return groupStanding(group, { name: 'You', score: profile.healthScore, delta: freshDelta(profile) ?? 0 });
}

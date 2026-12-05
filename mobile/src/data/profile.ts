import { collection, doc, getDoc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';

import { db } from '@/lib/firebase';

import type { Subscribe } from './useLive';
import { withId } from './types';
import type { UserProfile, WithId } from './types';

export const userDoc = (uid: string) => doc(db, 'users', uid);

/** Creates users/{uid} on first sign-in and leaves an existing profile alone. */
export async function ensureProfile(uid: string, displayName: string, persona: UserProfile['persona'] = null): Promise<void> {
  const ref = userDoc(uid);
  if ((await getDoc(ref)).exists()) return;
  const name = displayName.trim() || 'User';
  await setDoc(ref, {
    displayName: name,
    avatar: name.charAt(0).toUpperCase(),
    points: 0,
    badges: [],
    persona,
    createdAt: serverTimestamp(),
  });
}

export const watchProfile =
  (uid: string): Subscribe<WithId<UserProfile> | null> =>
  (onData, onError) =>
    onSnapshot(userDoc(uid), (s) => onData(s.exists() ? withId<UserProfile>(s) : null), onError);

/** Top 20 by health score, for the leaderboard. People without a score yet are not listed. */
export const watchLeaderboard: Subscribe<WithId<UserProfile>[]> = (onData, onError) =>
  onSnapshot(
    query(collection(db, 'users'), orderBy('healthScore', 'desc'), limit(20)),
    (s) => onData(s.docs.map((d) => withId<UserProfile>(d))),
    onError,
  );


import { collection, deleteDoc, doc, documentId, getDoc, getDocs, limit, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';

import { db } from '@/lib/firebase';

import type { Subscribe } from './useLive';
import { withId } from './types';
import type { UserProfile, WithId } from './types';

/**
 * Friends are people you follow: users/{uid}/friends/{friendUid}. Profiles (name, score, badges,
 * streak) are public to signed-in users, so following needs no approval and shows nothing private.
 */

const friendsCol = (uid: string) => collection(db, 'users', uid, 'friends');

export const watchFriendIds =
  (uid: string): Subscribe<string[]> =>
  (onData, onError) =>
    onSnapshot(friendsCol(uid), (s) => onData(s.docs.map((d) => d.id)), onError);

export async function addFriend(uid: string, friendUid: string): Promise<void> {
  if (uid === friendUid) throw new Error('You can\'t add yourself as a friend.');
  await setDoc(doc(friendsCol(uid), friendUid), { addedAt: serverTimestamp() });
}

export async function removeFriend(uid: string, friendUid: string): Promise<void> {
  await deleteDoc(doc(friendsCol(uid), friendUid));
}

/** Live public profiles for a list of uids. Use with useLive(uids.join(','), watchProfiles(uids), []). */
export const watchProfiles =
  (uids: readonly string[]): Subscribe<WithId<UserProfile>[]> =>
  (onData, onError) => {
    if (uids.length === 0) {
      onData([]);
      return () => undefined;
    }
    // Firestore's `in` takes at most 30 values per query.
    const chunks: string[][] = [];
    for (let i = 0; i < uids.length; i += 30) chunks.push(uids.slice(i, i + 30));
    const parts = new Map<number, WithId<UserProfile>[]>();
    const unsubscribes = chunks.map((ids, i) =>
      onSnapshot(
        query(collection(db, 'users'), where(documentId(), 'in', ids)),
        (s) => {
          parts.set(
            i,
            s.docs.map((d) => withId<UserProfile>(d)),
          );
          if (parts.size === chunks.length) onData([...parts.values()].flat());
        },
        onError,
      ),
    );
    return () => unsubscribes.forEach((u) => u());
  };

export async function getProfile(uid: string): Promise<WithId<UserProfile> | null> {
  const s = await getDoc(doc(db, 'users', uid));
  return s.exists() ? withId<UserProfile>(s) : null;
}

/** People whose name starts with `text` ("@" is ignored; the first letter is also tried capitalized). */
export async function searchPeople(text: string, max = 10): Promise<WithId<UserProfile>[]> {
  const q = text.trim().replace(/^@/, '');
  if (!q) return [];
  const variants = [...new Set([q, q.charAt(0).toLocaleUpperCase('tr') + q.slice(1)])];
  const snaps = await Promise.all(
    variants.map((v) => getDocs(query(collection(db, 'users'), where('displayName', '>=', v), where('displayName', '<=', v + '\uf8ff'), limit(max)))),
  );
  const found = new Map<string, WithId<UserProfile>>();
  for (const s of snaps) for (const d of s.docs) found.set(d.id, withId<UserProfile>(d));
  return [...found.values()];
}

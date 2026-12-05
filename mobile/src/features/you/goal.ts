import { doc, setDoc, serverTimestamp } from 'firebase/firestore';

import { db } from '@/lib/firebase';

/** A projection saved as a goal: users/{uid}/goals/projection (one at a time; a new one replaces it). */
export async function saveGoal(uid: string, goal: { days: number; from: string; target: number; start: number }): Promise<void> {
  await setDoc(doc(db, 'users', uid, 'goals', 'projection'), { ...goal, kind: 'projection', createdAt: serverTimestamp() });
}

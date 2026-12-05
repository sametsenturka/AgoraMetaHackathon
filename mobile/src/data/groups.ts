import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';

import { db } from '@/lib/firebase';

import type { Subscribe } from './useLive';

/**
 * Corporate groups (a benefit employers give their people). Companies create groups and hand out
 * codes; people only join with a QR code or an invite code. There is no group service yet, so the
 * catalog below is sample data (screens mark it "Örnek"); membership is saved for real in
 * users/{uid}/groups/{groupId}.
 */

export interface GroupMember {
  name: string;
  score: number;
  /** Change since yesterday. */
  delta: number;
}

export interface Group {
  id: string;
  name: string;
  org: string;
  /** Two letters for the round badge: "ÜE". */
  initials: string;
  /** Invite code, also what the group's QR code holds. */
  code: string;
  /** Members including you. */
  size: number;
  /** The people listed (everyone in a small group, the top of a large one). */
  members: GroupMember[];
  /** For large groups: score spread used to place you. */
  spread?: { mean: number; sd: number };
  lastWeekAverage: number;
  goal: { title: string; done: number; total: number; daysLeft: number };
}

export const GROUPS: readonly Group[] = [
  {
    id: 'urun-ekibi',
    name: 'Product team',
    org: 'Kuzey Tech',
    initials: 'PT',
    code: 'KUZEY-4821',
    size: 6,
    members: [
      { name: 'Can', score: 739, delta: 1 },
      { name: 'Selin', score: 737, delta: -2 },
      { name: 'Berk', score: 733, delta: 2 },
      { name: 'Mert', score: 731, delta: 1 },
      { name: 'Ayşe', score: 728, delta: 5 },
    ],
    lastWeekAverage: 726,
    goal: { title: 'Everyone logs 5 days', done: 24, total: 30, daysLeft: 3 },
  },
  {
    id: 'kuzey-yazilim',
    name: 'Kuzey Tech',
    org: 'Kuzey Tech',
    initials: 'KT',
    code: 'KUZEY-0182',
    size: 182,
    members: [
      { name: 'Ece', score: 812, delta: 4 },
      { name: 'Deniz', score: 798, delta: 0 },
      { name: 'Oğuz', score: 791, delta: 3 },
      { name: 'Lale', score: 784, delta: -1 },
      { name: 'Tuna', score: 779, delta: 2 },
    ],
    spread: { mean: 721, sd: 48 },
    lastWeekAverage: 717,
    goal: { title: '1,000 workouts as a company', done: 642, total: 1000, daysLeft: 3 },
  },
  {
    id: 'kosu-kulubu',
    name: 'Running club',
    org: 'Kuzey Tech',
    initials: 'RC',
    code: 'KOSU-2323',
    size: 23,
    members: [
      { name: 'Tuna', score: 779, delta: 2 },
      { name: 'Burcu', score: 744, delta: 1 },
      { name: 'Kaan', score: 712, delta: -3 },
      { name: 'İpek', score: 701, delta: 4 },
      { name: 'Murat', score: 688, delta: 0 },
    ],
    spread: { mean: 694, sd: 40 },
    lastWeekAverage: 690,
    goal: { title: '3 runs a week', done: 51, total: 69, daysLeft: 3 },
  },
];

export const findGroup = (id: string) => GROUPS.find((g) => g.id === id);

/** Reads an invite code from typed text or a scanned QR ("kuzey 4821", "agora://grup/KUZEY-4821"). */
export function parseGroupCode(text: string): string | null {
  const m = text
    .toLocaleUpperCase('tr')
    .replace(/İ/g, 'I')
    .match(/([A-ZÇĞÖŞÜ]{3,})[\s-]*(\d{4})/);
  return m ? `${m[1]}-${m[2]}` : null;
}

export const findGroupByCode = (text: string) => {
  const code = parseGroupCode(text);
  return code ? GROUPS.find((g) => g.code === code) : undefined;
};

const membershipsCol = (uid: string) => collection(db, 'users', uid, 'groups');

export const watchMyGroupIds =
  (uid: string): Subscribe<string[]> =>
  (onData, onError) =>
    onSnapshot(membershipsCol(uid), (s) => onData(s.docs.map((d) => d.id)), onError);

export async function joinGroup(uid: string, groupId: string): Promise<void> {
  await setDoc(doc(membershipsCol(uid), groupId), { groupId, joinedAt: serverTimestamp() });
}

export async function leaveGroup(uid: string, groupId: string): Promise<void> {
  await deleteDoc(doc(membershipsCol(uid), groupId));
}

export interface GroupRow extends GroupMember {
  rank: number;
  me: boolean;
}

/** Standard normal CDF (Abramowitz–Stegun), to place you in a large group. */
function phi(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

/**
 * The group with you in it: ranked rows (you included), your rank, the average and the change
 * from last week. Large groups list their top members; there you are placed among them when your
 * score beats the last one, otherwise at a place estimated from the group's score spread.
 */
export function groupStanding(group: Group, me: { name: string; score: number; delta: number }) {
  const mine: GroupMember = { name: me.name, score: Math.round(me.score), delta: Math.round(me.delta) };
  const all = [...group.members, mine].sort((a, b) => b.score - a.score);
  const index = all.indexOf(mine);
  let myRank: number;
  let average: number;
  if (group.spread) {
    const above = Math.round((group.size - 1) * (1 - phi((mine.score - group.spread.mean) / group.spread.sd)));
    myRank = index < group.members.length ? index + 1 : Math.max(group.members.length + 1, Math.min(group.size, above + 1));
    average = group.spread.mean;
  } else {
    myRank = index + 1;
    average = Math.round(all.reduce((s, m) => s + m.score, 0) / all.length);
  }
  const rows: GroupRow[] = all.map((m, i) => ({ ...m, me: m === mine, rank: m === mine ? myRank : i + 1 }));
  return { rows, myRank, average, leader: myRank === 1, weekChange: average - group.lastWeekAverage };
}

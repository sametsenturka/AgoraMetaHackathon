import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DeltaChip } from '@/ui/components';
import { C, F, RADIUS, typo } from '@/ui/theme';

import { changeWords } from './text';

export interface RankItem {
  id: string;
  rank: number;
  name: string;
  /** Your own row: "Sen" on pale yellow. */
  me: boolean;
  score: number;
  /** Change since yesterday; no chip when unknown. */
  delta: number | null;
  /** Earned badges: a yellow "N rozet" pill before the change when above 0. */
  badges?: number;
  onPress?: () => void;
}

/** The ranking card of the Friends tab and the group page: rank, name, change chip, score. */
export function RankList({ items }: { items: readonly RankItem[] }) {
  // Large groups place you at, say, 141st: widen the rank column for three digits.
  const rankWidth = items.some((r) => r.rank >= 100) ? 30 : 20;
  return (
    <View style={styles.list}>
      {items.map((item, i) => (
        <RankRow key={item.id} item={item} last={i === items.length - 1} rankWidth={rankWidth} />
      ))}
    </View>
  );
}

function RankRow({ item, last, rankWidth }: { item: RankItem; last: boolean; rankWidth: number }) {
  const name = item.me ? 'You' : item.name;
  const strong = item.me ? styles.strong : null;
  const label = [
    `${item.rank}. ${name}`,
    `${item.score} points`,
    item.delta === null ? null : changeWords(item.delta),
    item.badges ? `${item.badges} ${item.badges === 1 ? 'badge' : 'badges'}` : null,
  ]
    .filter(Boolean)
    .join(', ');
  const content = (
    <>
      <Text style={[typo.body, styles.rank, { width: rankWidth }, strong]}>{item.rank}</Text>
      <Text style={[typo.body, styles.name, strong]} numberOfLines={1}>
        {name}
      </Text>
      {item.badges ? (
        <View style={styles.badges}>
          <Text style={styles.badgesText}>{item.badges} {item.badges === 1 ? 'badge' : 'badges'}</Text>
        </View>
      ) : null}
      {item.delta !== null ? <DeltaChip value={item.delta} /> : null}
      <Text style={[typo.body, styles.score, strong]}>{item.score}</Text>
    </>
  );
  const rowStyle = [styles.row, !last && styles.line, item.me && styles.me];
  return item.onPress ? (
    <Pressable
      onPress={item.onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens their profile"
      style={({ pressed }) => [rowStyle, pressed && { opacity: 0.6 }]}>
      {content}
    </Pressable>
  ) : (
    <View style={rowStyle} accessible accessibilityLabel={label}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: 1, borderColor: C.line, borderRadius: RADIUS.card, backgroundColor: C.card, paddingHorizontal: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 8 },
  line: { borderBottomWidth: 1, borderBottomColor: C.line },
  me: { backgroundColor: C.paleYellow, borderRadius: 8 },
  strong: { fontFamily: F.semibold },
  rank: { color: C.mute, fontVariant: ['tabular-nums'] },
  name: { flex: 1, minWidth: 0 },
  badges: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: C.yellow },
  badgesText: { fontFamily: F.semibold, fontSize: 12, lineHeight: 16, color: C.ink },
  score: { minWidth: 36, textAlign: 'right', fontVariant: ['tabular-nums'] },
});

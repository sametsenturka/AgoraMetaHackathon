import { StyleSheet, Text, View } from 'react-native';

import { Row, Small } from '@/ui/components';
import { C, S, typo } from '@/ui/theme';

export const ITEM_LABELS: Record<string, string> = {
  nutrition: 'Nutrition',
  activity: 'Activity',
  tobacco: 'Smoking',
  sleep: 'Sleep',
  water: 'Water',
  alcohol: 'Alcohol',
};

const ORDER = ['nutrition', 'activity', 'sleep', 'water', 'tobacco', 'alcohol'];

/** One closed day, item by item: how much of each part's points it earned. */
export function DayItems({ items }: { items: Record<string, number | null> }) {
  return (
    <View style={{ gap: S.sm }}>
      {ORDER.filter((k) => k in items).map((k) => {
        const v = items[k];
        return (
          <Row key={k} gap={S.sm}>
            <Text style={styles.name}>{ITEM_LABELS[k]}</Text>
            <View style={styles.track}>{v !== null && <View style={[styles.fill, { width: `${Math.max(2, Math.round(v * 100))}%` }]} />}</View>
            <Small style={styles.value}>{v === null ? 'not logged' : `${Math.round(v * 100)}%`}</Small>
          </Row>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  name: { ...typo.body, width: 76, fontSize: 14 },
  track: { flex: 1, height: 6, backgroundColor: C.track, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: C.ink, borderRadius: 3 },
  value: { width: 72, textAlign: 'right', fontVariant: ['tabular-nums'] },
});

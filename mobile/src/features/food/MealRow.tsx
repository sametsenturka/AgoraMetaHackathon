import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { MealDoc, WithId } from '@/data/types';
import { clock } from '@/lib/dates';
import { n0 } from '@/lib/format';
import { Row, Tag } from '@/ui/components';
import { C, F, S, typo } from '@/ui/theme';

import { mealTime } from './data';
import { foodList } from './names';

/** A logged meal on the Yemek tab: slot, time, foods and kcal. A long press asks to delete it. */
export function MealRow({ slot, meal, last, onDelete }: { slot: string; meal: WithId<MealDoc>; last: boolean; onDelete: () => void }) {
  const time = clock(mealTime(meal));
  const foods = foodList(meal.items);
  const sample = meal.source === 'mock';
  return (
    <Pressable
      onLongPress={onDelete}
      accessibilityRole="button"
      accessibilityLabel={`${slot} ${time}: ${foods}, ${n0(meal.totalKcal)} kcal${sample ? ', sample estimate' : ''}`}
      accessibilityHint="Press and hold to delete"
      accessibilityActions={[{ name: 'delete', label: 'Delete meal' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'delete') onDelete();
      }}
      style={({ pressed }) => [styles.row, !last && styles.line, pressed && { opacity: 0.7 }]}>
      <View style={styles.thumb}>{meal.photo ? <Image source={{ uri: meal.photo }} style={styles.photo} resizeMode="cover" /> : null}</View>
      <View style={styles.body}>
        <Row gap={6}>
          <Text style={typo.bodySemibold}>
            {slot} <Text style={styles.time}>{time}</Text>
          </Text>
          {sample ? <Tag label="Sample" /> : null}
        </Row>
        <Text style={styles.foods} numberOfLines={2}>
          {foods}
        </Text>
      </View>
      <Text style={styles.kcal}>{n0(meal.totalKcal)} kcal</Text>
    </Pressable>
  );
}

/** A slot with nothing logged yet: "Not logged yet" and "+ Add". */
export function EmptySlotRow({ slot, addLabel, last, onAdd }: { slot: string; addLabel: string; last: boolean; onAdd: () => void }) {
  return (
    <View style={[styles.row, !last && styles.line]}>
      <View style={styles.thumbEmpty} />
      <View style={styles.body}>
        <Text style={typo.bodySemibold}>{slot}</Text>
        <Text style={styles.foods}>Not logged yet</Text>
      </View>
      <Pressable
        onPress={onAdd}
        accessibilityRole="button"
        accessibilityLabel={addLabel}
        hitSlop={{ left: 12, right: 12 }}
        style={({ pressed }) => [styles.add, pressed && { opacity: 0.6 }]}>
        <Text style={typo.bodySemibold}>+ Add</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 64, paddingVertical: S.sm },
  line: { borderBottomWidth: 1, borderBottomColor: C.line },
  thumb: { width: 44, height: 44, borderRadius: 8, backgroundColor: C.track, overflow: 'hidden' },
  photo: { width: 44, height: 44 },
  thumbEmpty: { width: 44, height: 44, borderRadius: 8, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.faint },
  body: { flex: 1, minWidth: 0 },
  // Nested in the 15/20 title, so no line height of its own.
  time: { fontFamily: F.regular, fontSize: 13, color: C.mute },
  foods: { ...typo.small, fontVariant: ['tabular-nums'] },
  kcal: { ...typo.body, fontVariant: ['tabular-nums'] },
  add: { minHeight: 44, justifyContent: 'center' },
});

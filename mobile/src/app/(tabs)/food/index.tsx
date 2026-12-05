import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { mealDate, saveMeal, watchMealsSince, watchTodayMeals } from '@/data/meals';
import type { MealDoc, WithId } from '@/data/types';
import { useLive } from '@/data/useLive';
import { confirmDelete } from '@/features/food/confirm';
import { deleteMeal, favoriteMeals, mealTime, SLOTS, slotOf } from '@/features/food/data';
import type { Favorite, Slot } from '@/features/food/data';
import { EmptySlotRow, MealRow } from '@/features/food/MealRow';
import { clip, foodList } from '@/features/food/names';
import { useToday } from '@/lib/useToday';
import { useSignedIn } from '@/lib/auth';
import { fromIso, longDate } from '@/lib/dates';
import { friendlyError } from '@/lib/errors';
import { n0 } from '@/lib/format';
import { macros } from '@/services/portions';
import { recordActivity } from '@/services/scoring';
import { Button, Chip, ListCard, Notice, Row, Screen, Section, useFlash } from '@/ui/components';
import { C, F, num, S, typo } from '@/ui/theme';

/** The Yemek tab: today's kcal and macros, the day's meals by slot, and one-tap repeats of frequent meals. */
export default function FoodScreen() {
  const router = useRouter();
  const { uid, profile } = useSignedIn();
  const today = useToday();
  const todayMeals = useLive(`${uid}:${today}`, watchTodayMeals(uid), []);
  const history = useLive(`${uid}:${today}:30`, watchMealsSince(uid, 30), []);
  const [repeating, setRepeating] = useState<string | null>(null);
  // Blocks a second tap before the chips re-render as disabled: it would save the meal twice.
  const repeatLock = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [flashNode, flash] = useFlash();

  const meals = todayMeals.data.filter((m) => mealDate(m) === today).sort((a, b) => mealTime(a).getTime() - mealTime(b).getTime());
  // Without today's meals (loading, or the read failed) a 0 would be a made-up total.
  const known = !todayMeals.loading && !todayMeals.error;
  const kcal = meals.reduce((sum, m) => sum + m.totalKcal, 0);
  const { protein, carbs, fat } = macros(meals.flatMap((m) => m.items));
  const rows = SLOTS.flatMap((slot): { slot: Slot; meal: WithId<MealDoc> | null }[] => {
    const inSlot = meals.filter((m) => slotOf(mealTime(m)) === slot.id);
    return inSlot.length ? inSlot.map((meal) => ({ slot, meal })) : [{ slot, meal: null }];
  });
  const favorites = favoriteMeals(history.data);

  const askDelete = (meal: WithId<MealDoc>) =>
    confirmDelete('Delete this meal?', `${foodList(meal.items)} (${n0(meal.totalKcal)} kcal) will be removed from today's meals. This can't be undone.`, async () => {
      setError(null);
      try {
        await deleteMeal(uid, meal.id);
        flash('Meal deleted');
      } catch (e) {
        setError(friendlyError(e));
      }
    });

  const repeat = async ({ key, meal }: Favorite) => {
    if (repeatLock.current) return;
    repeatLock.current = true;
    setRepeating(key);
    setError(null);
    try {
      // Saved as the person's own entry, except that values from the offline sample stay marked as a sample.
      await saveMeal(uid, {
        photo: null,
        items: meal.items,
        totalKcal: meal.totalKcal,
        source: meal.source === 'mock' ? 'mock' : 'manual',
        model: null,
        totals: meal.totals ?? null,
      });
    } catch (e) {
      setError(friendlyError(e));
      setRepeating(null);
      repeatLock.current = false;
      return;
    }
    let badges: string[] = [];
    try {
      badges = await recordActivity(uid, { type: 'meal_logged', meta: { kcal: meal.totalKcal } }, profile?.badges ?? []);
    } catch {
      // The meal is saved; missing XP is not worth an error message.
    }
    setRepeating(null);
    repeatLock.current = false;
    flash(`Added: ${foodList(meal.items, 'and')} · ${n0(meal.totalKcal)} kcal${badges.length ? ` · New badge: ${badges.join(', ')}` : ''}`);
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen gap={S.xl} contentStyle={{ paddingTop: S.xl }}>
        <View style={styles.head}>
          <Text style={typo.bodySemibold} accessibilityRole="header">
            Food
          </Text>
          <Text style={typo.small}>{longDate(fromIso(today))}</Text>
        </View>

        <View style={{ gap: S.xs }}>
          <Text style={styles.kcal}>
            {known ? n0(kcal) : '–'}
            <Text style={styles.kcalUnit}>{'  '}kcal today</Text>
          </Text>
          <Text style={styles.macros}>
            {todayMeals.loading
              ? 'Loading meals…'
              : todayMeals.error
                ? 'Could not load meals.'
                : `Protein ${n0(protein)} g · Carbs ${n0(carbs)} g · Fat ${n0(fat)} g`}
          </Text>
        </View>

        <Row gap={S.sm}>
          <Button label="Take photo" onPress={() => router.push('/camera')} style={{ flex: 1 }} />
          <Button label="Type it in" variant="outline" onPress={() => router.push({ pathname: '/chat', params: { intent: 'log' } })} style={{ flex: 1 }} />
        </Row>

        {error ? <Notice tone="error">{error}</Notice> : null}

        <Section title="Today's meals">
          {todayMeals.error ? (
            <Notice tone="error">{friendlyError(todayMeals.error)}</Notice>
          ) : (
            <ListCard>
              {todayMeals.loading ? (
                <View style={styles.loading}>
                  <ActivityIndicator color={C.ink} accessibilityLabel="Loading meals" />
                </View>
              ) : (
                rows.map(({ slot, meal }, i) =>
                  meal ? (
                    <MealRow key={meal.id} slot={slot.label} meal={meal} last={i === rows.length - 1} onDelete={() => askDelete(meal)} />
                  ) : (
                    <EmptySlotRow key={slot.id} slot={slot.label} addLabel={slot.addLabel} last={i === rows.length - 1} onAdd={() => router.push('/camera')} />
                  ),
                )
              )}
            </ListCard>
          )}
        </Section>

        {history.error && !todayMeals.error ? (
          <Section title="Your usuals, one tap away">
            <Notice tone="error">{friendlyError(history.error)}</Notice>
          </Section>
        ) : favorites.length ? (
          <Section title="Your usuals, one tap away">
            <Row gap={S.sm} style={{ flexWrap: 'wrap' }}>
              {favorites.map((f) => (
                <Chip
                  key={f.key}
                  label={`+ ${clip(foodList(f.meal.items, 'and'))}`}
                  onPress={() => repeat(f)}
                  disabled={repeating !== null}
                  accessibilityLabel={`Add again: ${foodList(f.meal.items, 'and')}, ${n0(f.meal.totalKcal)} kcal`}
                  style={{ paddingHorizontal: 14 }}
                />
              ))}
            </Row>
          </Section>
        ) : null}
      </Screen>
      {flashNode}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  kcal: { ...num(64, 'extrabold'), lineHeight: 64, letterSpacing: -2 },
  // No lineHeight here: the nested unit shares the big number's line (as in Tile).
  kcalUnit: { fontFamily: F.regular, fontSize: 15, letterSpacing: 0, color: C.mute },
  macros: { ...typo.small, fontVariant: ['tabular-nums'] },
  loading: { minHeight: 64, alignItems: 'center', justifyContent: 'center' },
});

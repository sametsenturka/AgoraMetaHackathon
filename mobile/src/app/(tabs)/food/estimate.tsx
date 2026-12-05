import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { saveMeal } from '@/data/meals';
import { dishName } from '@/features/food/names';
import { PortionStepper } from '@/features/food/PortionStepper';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { n0 } from '@/lib/format';
import { estimateMealText } from '@/services/ai';
import type { EstimatedItem } from '@/services/ai';
import { hasPortion, portionLabel, scaleItem, stepAmount, totalsOf } from '@/services/portions';
import { recordActivity } from '@/services/scoring';
import { clearDraft, currentDraft } from '@/state/mealDraft';
import { BackLink, Button, Card, EmptyState, Field, H2, ListCard, Notice, Row, Screen, Small, Tag } from '@/ui/components';
import { Glyph } from '@/ui/icons';
import { C, num, PAD, S, typo } from '@/ui/theme';

/**
 * One food of the estimate. `base` is its name without the portion; rescaled names are rebuilt from it.
 * `estimated` is the item as the estimate gave it: every portion is scaled from it, so stepping up and down does not drift by rounding.
 */
interface Line {
  key: string;
  base: string;
  estimated: EstimatedItem;
  item: EstimatedItem;
}

const toLines = (items: readonly EstimatedItem[], prefix: string): Line[] =>
  items.map((item, i) => ({ key: `${prefix}${i}`, base: dishName(item.name), estimated: item, item }));

/** Öğün tahmini: the foods found in the photo (or the typed meal), portions to fix, then saved to today. */
export default function MealEstimateScreen() {
  const router = useRouter();
  const { uid, profile } = useSignedIn();
  const [draft] = useState(currentDraft);
  const [estimate, setEstimate] = useState<{ model: string; notes: string[]; emptyNote: string | null } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  /** The text of the open "+ Add food" field; null while it is closed. */
  const [addText, setAddText] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Block a second tap before the buttons re-render as busy: a duplicate would save the meal, or add the foods, twice.
  const saveLock = useRef(false);
  const addLock = useRef(false);

  useEffect(() => {
    if (!draft) return;
    let live = true;
    draft.estimate.then(
      (e) => {
        if (!live) return;
        setLines(toLines(e.items, 'e'));
        // A photo with nothing found says so in the empty list, so the line goes once foods are added by hand.
        const found = e.items.length > 0;
        setEstimate({ model: e.model, notes: e.note && found ? [e.note] : [], emptyNote: found ? null : (e.note ?? null) });
      },
      (e) => {
        if (live) setLoadError(friendlyError(e));
      },
    );
    return () => {
      live = false;
    };
  }, [draft]);

  const items = lines.map((l) => l.item);
  const total = Math.round(items.reduce((sum, i) => sum + i.kcal, 0));
  const sample = estimate?.model === 'mock';
  const photo = draft?.photo ?? null;

  const retake = () => {
    if (draft && currentDraft()?.id === draft.id) clearDraft();
    if (router.canGoBack()) router.back();
    router.push('/camera');
  };

  const step = (key: string, dir: 1 | -1) =>
    setLines((ls) =>
      ls.flatMap((l) => {
        if (l.key !== key) return [l];
        const amount = stepAmount(l.item, dir);
        // Below the smallest portion the food goes away; above the largest nothing changes.
        if (amount === null) return dir === -1 ? [] : [l];
        // Always scaled from the first estimate, so stepping down and back up does not drift.
        const scaled = scaleItem(l.estimated, amount);
        return [{ ...l, item: { ...scaled, name: `${l.base}, ${portionLabel(scaled)}` } }];
      }),
    );

  const addFood = async () => {
    const text = (addText ?? '').trim();
    if (!text || addLock.current) return;
    addLock.current = true;
    setAdding(true);
    setAddError(null);
    try {
      const e = await estimateMealText(text);
      if (e.items.length === 0) {
        setAddError(`“${text}” is not in the food table. Try another name.`);
        return;
      }
      setLines((ls) => [...ls, ...toLines(e.items, `a${Date.now()}-`)]);
      const note = e.note;
      if (note) setEstimate((s) => (s && !s.notes.includes(note) ? { ...s, notes: [...s.notes, note] } : s));
      setAddText(null);
    } catch (err) {
      setAddError(friendlyError(err));
    } finally {
      addLock.current = false;
      setAdding(false);
    }
  };

  const save = async () => {
    if (!draft || !estimate || items.length === 0 || saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      await saveMeal(uid, {
        // The thumbnail, not the full photo: Yemek and You read a month of meals at once.
        photo: photo?.thumb ?? null,
        items,
        totalKcal: total,
        source: sample ? 'mock' : 'ai',
        model: estimate.model,
        totals: totalsOf(items),
      });
    } catch (e) {
      setSaveError(friendlyError(e));
      setSaving(false);
      saveLock.current = false;
      return;
    }
    let badges: string[] = [];
    try {
      badges = await recordActivity(uid, { type: 'meal_logged', meta: { kcal: total } }, profile?.badges ?? []);
    } catch {
      // The meal is saved; missing XP is not worth keeping the person here.
    }
    if (currentDraft()?.id === draft.id) clearDraft();
    if (badges.length) Alert.alert('New badge', badges.join(', '));
    if (router.canGoBack()) router.back();
    else router.replace('/food');
  };

  if (!draft) {
    return (
      <Screen gap={S.lg} contentStyle={{ paddingTop: S.md }}>
        <BackLink label="Food" />
        <EmptyState
          title="Take a photo of a meal first"
          body="The estimate is worked out from a photo of your plate."
          action={<Button label="Take photo" icon="camera" onPress={retake} style={{ alignSelf: 'stretch' }} />}
        />
      </Screen>
    );
  }

  const intro = sample
    ? `The server is not connected, so these foods and values are a sample; they were not read from your ${photo ? 'plate' : 'note'}.`
    : photo
      ? 'If a portion is wrong, fix it here instead of retaking. Values come from the food table.'
      : 'If a portion is wrong, fix it here. Values come from the food table.';

  const closeAdd = () => {
    setAddText(null);
    setAddError(null);
  };

  // The open "+ Add food" field takes the save button's place in the footer, which rides the keyboard:
  // under the list it would sit behind the keyboard, as the page does not scroll to a focused field.
  let footer: ReactNode = null;
  if (estimate && addText !== null) {
    footer = (
      <View style={styles.footer}>
        {addError ? <Notice tone="error">{addError}</Notice> : null}
        <Row gap={S.sm}>
          <View style={{ flex: 1 }}>
            <Field
              value={addText}
              onChangeText={setAddText}
              placeholder="E.g. 1 bowl of yogurt"
              accessibilityLabel="Food to add"
              autoFocus
              editable={!adding}
              returnKeyType="done"
              onSubmitEditing={addFood}
            />
          </View>
          <Button label="Add" size="md" onPress={addFood} loading={adding} disabled={!addText.trim()} style={{ height: 48 }} />
          <Pressable
            onPress={closeAdd}
            disabled={adding}
            accessibilityRole="button"
            accessibilityLabel="Cancel adding food"
            style={({ pressed }) => [styles.close, (pressed || adding) && { opacity: 0.4 }]}>
            <Glyph name="close" size={20} color={C.mute} />
          </Pressable>
        </Row>
      </View>
    );
  } else if (estimate) {
    footer = (
      <View style={styles.footer}>
        {saveError ? <Notice tone="error">{saveError}</Notice> : null}
        <Button label="Save to today" onPress={save} loading={saving} disabled={items.length === 0} style={{ height: 48 }} />
      </View>
    );
  }

  return (
    <Screen gap={S.lg} contentStyle={{ paddingTop: S.md }} footer={footer}>
      {photo ? <BackLink label="Retake" onPress={retake} /> : <BackLink label="Back" />}
      <Row gap={S.sm}>
        <H2>Meal estimate</H2>
        {sample ? (
          <View>
            <Tag label="Sample estimate" />
          </View>
        ) : null}
      </Row>

      {loadError ? (
        <>
          <Notice tone="error">{loadError}</Notice>
          <Button label={photo ? 'Retake' : 'Take photo'} icon="camera" onPress={retake} />
        </>
      ) : !estimate ? (
        <Card style={styles.loading}>
          {photo ? <Image source={{ uri: photo.uri }} style={styles.thumb} resizeMode="cover" /> : null}
          <ActivityIndicator color={C.ink} />
          <Text style={[typo.body, { flex: 1 }]} accessibilityLiveRegion="polite">
            {photo ? 'Looking at your plate…' : 'Reading your note…'}
          </Text>
        </Card>
      ) : (
        <>
          <View style={styles.intro}>
            {photo ? (
              <Image
                source={{ uri: photo.uri }}
                style={styles.photo}
                resizeMode="cover"
                accessible
                accessibilityRole="image"
                accessibilityLabel="Photo of the meal"
              />
            ) : null}
            <Small style={{ flex: 1 }}>{intro}</Small>
          </View>

          {lines.length ? (
            <ListCard>
              {lines.map((line, i) => (
                <FoodLine key={line.key} line={line} last={i === lines.length - 1} onStep={step} />
              ))}
            </ListCard>
          ) : (
            <Card>
              <Small>{estimate.emptyNote ?? 'No foods in the list.'} You can add them below.</Small>
            </Card>
          )}

          {/* The offline sample's note only repeats the line above. */}
          {!sample && estimate.notes.length ? <Notice>{estimate.notes.join(' ')}</Notice> : null}

          {addText === null ? (
            <Pressable
              onPress={() => {
                setAddText('');
                setAddError(null);
              }}
              accessibilityRole="button"
              accessibilityLabel="Add food"
              style={({ pressed }) => [styles.addLink, pressed && { opacity: 0.6 }]}>
              <Text style={typo.bodySemibold}>+ Add food</Text>
            </Pressable>
          ) : null}

          <View style={styles.total}>
            <Text style={typo.bodySemibold}>Total</Text>
            <Text style={num(20, 'bold')}>{n0(total)} kcal</Text>
          </View>
        </>
      )}
    </Screen>
  );
}

/** A food with its kcal and, when it has a portion, the − portion + stepper. */
function FoodLine({ line, last, onStep }: { line: Line; last: boolean; onStep: (key: string, dir: 1 | -1) => void }) {
  const portion = hasPortion(line.item);
  return (
    <View style={[styles.line, !last && styles.lineBorder]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        {/* Without a portion (the offline sample) the name keeps its amount: "Ayran, 250 ml". */}
        <Text style={typo.body}>{portion ? line.base : line.item.name}</Text>
        <Text style={styles.kcal}>{n0(line.item.kcal)} kcal</Text>
      </View>
      {portion ? (
        <PortionStepper
          name={line.base}
          label={portionLabel(line.item)}
          removes={stepAmount(line.item, -1) === null}
          incDisabled={stepAmount(line.item, 1) === null}
          onDec={() => onStep(line.key, -1)}
          onInc={() => onStep(line.key, 1)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flexDirection: 'row', alignItems: 'center' },
  thumb: { width: 56, height: 56, borderRadius: 8, backgroundColor: C.track },
  intro: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  photo: { width: 72, height: 72, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.track },
  line: { flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 64, paddingVertical: S.sm },
  lineBorder: { borderBottomWidth: 1, borderBottomColor: C.line },
  kcal: { ...typo.small, fontVariant: ['tabular-nums'] },
  addLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: S.xs },
  footer: { paddingHorizontal: PAD, paddingTop: S.sm, paddingBottom: S.md, gap: S.sm },
});

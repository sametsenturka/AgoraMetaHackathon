import { useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';

import { saveMeal, watchTodayMeals } from '@/data/meals';
import { useLive } from '@/data/useLive';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { aiMode, estimateMeal } from '@/services/ai';
import type { MealEstimate } from '@/services/ai';
import { pickImage } from '@/services/media';
import type { PickedImage } from '@/services/media';
import { recordActivity } from '@/services/scoring';
import { Card, Ghost, H1, H3, Mono, Notice, Pill, Row, Screen, Small, useFlash } from '@/ui/components';
import { C, S } from '@/ui/theme';

const CONFIDENCE: Record<MealEstimate['confidence'], string> = { low: 'low confidence', medium: 'medium confidence', high: 'high confidence' };

/** Meal or drink photo → calories and nutrition; saved meals count towards today's score. */
export default function SnapScreen() {
  const { uid, profile } = useSignedIn();
  const meals = useLive(uid, watchTodayMeals(uid), []);
  const [photo, setPhoto] = useState<PickedImage | null>(null);
  const [estimate, setEstimate] = useState<MealEstimate | null>(null);
  const [busy, setBusy] = useState<'pick' | 'estimate' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flashNode, flash] = useFlash();

  const pick = async (source: 'camera' | 'library') => {
    setError(null);
    setBusy('pick');
    try {
      const image = await pickImage(source);
      if (!image) return;
      setPhoto(image);
      setEstimate(null);
      setBusy('estimate');
      setEstimate(await estimateMeal({ base64: image.base64, mimeType: 'image/jpeg' }));
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (!estimate) return;
    setBusy('save');
    setError(null);
    try {
      await saveMeal(uid, {
        photo: photo?.uri ?? null,
        items: estimate.items,
        totalKcal: estimate.totalKcal,
        source: estimate.model === 'mock' ? 'mock' : 'ai',
        model: estimate.model,
        totals: estimate.totals ?? null,
      });
      const fresh = await recordActivity(uid, { type: 'meal_logged', meta: { kcal: estimate.totalKcal } }, profile?.badges ?? []);
      flash(fresh.length ? 'Badge earned: ' + fresh.join(', ') : 'Added to today');
      setPhoto(null);
      setEstimate(null);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const todayKcal = meals.data.reduce((s, m) => s + m.totalKcal, 0);

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <View style={{ gap: 6 }}>
          <Mono>Meal</Mono>
          <H1>What's on your plate?</H1>
          <Small>
            {aiMode === 'mock'
              ? 'Take a photo of a food or drink. The server is not connected, so the values are a sample estimate.'
              : 'Take a photo of a food or drink; its calories and nutrients count toward today\'s score.'}
          </Small>
        </View>

        <Row style={{ flexWrap: 'wrap' }}>
          <Pill label="Take photo" onPress={() => pick('camera')} disabled={busy !== null} />
          <Ghost label="Choose from gallery" onPress={() => pick('library')} disabled={busy !== null} />
        </Row>

        {error && <Notice tone="error">{error}</Notice>}

        {photo && (
          <Card>
            <Image source={{ uri: photo.uri }} style={styles.photo} resizeMode="cover" />
            {busy === 'estimate' && (
              <Row>
                <ActivityIndicator color={C.acc} />
                <Small>Calculating…</Small>
              </Row>
            )}
            {estimate && (
              <View style={{ gap: S.sm }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <H3>{estimate.totalKcal} kcal</H3>
                  <Mono>{CONFIDENCE[estimate.confidence]}</Mono>
                </Row>
                {estimate.items.map((item) => (
                  <Row key={item.name} style={styles.item}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Small>
                      P {Math.round(item.protein)} · K {Math.round(item.carbs)} · Y {Math.round(item.fat)} g
                    </Small>
                    <Text style={styles.itemKcal}>{Math.round(item.kcal)}</Text>
                  </Row>
                ))}
                {estimate.note && <Small>{estimate.note}</Small>}
                {estimate.items.length > 0 && <Pill label="Add to today" onPress={save} loading={busy === 'save'} />}
              </View>
            )}
          </Card>
        )}

        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <H3>Today</H3>
            <Text style={styles.total}>{todayKcal} kcal</Text>
          </Row>
          {meals.error && <Notice tone="error">{friendlyError(meals.error)}</Notice>}
          {meals.data.length === 0 && !meals.loading && <Small>No meals today yet.</Small>}
          {meals.data.map((m) => (
            <Row key={m.id} gap={S.md}>
              {m.photo ? <Image source={{ uri: m.photo }} style={styles.thumb} /> : <View style={[styles.thumb, { backgroundColor: C.soft }]} />}
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName} numberOfLines={1}>
                  {m.items.map((i) => i.name).join(', ')}
                </Text>
                <Small>
                  {m.createdAt?.toDate().toTimeString().slice(0, 5)} · {m.source === 'mock' ? 'sample estimate' : 'estimate'}
                </Small>
              </View>
              <Text style={styles.itemKcal}>{m.totalKcal}</Text>
            </Row>
          ))}
        </Card>
      </Screen>
      {flashNode}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 6, backgroundColor: C.soft },
  item: { justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.sm, gap: S.sm },
  itemName: { flex: 1, fontSize: 15, color: C.ink },
  itemKcal: { minWidth: 48, textAlign: 'right', fontSize: 15, color: C.ink, fontVariant: ['tabular-nums'] },
  total: { fontSize: 19, color: C.acc, fontVariant: ['tabular-nums'] },
  thumb: { width: 44, height: 44, borderRadius: 6 },
});

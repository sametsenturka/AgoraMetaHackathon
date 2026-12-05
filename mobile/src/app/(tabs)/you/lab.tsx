import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useLabUpload } from '@/features/you/useLabUpload';
import { fromIso, fullDate } from '@/lib/dates';
import { signed } from '@/lib/format';
import { LAB_POINTS, LAB_STATUS_LABEL, lastLab } from '@/services/labs';
import type { LabStatus } from '@/services/labs';
import { BackLink, Button, EmptyState, H2, ListCard, ListRow, Notice, Screen, Small, Tag } from '@/ui/components';
import { C, num, S, typo } from '@/ui/theme';

/** The design's status chips: outlined when normal, yellow when borderline, black at risk. */
const STATUS_TONE: Record<LabStatus, 'outline' | 'yellow' | 'ink'> = { normal: 'outline', borderline: 'yellow', risk: 'ink' };

export default function LabScreen() {
  const router = useRouter();
  const [result, setResult] = useState(lastLab);
  const lab = useLabUpload(setResult);

  if (!result) {
    return (
      <Screen gap={S.md} contentStyle={{ paddingTop: S.md }}>
        <BackLink label="Today" />
        <H2>Your test results</H2>
        <EmptyState
          title="No tests yet"
          body={`Upload your blood test PDF. Test reading is not connected yet, so for now you'll see a sample result. Once connected, a test will earn up to ${LAB_POINTS.max} points.`}
          action={<Button label="Upload PDF" variant="outline" size="md" icon="file" onPress={lab.upload} loading={lab.busy} accessibilityLabel="Upload blood test PDF" />}
        />
        {lab.error ? <Notice tone="error">{lab.error}</Notice> : null}
      </Screen>
    );
  }

  const { points } = result;
  const meta = [fullDate(fromIso(result.date)), result.fasting ? 'fasting' : null, `valid ${result.validDays} days`].filter(Boolean).join(' · ');

  return (
    <Screen gap={S.md} contentStyle={{ paddingTop: S.md, flexGrow: 1 }}>
      <BackLink label="Today" />
      {result.sample ? (
        <Notice>{`Sample result. Test reading is not connected yet: ${result.fileName ?? 'your file'} was not read and your score did not change.`}</Notice>
      ) : null}

      <View style={styles.block}>
        <H2>Your test results</H2>
        <Text style={typo.small}>{meta}</Text>
      </View>

      <View style={styles.block}>
        <View style={styles.totalRow}>
          <Text style={styles.total}>+{points.total}</Text>
          <Text style={[typo.body, { color: C.mute }]}>
            / {points.max} points{result.sample ? ' it would earn' : ''}
          </Text>
        </View>
        <Text style={[typo.small, styles.tabular]}>
          Upload {points.upload} · Values {points.values} · Improvement {points.improvement}
          {result.firstTest ? ' (first test)' : ''}
        </Text>
      </View>

      <ListCard>
        {result.values.map((v, i) => (
          <ListRow
            key={v.id}
            minHeight={52}
            // 7 + 20 + 2 + 16 + 7: the design's 52px row with ListRow's 2px gap under the title.
            style={{ paddingVertical: 7 }}
            last={i === result.values.length - 1}
            title={v.label}
            subtitle={<Text style={[typo.small, styles.tabular, { lineHeight: 16 }]}>{v.display}</Text>}
            right={
              <>
                {/* Tag aligns itself to the top; the wrapper keeps it centred in the row. */}
                <View>
                  <Tag label={LAB_STATUS_LABEL[v.status]} tone={STATUS_TONE[v.status]} />
                </View>
                <Text style={[typo.bodySemibold, styles.tabular, styles.points]}>{signed(v.points)}</Text>
              </>
            }
          />
        ))}
      </ListCard>

      {result.tip ? (
        <Notice tone="tip" title={result.tip.title}>
          {result.tip.body}
        </Notice>
      ) : null}
      <Small>Not medical advice. Talk to your doctor about your results.</Small>

      <View style={styles.grow} />
      <Button label="Back to Today" onPress={() => (router.canGoBack() ? router.back() : router.replace('/you'))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: 4 },
  totalRow: { flexDirection: 'row', alignItems: 'baseline', gap: S.sm },
  total: { ...num(48, 'extrabold'), lineHeight: 48, letterSpacing: -1.5 },
  tabular: { fontVariant: ['tabular-nums'] },
  points: { width: 28, textAlign: 'right' },
  grow: { flexGrow: 1 },
});

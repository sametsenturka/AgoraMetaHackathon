import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';

import { DayItems } from '@/components/DayItems';
import { n0 } from '@/lib/format';
import { describeEntry } from '@/services/insights';
import { foodName } from '@/services/portions';
import { Button, Chip } from '@/ui/components';
import { C, F, RADIUS, typo } from '@/ui/theme';

import type { ConfirmMessage, FollowUpMessage, Message } from './store';

export function UserBubble({ text }: { text: string }) {
  return (
    <View style={[styles.bubble, styles.user]}>
      <Text style={[styles.text, { color: C.white }]}>{text}</Text>
    </View>
  );
}

/** The assistant's bubble; `wide` takes 85% of the width for cards and choices. */
export function BotBubble({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return <View style={[styles.bubble, styles.bot, wide && styles.wide]}>{children}</View>;
}

function BotText({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.text, style]}>{children}</Text>;
}

export function TypingBubble() {
  return (
    <View style={[styles.bubble, styles.bot]} accessible accessibilityLabel="Typing a reply" accessibilityLiveRegion="polite">
      <Text style={[styles.text, { color: C.mute }]}>…</Text>
    </View>
  );
}

function ConfirmBubble({ message, onAdd, onFix }: { message: ConfirmMessage; onAdd: () => void; onFix: () => void }) {
  const { meal, state } = message;
  const items = meal?.items ?? [];
  const rows = [
    ...describeEntry(message.entry),
    ...items.map((i) => ({ label: foodName(i), value: `${n0(i.kcal)} kcal` })),
    ...(meal && items.length > 0 ? [{ label: 'Total', value: `${n0(meal.totalKcal)} kcal` }] : []),
  ];
  // After a partial save (the log added, the meal not) only Ekle is offered again.
  const started = Boolean(message.total || message.mealSaved);
  return (
    <BotBubble wide>
      <BotText>Shall I add these to today?</BotText>
      <View style={styles.card}>
        {rows.map((r, i) => (
          <View key={`${i}-${r.label}`} style={[styles.cardRow, i < rows.length - 1 && styles.cardLine]}>
            <Text style={[typo.body, { flexShrink: 1 }]} numberOfLines={1}>
              {r.label}
            </Text>
            <Text style={[typo.bodySemibold, styles.num]}>{r.value}</Text>
          </View>
        ))}
      </View>
      {meal?.note ? <Text style={typo.small}>{meal.note}</Text> : null}
      {state === 'added' || state === 'dismissed' ? (
        <Text style={typo.smallMedium}>{message.outcome}</Text>
      ) : (
        <View style={styles.actions}>
          <Button label="Add" size="md" onPress={onAdd} loading={state === 'adding'} style={{ flex: 1 }} accessibilityLabel="Add these to today" />
          <Button
            label="Edit"
            size="md"
            variant="outline"
            onPress={onFix}
            disabled={state === 'adding' || started}
            style={{ flex: 1 }}
            accessibilityLabel="Edit the note"
          />
        </View>
      )}
    </BotBubble>
  );
}

/** A survey question in the style of the evening notifications: the question in bold, then the options. */
function FollowUpBubble({ message, onChoose }: { message: FollowUpMessage; onChoose: (option: number) => void }) {
  return (
    <BotBubble wide>
      <View style={{ gap: 2 }}>
        <BotText style={{ fontFamily: F.bold }}>{message.question}</BotText>
        <BotText>One question so I can calculate your score more accurately.</BotText>
      </View>
      {message.state === 'answered' ? null : (
        <View style={styles.chips}>
          {message.options.map((option, i) => (
            <Chip key={option} label={option} onPress={() => onChoose(i)} active={message.chosen === i} disabled={message.state === 'busy'} />
          ))}
        </View>
      )}
    </BotBubble>
  );
}

/** One message of the conversation. */
export function MessageBubble({
  message,
  onAdd,
  onFix,
  onChoose,
  onStart,
}: {
  message: Message;
  onAdd: (id: string) => void;
  onFix: (id: string) => void;
  onChoose: (id: string, option: number) => void;
  onStart: () => void;
}) {
  switch (message.kind) {
    case 'user':
      return <UserBubble text={message.text} />;
    case 'text':
      return (
        <BotBubble>
          <BotText>{message.text}</BotText>
        </BotBubble>
      );
    case 'setup':
      return (
        <BotBubble>
          <BotText>{message.text}</BotText>
          <Button label="Go to the starter questions" size="md" onPress={onStart} />
        </BotBubble>
      );
    case 'closed':
      return (
        <BotBubble wide>
          <BotText>{message.text}</BotText>
          <View style={[styles.card, styles.cardPad]}>
            <DayItems items={message.items} />
          </View>
        </BotBubble>
      );
    case 'confirm':
      return <ConfirmBubble message={message} onAdd={() => onAdd(message.id)} onFix={() => onFix(message.id)} />;
    case 'followup':
      return <FollowUpBubble message={message} onChoose={(option) => onChoose(message.id, option)} />;
  }
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '85%', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18, gap: 12 },
  user: { alignSelf: 'flex-end', backgroundColor: C.ink, borderBottomRightRadius: 4 },
  bot: { alignSelf: 'flex-start', backgroundColor: C.track, borderBottomLeftRadius: 4 },
  wide: { width: '85%' },
  text: { ...typo.body, fontSize: 16, lineHeight: 24 },
  card: { paddingHorizontal: 12, borderWidth: 1, borderColor: C.line, borderRadius: RADIUS.card, backgroundColor: C.card },
  cardPad: { paddingVertical: 12 },
  cardRow: { height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  cardLine: { borderBottomWidth: 1, borderBottomColor: C.line },
  num: { fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

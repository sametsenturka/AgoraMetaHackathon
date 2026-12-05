import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ScrollViewInstance, TextInputInstance } from 'react-native';

import { watchDayLog } from '@/data/daylog';
import { useLive } from '@/data/useLive';
import { add, choose, fix, loadSetup, open, provide, send, withdraw } from '@/features/chat/assistant';
import { MessageBubble, TypingBubble } from '@/features/chat/Bubbles';
import { Composer } from '@/features/chat/Composer';
import { useChat } from '@/features/chat/store';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { watchDays } from '@/services/health';
import { BackLink, Chip, Notice, Screen } from '@/ui/components';
import { C, PAD, typo } from '@/ui/theme';

const WHY = 'Why did my score drop?';
const SUMMARY = 'Summarize this week';
const CLOSE = 'Close the day';

/**
 * The chat: questions about the score, notes to log (confirmed before saving), closing the day and
 * one survey question a day. Opened from Home with `q` (sent as the first message) or `intent=log`.
 */
export default function ChatScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string; intent?: string }>();
  const { uid, profile } = useSignedIn();
  const chat = useChat(uid);
  const days = useLive(uid, watchDays(uid), []);
  const log = useLive(uid, watchDayLog(uid), {});
  const [text, setText] = useState('');
  const input = useRef<TextInputInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const opened = useRef(false);

  useEffect(() => {
    loadSetup(uid);
  }, [uid]);

  useEffect(() => {
    if (!profile || days.loading || log.loading) return;
    const live = { uid, profile, days: days.data, todayLog: log.data };
    provide(live);
    return () => withdraw(live);
  }, [uid, profile, days.loading, days.data, log.loading, log.data]);

  // The params are handled once per opening; the conversation itself lives in the store.
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    open(uid, { q: params.q, intent: params.intent });
  }, [uid, params.q, params.intent]);

  const today = useToday();
  const canClose =
    Boolean(chat.setup) && profile?.healthScore !== undefined && !days.loading && !chat.closedToday && !days.data.some((d) => d.date === today);
  // In the evening closing the day comes first.
  const evening = new Date().getHours() >= 18;
  const chips = canClose ? (evening ? [CLOSE, WHY, SUMMARY] : [WHY, SUMMARY, CLOSE]) : [WHY, SUMMARY];
  const loadError = days.error ?? log.error;

  const submit = () => {
    send(uid, text);
    setText('');
  };

  const edit = (id: string) => {
    const note = fix(uid, id);
    if (note === null) return;
    setText(note);
    input.current?.focus();
  };

  return (
    <Screen
      scroll={false}
      edges={['top', 'bottom']}
      gap={0}
      contentStyle={styles.page}
      footer={
        <Composer
          value={text}
          onChangeText={setText}
          onSend={submit}
          placeholder="Ask, or tell me what you ate"
          inputRef={input}
          autoFocus={params.intent === 'log'}
          keepKeyboard
        />
      }>
      <View style={styles.header}>
        <View style={styles.side}>
          <BackLink label="Home" />
        </View>
        <Text style={typo.bodySemibold} accessibilityRole="header">
          Chat
        </Text>
        <View style={styles.side} />
      </View>
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={styles.messages}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        onLayout={() => scroll.current?.scrollToEnd({ animated: false })}>
        {loadError ? <Notice tone="error">{friendlyError(loadError)}</Notice> : null}
        {chat.setupError ? <Notice tone="error">{chat.setupError}</Notice> : null}
        {chat.messages.map((m) => (
          <MessageBubble
            key={m.id}
            message={m}
            onAdd={(id) => add(uid, id)}
            onFix={edit}
            onChoose={(id, option) => choose(uid, id, option)}
            onStart={() => router.push('/onboarding')}
          />
        ))}
        {chat.pending > 0 ? (
          <TypingBubble />
        ) : chat.setup !== null ? (
          <View style={styles.chips}>
            {chips.map((c) => (
              <Chip key={c} label={c} onPress={() => send(uid, c)} />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 },
  header: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: PAD, borderBottomWidth: 1, borderBottomColor: C.line },
  side: { flex: 1 },
  messages: { paddingVertical: 16, paddingHorizontal: PAD, gap: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

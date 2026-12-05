import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Composer } from '@/features/chat/Composer';
import { H1, Screen } from '@/ui/components';
import { C, typo } from '@/ui/theme';

const ASK_WHY = 'Why did my score drop this week?';
const ASK_NEXT = 'What would help most today?';

/** Home: one question and four ways in. Everything opens the chat, except the meal photo. */
export default function HomeScreen() {
  const router = useRouter();
  const [text, setText] = useState('');

  const ask = (q: string) => router.push({ pathname: '/chat', params: { q } });

  const send = () => {
    const q = text.trim();
    if (!q) return;
    ask(q);
    setText('');
  };

  const rows = [
    { label: ASK_WHY, onPress: () => ask(ASK_WHY) },
    { label: ASK_NEXT, onPress: () => ask(ASK_NEXT) },
    { label: 'Log what I ate and drank', onPress: () => router.push({ pathname: '/chat', params: { intent: 'log' } }) },
    { label: 'Snap a photo of my meal', onPress: () => router.push('/camera') },
  ];

  return (
    <Screen gap={24} contentStyle={styles.content} footer={<Composer value={text} onChangeText={setText} onSend={send} placeholder="Ask something" />}>
      <H1>What shall we talk about today?</H1>
      <View style={styles.list}>
        {rows.map((row) => (
          <Pressable
            key={row.label}
            onPress={row.onPress}
            accessibilityRole="button"
            accessibilityLabel={row.label}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
            <Text style={[styles.rowText, { flexShrink: 1 }]}>{row.label}</Text>
            <Text style={[styles.rowText, { color: C.mute }]} accessibilityElementsHidden importantForAccessibility="no">
              ›
            </Text>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', paddingTop: 20, paddingBottom: 20 },
  list: { borderTopWidth: 1, borderTopColor: C.line },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  rowText: { ...typo.body, lineHeight: 22 },
});

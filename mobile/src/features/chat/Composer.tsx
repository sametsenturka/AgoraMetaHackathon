import type { Ref } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextInputInstance } from 'react-native';

import { C, F, PAD, RADIUS, typo } from '@/ui/theme';

/** The servers read at most 500 characters of a meal note. */
const MAX_LENGTH = 500;

/** The message bar under Home and the chat: input, Gönder and the medical disclaimer. */
export function Composer({
  value,
  onChangeText,
  onSend,
  placeholder,
  inputRef,
  autoFocus,
  keepKeyboard,
}: {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  placeholder: string;
  inputRef?: Ref<TextInputInstance>;
  autoFocus?: boolean;
  /** Keep the keyboard open after sending (the chat); Home leaves for the chat instead. */
  keepKeyboard?: boolean;
}) {
  const empty = value.trim() === '';
  const submit = () => {
    if (!empty) onSend();
  };
  return (
    <View style={styles.bar}>
      <View style={styles.row}>
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={C.faint}
          accessibilityLabel="Your message"
          returnKeyType="send"
          submitBehavior={keepKeyboard ? 'submit' : 'blurAndSubmit'}
          onSubmitEditing={submit}
          autoFocus={autoFocus}
          maxLength={MAX_LENGTH}
          style={styles.input}
        />
        <Pressable
          onPress={submit}
          disabled={empty}
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: empty }}
          style={({ pressed }) => [styles.send, empty && { opacity: 0.4 }, pressed && { opacity: 0.7 }]}>
          <Text style={[typo.bodyMedium, { color: C.white }]}>Send</Text>
        </Pressable>
      </View>
      <Text style={typo.small}>Talks about habits. Ask a doctor about medication, doses and diagnosis.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingTop: 12, paddingHorizontal: PAD, paddingBottom: 20, gap: 8, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.bg },
  row: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    minWidth: 0,
    height: 48,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: C.faint,
    borderRadius: RADIUS.button,
    backgroundColor: C.card,
    fontFamily: F.regular,
    fontSize: 15,
    color: C.ink,
  },
  send: {
    height: 48,
    paddingHorizontal: 16,
    borderRadius: RADIUS.button,
    borderWidth: 1,
    borderColor: C.ink,
    backgroundColor: C.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

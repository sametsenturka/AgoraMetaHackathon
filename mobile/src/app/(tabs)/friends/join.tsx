import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { findGroupByCode, joinGroup, watchMyGroupIds } from '@/data/groups';
import { useLive } from '@/data/useLive';
import { InputField } from '@/features/friends/parts';
import { QrScanner } from '@/features/friends/QrScanner';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { BackLink, Button, H2, Notice, Screen, Small } from '@/ui/components';
import { C, PAD, S, typo } from '@/ui/theme';

/** Join a corporate group with its QR code or invite code, then open it. */
export default function JoinGroupScreen() {
  const router = useRouter();
  const { uid } = useSignedIn();
  const mine = useLive(uid, watchMyGroupIds(uid), [] as string[]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The camera reports a code many times a second: each new one is handled once.
  const lastScan = useRef<string | null>(null);
  const joining = useRef(false);

  /** Joins the group the text names (unless already a member) and opens it. */
  const join = async (text: string, notFound: string) => {
    const group = findGroupByCode(text);
    if (!group) {
      setError(notFound);
      return;
    }
    joining.current = true;
    setError(null);
    setBusy(true);
    try {
      if (!mine.data.includes(group.id)) await joinGroup(uid, group.id);
      router.replace({ pathname: '/friends/group/[id]', params: { id: group.id } });
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
      joining.current = false;
    }
  };

  const onScan = (data: string) => {
    if (joining.current || data === lastScan.current) return;
    lastScan.current = data;
    void join(data, 'This QR code does not belong to an Agora group.');
  };

  const submit = () => {
    if (joining.current || !code.trim()) return;
    void join(code, 'No group found with this code.');
  };

  return (
    <Screen
      contentStyle={{ paddingTop: S.md }}
      footer={
        <View style={styles.footer}>
          <Button label="Join" onPress={submit} loading={busy} disabled={!code.trim()} />
        </View>
      }>
      <BackLink label="Friends" />
      <View style={{ gap: 4 }}>
        <H2>Join a group</H2>
        <Small>Join your company's or organization's group with a QR code or invite code.</Small>
      </View>
      <QrScanner onScan={onScan} paused={busy} />
      <View style={styles.or}>
        <View style={styles.rule} />
        <Text style={styles.orText}>or enter the code</Text>
        <View style={styles.rule} />
      </View>
      <InputField
        label="Invite code"
        placeholder="E.g. KUZEY-4821"
        value={code}
        onChangeText={(text) => {
          setCode(text);
          setError(null);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="go"
        onSubmitEditing={submit}
        style={{ letterSpacing: 0.7 }}
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <View style={{ gap: 4 }}>
        <Small>Organizations create groups. You can get the code from HR or your benefits team.</Small>
        <Small>Try code: KUZEY-4821</Small>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  or: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  rule: { flex: 1, height: 1, backgroundColor: C.line },
  orText: { ...typo.small, lineHeight: 16 },
  footer: { paddingHorizontal: PAD, paddingVertical: S.sm },
});

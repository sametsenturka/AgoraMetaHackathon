import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { signIn, signInDemo } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { Body, Card, Field, Ghost, H1, H3, Mono, Notice, Pill, Screen, Small } from '@/ui/components';
import { C } from '@/ui/theme';

export default function SignInScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'demo' | 'email' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: 'demo' | 'email', action: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <View style={{ gap: 10, marginTop: 24 }}>
        <Mono>HealthOps</Mono>
        <H1>Your health in one number.</H1>
        <Body style={{ color: C.mute }}>
          Get your health score from a short survey. Your meals, sleep, steps, water, smoking and alcohol move it a little every day.
        </Body>
      </View>

      {error && <Notice tone="error">{error}</Notice>}

      <Card>
        <H3>Try it now</H3>
        <Small>Opens a demo account filled with two weeks of Ece's data. No typing needed.</Small>
        <Pill label="Try the demo" onPress={() => run('demo', signInDemo)} loading={busy === 'demo'} disabled={busy !== null} />
        {busy === 'demo' && <Small>Scoring two weeks of history, this may take a few seconds…</Small>}
      </Card>

      <Card>
        <H3>Sign in</H3>
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" />
        <Pill
          label="Sign in"
          onPress={() => run('email', () => signIn(email, password))}
          loading={busy === 'email'}
          disabled={busy !== null || !email || !password}
        />
        <Ghost label="Create account" onPress={() => router.push('/sign-up')} />
      </Card>

      <Small>A habit score, not a diagnosis. Not medical advice.</Small>
    </Screen>
  );
}

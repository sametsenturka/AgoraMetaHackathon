import { useState } from 'react';

import { signUp } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { Card, Field, Notice, Pill, Screen, Small } from '@/ui/components';

export default function SignUpScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signUp(name, email, password);
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]}>
      {error && <Notice tone="error">{error}</Notice>}
      <Card>
        <Field label="Name shown on your posts" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        <Field label="Password (at least 6 characters)" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        <Pill label="Create account" onPress={submit} loading={busy} disabled={!name.trim() || !email || password.length < 6} />
      </Card>
      <Small>Only you can see your nights, meals and survey answers. Other users can see your name, score and posts.</Small>
    </Screen>
  );
}

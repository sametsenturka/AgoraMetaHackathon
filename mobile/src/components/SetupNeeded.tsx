import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { Body, Card, H1, Mono, Screen, Small } from '@/ui/components';

/** Shown instead of the app when mobile/.env has no Firebase config. */
export function SetupNeeded() {
  useEffect(() => {
    SplashScreen.hide();
  }, []);
  return (
    <Screen>
      <Mono>Setup</Mono>
      <H1>Firebase is not set up yet.</H1>
      <Card>
        <Body>1. Copy mobile/.env.example to mobile/.env.</Body>
        <Body>2. Paste the web config from Firebase console → Project settings → Your apps.</Body>
        <Body>3. Restart with npx expo start -c (Expo reads .env only at startup).</Body>
      </Card>
      <Small>All steps are in the README under “Firebase setup”.</Small>
    </Screen>
  );
}

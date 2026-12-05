import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { DMSans_800ExtraBold } from '@expo-google-fonts/dm-sans/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { SetupNeeded } from '@/components/SetupNeeded';
import { AuthProvider, useAuth } from '@/lib/auth';
import { firebaseConfigured } from '@/lib/firebase';
import { C, F } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // DM Sans, one file per weight (ui/theme.ts F). A font that fails to load falls back to the system font.
  const [fontsLoaded, fontError] = useFonts({ DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold, DMSans_800ExtraBold });
  if (!fontsLoaded && !fontError) return null;
  return (
    <>
      <StatusBar style="dark" />
      {firebaseConfigured ? (
        <AuthProvider>
          <RootStack />
        </AuthProvider>
      ) : (
        <SetupNeeded />
      )}
    </>
  );
}

/** Header style for the older screens that still use the native header. */
const header = {
  headerShown: true,
  headerStyle: { backgroundColor: C.bg },
  headerTitleStyle: { fontFamily: F.semibold, fontSize: 17, color: C.ink },
} as const;

/** Signed-in screens and signed-out screens are separate guarded groups. */
function RootStack() {
  const { ready, user } = useAuth();
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);
  if (!ready) return null;

  const signedIn = user !== null;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerTintColor: C.ink,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: C.bg },
      }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        {/* Full-screen steps without the tab bar. */}
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        <Stack.Screen name="chat" />
        <Stack.Screen name="camera" options={{ presentation: 'fullScreenModal', contentStyle: { backgroundColor: C.viewfinder } }} />
        {/* Earlier screens: no longer linked from the tabs, still reachable by URL. */}
        <Stack.Screen name="post/new" options={{ presentation: 'modal', ...header, title: 'New post' }} />
        <Stack.Screen name="night/new" options={{ presentation: 'modal', ...header, title: 'Night log' }} />
        <Stack.Screen name="leaderboard" options={{ ...header, title: 'Ranking' }} />
        <Stack.Screen name="health/setup" options={{ presentation: 'modal', ...header, title: 'Health score survey' }} />
        <Stack.Screen name="health/checkin" options={{ presentation: 'modal', ...header, title: 'Close the day' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="sign-up" options={{ ...header, title: 'Create account' }} />
      </Stack.Protected>
    </Stack>
  );
}

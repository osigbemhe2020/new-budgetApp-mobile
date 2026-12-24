// app/_layout.tsx
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { Stack } from 'expo-router';
import { SessionProvider, useSession } from '@/session/SessionProvider';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SplashScreen from 'expo-splash-screen';
import { StartupSplash } from '@/components/StartupSplash';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';

SplashScreen.preventAutoHideAsync();
const FIRST_LAUNCH_SPLASH_KEY = '@budgetwise/first-launch-splash-seen';
const FIRST_LAUNCH_SPLASH_DURATION_MS = 3000;

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <SessionProvider>
        <SessionGate />
      </SessionProvider>
    </ThemeProvider>
  );
}

const SessionGate = () => {
  const { status } = useSession();
  const [isFirstLaunch, setIsFirstLaunch] = useState<boolean | null>(null);
  const [minimumSplashElapsed, setMinimumSplashElapsed] = useState(false);
  const nativeSplashHidden = useRef(false);
  const splashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;

    const checkFirstLaunch = async () => {
      let shouldShowSplash: boolean;

      try {
        shouldShowSplash = !(await AsyncStorage.getItem(FIRST_LAUNCH_SPLASH_KEY));
        if (shouldShowSplash) {
          await AsyncStorage.setItem(FIRST_LAUNCH_SPLASH_KEY, 'true');
        }
      } catch {
        shouldShowSplash = true;
      }

      if (!active) return;

      setIsFirstLaunch(shouldShowSplash);
      if (!shouldShowSplash) {
        setMinimumSplashElapsed(true);
      }
    };

    void checkFirstLaunch();

    return () => {
      active = false;
      if (splashTimer.current) {
        clearTimeout(splashTimer.current);
      }
    };
  }, []);

  const hideNativeSplash = () => {
    if (nativeSplashHidden.current) return;
    nativeSplashHidden.current = true;
    void SplashScreen.hideAsync();
  };

  const handleFirstLaunchSplashLayout = () => {
    hideNativeSplash();
    if (!splashTimer.current) {
      splashTimer.current = setTimeout(
        () => setMinimumSplashElapsed(true),
        FIRST_LAUNCH_SPLASH_DURATION_MS,
      );
    }
  };

  if (isFirstLaunch === null || status === 'loading') {
    return isFirstLaunch ? (
      <StartupSplash onLayout={handleFirstLaunchSplashLayout} />
    ) : null;
  }

  if (isFirstLaunch && !minimumSplashElapsed) {
    return <StartupSplash onLayout={handleFirstLaunchSplashLayout} />;
  }

  return (
    <View onLayout={hideNativeSplash} style={styles.appContainer}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={status === 'unauthenticated'}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'authenticated'}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
    </View>
  );
};

const styles = StyleSheet.create({
  appContainer: {
    flex: 1,
  },
});
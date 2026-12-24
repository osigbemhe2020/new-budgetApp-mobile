import { Redirect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { useSession } from '@/session/SessionProvider';

const ONBOARDING_COMPLETED_KEY = '@budgetwise/onboarding-completed';

export default function AppEntry() {
  const { status, hasAuthenticatedBefore } = useSession();
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;

    AsyncStorage.getItem(ONBOARDING_COMPLETED_KEY)
      .then((value) => {
        if (active) setHasCompletedOnboarding(value === 'true');
      })
      .catch(() => {
        if (active) setHasCompletedOnboarding(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (status === 'loading' || (status === 'unauthenticated' && hasCompletedOnboarding === null)) {
    return null;
  }

  return (
    <Redirect
      href={
        status === 'authenticated'
          ? '/(app)/dashboard'
          : hasAuthenticatedBefore
            ? '/(auth)/login'
            : hasCompletedOnboarding
              ? '/(auth)/signup'
              : '/(auth)/onboarding'
      }
    />
  );
}

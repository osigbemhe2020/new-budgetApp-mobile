import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { AuthCard } from '@/components/auth/AuthCard';
import { AuthHeader } from '@/components/auth/AuthHeader';
import { colors } from '@/theme/tokens';

export default function PasswordConfirmationScreen() {
  const router = useRouter();
  const { status } = useLocalSearchParams<{ status?: string | string[] }>();
  const confirmationStatus = Array.isArray(status) ? status[0] : status;
  const resetComplete = confirmationStatus === 'reset';

  return (
    <AuthScreen>
      <AuthCard>
        <AuthHeader
          icon={resetComplete ? 'check-circle-outline' : 'email-check-outline'}
          title={resetComplete ? 'Password Updated' : 'Check Your Email'}
          subtitle={
            resetComplete
              ? 'Your password has been changed. You can now sign in with your new password.'
              : "If that email is registered, you'll receive a link to reset your password."
          }
        />
        <Pressable
          accessibilityRole="link"
          onPress={() => router.replace('/(auth)/login')}
          style={styles.loginLink}
        >
          <Text style={styles.loginText}>Back to Login</Text>
        </Pressable>
      </AuthCard>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  loginLink: { paddingVertical: 16, alignItems: 'center' },
  loginText: { color: colors.brand, fontSize: 16, lineHeight: 24, fontWeight: '600' },
});

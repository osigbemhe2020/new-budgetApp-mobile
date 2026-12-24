import React, { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { AuthCard } from '@/components/auth/AuthCard';
import { AuthHeader } from '@/components/auth/AuthHeader';
import { FormError } from '@/components/auth/FormError';
import { FormField } from '@/components/auth/FormField';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { PasswordStrength } from '@/components/auth/PasswordStrenght';
import { API_BASE_URL } from '@/lib/api/config';
import { isPasswordValid } from '@/utils/Passwordrules';
import { colors } from '@/theme/tokens';

type ResetPasswordResponse = {
  message?: unknown;
};

type ResetField = 'password' | 'confirmPassword';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { token } = useLocalSearchParams<{ token?: string | string[] }>();
  const resetToken = Array.isArray(token) ? token[0] : token;
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<ResetField, string>>({
    password: '',
    confirmPassword: '',
  });
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const updateField = (field: ResetField, value: string) => {
    if (field === 'password') setPassword(value);
    if (field === 'confirmPassword') setConfirmPassword(value);
    setFieldErrors((current) => ({ ...current, [field]: '' }));
    setFormError('');
  };

  const handleSubmit = async () => {
    if (!resetToken) {
      setFormError('This reset link is invalid or missing. Request a new reset link to continue.');
      return;
    }

    const nextErrors: Record<ResetField, string> = { password: '', confirmPassword: '' };
    if (!password) {
      nextErrors.password = 'Password is required';
    } else if (!isPasswordValid(password)) {
      nextErrors.password =
        'Use at least 8 characters, including an uppercase letter and a number or symbol.';
    }
    if (!confirmPassword) {
      nextErrors.confirmPassword = 'Confirm your password';
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = 'Passwords do not match';
    }
    setFieldErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    setFormError('');
    setIsSubmitting(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, newPassword: password }),
        signal: controller.signal,
      });
      const payload: ResetPasswordResponse = await response.json().catch(() => ({}));

      if (!response.ok) {
        setFormError(
          typeof payload.message === 'string'
            ? payload.message
            : 'Unable to reset your password. Request a new link and try again.',
        );
        return;
      }

      router.replace('/(auth)/password-confirmation?status=reset');
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        setFormError('Request timed out. Please try again.');
      } else if (error instanceof Error && error.message.includes('fetch')) {
        setFormError('Unable to reach the server. Please check your connection and try again.');
      } else {
        setFormError('An unexpected error occurred. Please try again.');
      }
    } finally {
      clearTimeout(timeoutId);
      setIsSubmitting(false);
    }
  };

  return (
    <AuthScreen>
      <AuthCard>
        <AuthHeader
          icon="lock-reset"
          title="Create New Password"
          subtitle="Choose a strong password for your account"
        />

        <View style={styles.form}>
          {!resetToken ? (
            <View style={styles.missingToken}>
              <FormError message="This reset link is invalid or missing." />
              <Pressable
                accessibilityRole="link"
                onPress={() => router.replace('/(auth)/forgot-password')}
              >
                <Text style={styles.link}>Request a new reset link</Text>
              </Pressable>
            </View>
          ) : null}

          <FormField
            label="New Password"
            icon="lock-closed-outline"
            placeholder="Create a password"
            value={password}
            onChangeText={(text) => updateField('password', text)}
            error={fieldErrors.password}
            isPassword
            autoCorrect={false}
            editable={!isSubmitting}
          />
          <PasswordStrength password={password} />
          <FormField
            label="Confirm Password"
            icon="lock-closed-outline"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChangeText={(text) => updateField('confirmPassword', text)}
            error={fieldErrors.confirmPassword}
            isPassword
            autoCorrect={false}
            editable={!isSubmitting}
            onSubmitEditing={handleSubmit}
          />
          <FormError message={formError} />
          <PrimaryButton
            label="Reset Password"
            loadingLabel="Updating..."
            loading={isSubmitting}
            onPress={handleSubmit}
          />
        </View>

        <Pressable
          accessibilityRole="link"
          onPress={() => router.replace('/(auth)/login')}
          style={styles.footer}
        >
          <Text style={styles.link}>Back to Login</Text>
        </Pressable>
      </AuthCard>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  form: { width: '100%', gap: 16 },
  missingToken: { gap: 8 },
  footer: { paddingTop: 24, paddingBottom: 8, alignItems: 'center' },
  link: { color: colors.brand, fontSize: 14, lineHeight: 20, fontWeight: '500' },
});

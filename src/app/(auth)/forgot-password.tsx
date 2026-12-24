import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { AuthCard } from '@/components/auth/AuthCard';
import { AuthHeader } from '@/components/auth/AuthHeader';
import { FormError } from '@/components/auth/FormError';
import { FormField } from '@/components/auth/FormField';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { API_BASE_URL } from '@/lib/api/config';
import { colors } from '@/theme/tokens';

type ForgotPasswordResponse = {
  message?: unknown;
};

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFieldError('Email is required');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFieldError('Enter a valid email address');
      return;
    }

    setFieldError('');
    setFormError('');
    setIsSubmitting(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail }),
        signal: controller.signal,
      });
      const payload: ForgotPasswordResponse = await response.json().catch(() => ({}));

      if (!response.ok) {
        setFormError(
          typeof payload.message === 'string'
            ? payload.message
            : 'Unable to request a password reset. Please try again.',
        );
        return;
      }

      router.replace('/(auth)/password-confirmation?status=sent');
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
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to login"
            hitSlop={12}
            onPress={() => router.replace('/(auth)/login')}
          >
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </Pressable>
        </View>

        <AuthHeader
          icon="lock-reset"
          title="Reset Password"
          subtitle="Enter your email and we'll send a reset link"
        />

        <View style={styles.form}>
          <FormField
            label="Email Address"
            icon="mail-outline"
            placeholder="name@example.com"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              setFieldError('');
              setFormError('');
            }}
            error={fieldError}
            keyboardType="email-address"
            autoCorrect={false}
            editable={!isSubmitting}
            returnKeyType="send"
            onSubmitEditing={handleSubmit}
          />
          <FormError message={formError} />
          <PrimaryButton
            label="Send Reset Link"
            loadingLabel="Sending..."
            loading={isSubmitting}
            onPress={handleSubmit}
          />
        </View>

        <Pressable
          accessibilityRole="link"
          onPress={() => router.replace('/(auth)/login')}
          style={styles.footer}
        >
          <Text style={styles.footerText}>Back to Login</Text>
        </Pressable>
      </AuthCard>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  topBar: { width: '100%', height: 40, justifyContent: 'center' },
  form: { width: '100%', gap: 16 },
  footer: { paddingTop: 32, paddingBottom: 8, alignItems: 'center' },
  footerText: { color: colors.brand, fontSize: 14, lineHeight: 20, fontWeight: '500' },
});

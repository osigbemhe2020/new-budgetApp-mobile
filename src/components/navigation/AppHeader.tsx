import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme/tokens';

function getInitials(name?: string) {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'U';
}

export function AppHeader() {
  const { session, signOut } = useSession();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const name = session?.user?.username;

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await signOut();
    } catch {
      setIsLoggingOut(false);
      Alert.alert('Logout Failed', 'Unable to clear your session. Please try again.', [{ text: 'OK' }]);
    }
  };

  return (
    <View style={styles.header}>
      <View style={styles.brandGroup}>
        <View style={styles.avatar}>
          {name ? (
            <Text style={styles.initials}>{getInitials(name)}</Text>
          ) : (
            <Ionicons name="person" size={18} color={colors.white} />
          )}
        </View>
        <Text style={styles.brandName}>BudgetWise</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isLoggingOut ? 'Logging out' : 'Logout'}
        disabled={isLoggingOut}
        onPress={handleLogout}
        style={[styles.logoutButton, isLoggingOut && styles.logoutButtonDisabled]}
      >
        <Text style={styles.logoutText}>{isLoggingOut ? 'Logging out...' : 'Logout'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: colors.brand,
  },
  brandGroup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.35)',
    borderRadius: 20,
    backgroundColor: '#DBE1FF',
  },
  initials: { color: colors.brand, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  brandName: { color: colors.white, fontSize: 23, lineHeight: 30, fontWeight: '700' },
  logoutButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 4 },
  logoutButtonDisabled: { opacity: 0.65 },
  logoutText: { color: colors.white, fontSize: 14, lineHeight: 20, fontWeight: '600' },
});

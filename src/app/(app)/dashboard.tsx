import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppBottomNavigation } from '@/components/navigation/AppBottomNavigation';
import { useSession } from '@/session/SessionProvider';
import { EntriesDashboard } from '@/entries/EntryDashboard';
import { colors } from '@/theme/tokens';
import { getAccountUserId } from '@/session/identity';

export default function DashboardScreen() {
  const { session, signOut } = useSession();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const user = session?.user;
  const userId = getAccountUserId(user);
  const firstName = user?.username?.trim().split(/\s+/)[0];

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);

    try {
      await signOut();
      // Navigation is handled by SessionGate in _layout.tsx once the status becomes 'unauthenticated'.
    } catch {
      setIsLoggingOut(false);
      Alert.alert('Logout Failed', 'Unable to clear your session. Please try again.', [{ text: 'OK' }]);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <View style={styles.brandGroup}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={18} color={colors.white} />
          </View>
          <Text style={styles.brandName}>BudgetWise</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          style={[styles.logoutButton, isLoggingOut && styles.logoutButtonDisabled]}
          onPress={handleLogout}
          disabled={isLoggingOut}
        >
          <Ionicons name="log-out-outline" size={23} color={colors.white} />
        </Pressable>
      </View>

      <View style={styles.content}>
        {userId ? <EntriesDashboard userId={userId} userName={firstName} /> : null}
      </View>
      <AppBottomNavigation active="home" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 64,
    paddingHorizontal: 16,
    backgroundColor: colors.brand,
  },
  brandGroup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  brandName: { color: colors.white, fontSize: 23, lineHeight: 30, fontWeight: '700' },
  logoutButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  logoutButtonDisabled: { opacity: 0.6 },
  content: { flex: 1 },
  bottomNavigation: {
    height: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(195,198,215,0.35)',
    backgroundColor: colors.background,
  },
  navItem: { width: 64, alignItems: 'center', justifyContent: 'center', gap: 5 },
  navLabel: { color: colors.textMuted, fontSize: 10, lineHeight: 14, fontWeight: '500' },
  navLabelActive: { color: colors.brand },
});

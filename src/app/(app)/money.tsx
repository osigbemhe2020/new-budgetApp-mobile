import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBottomNavigation } from '@/components/navigation/AppBottomNavigation';
import { EntriesDashboard } from '@/entries/EntryDashboard';
import { getAccountUserId } from '@/session/identity';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme/tokens';

export default function MoneyScreen() {
  const { session, signOut } = useSession();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const userId = getAccountUserId(session?.user);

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
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <View style={styles.brandGroup}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={17} color={colors.white} />
          </View>
          <Text style={styles.brandName}>BudgetWise</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isLoggingOut ? 'Logging out' : 'Log out'}
          style={styles.logoutButton}
          onPress={handleLogout}
          disabled={isLoggingOut}
        >
          <Ionicons name="log-out-outline" size={23} color={colors.white} />
        </Pressable>
      </View>

      <View style={styles.content}>
        {userId ? <EntriesDashboard userId={userId} view="money" /> : null}
      </View>

      <AppBottomNavigation active="money" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  header: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: colors.brand,
  },
  brandGroup: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  avatar: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  brandName: { color: colors.white, fontSize: 23, lineHeight: 30, fontWeight: '700' },
  logoutButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1 },
});
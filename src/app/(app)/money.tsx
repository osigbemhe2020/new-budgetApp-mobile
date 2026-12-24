import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBottomNavigation } from '@/components/navigation/AppBottomNavigation';
import { AppHeader } from '@/components/navigation/AppHeader';
import { EntriesDashboard } from '@/entries/EntryDashboard';
import { getAccountUserId } from '@/session/identity';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme/tokens';

export default function MoneyScreen() {
  const { session } = useSession();
  const userId = getAccountUserId(session?.user);

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader />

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
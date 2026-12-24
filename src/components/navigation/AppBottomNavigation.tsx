import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/tokens';

type AppTab = 'home' | 'money' | 'savings' | 'insights' | 'profile' | 'settings';

const tabs: { key: AppTab; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { key: 'home', label: 'Home', icon: 'home-outline' },
  { key: 'money', label: 'Money', icon: 'wallet-outline' },
  { key: 'savings', label: 'Savings', icon: 'cash-outline' },
  { key: 'insights', label: 'Insights', icon: 'stats-chart-outline' },
  { key: 'profile', label: 'Profile', icon: 'person-outline' },
  { key: 'settings', label: 'Settings', icon: 'settings-outline' },
];

export function AppBottomNavigation({ active }: { active: AppTab }) {
  const router = useRouter();

  const navigate = (tab: AppTab) => {
    if (tab === 'home') router.replace('/(app)/dashboard' as any);
    if (tab === 'money') router.replace('/(app)/money' as any);
    if (tab === 'savings') router.replace('/(app)/savings' as any);
    if (tab === 'insights') router.replace('/(app)/insights' as any);
    if (tab === 'profile') router.replace('/(app)/profile' as any);
    if (tab === 'settings') router.replace('/(app)/settings' as any);
  };

  return (
    <View style={styles.navigation}>
      {tabs.map((tab) => {
        const selected = tab.key === active;
        const available = tab.key === 'home'
          || tab.key === 'money'
          || tab.key === 'savings'
          || tab.key === 'insights'
          || tab.key === 'profile'
          || tab.key === 'settings';

        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected, disabled: !available }}
            disabled={!available}
            onPress={() => navigate(tab.key)}
            style={styles.item}
          >
            <View style={[styles.iconPill, selected && styles.iconPillActive]}>
              <Ionicons
                name={selected && tab.key === 'home' ? 'home' : tab.icon}
                size={20}
                color={selected ? colors.brand : colors.textMuted}
              />
            </View>
            <Text style={[styles.label, selected && styles.labelActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  navigation: {
    height: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(195,198,215,0.35)',
    backgroundColor: colors.background,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  iconPill: {
    minWidth: 42,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 99,
  },
  iconPillActive: { backgroundColor: 'rgba(37,99,235,0.18)' },
  label: { color: colors.textMuted, fontSize: 11, lineHeight: 14, fontWeight: '500' },
  labelActive: { color: colors.brand },
});
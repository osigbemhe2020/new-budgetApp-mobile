import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { AppBottomNavigation } from '@/components/navigation/AppBottomNavigation';
import { AppHeader } from '@/components/navigation/AppHeader';
import { request } from '@/lib/api/client';
import { getAccountUserId } from '@/session/identity';
import { useSession } from '@/session/SessionProvider';
import { colors, radius, shadow } from '@/theme/tokens';

const profileLinks = [
  { label: 'Settings', icon: 'settings-outline' },
  { label: 'Tax Documents', icon: 'document-text-outline' },
  { label: 'Debts', icon: 'card-outline' },
  { label: 'Inflation Tracker', icon: 'trending-up-outline' },
  { label: 'Templates', icon: 'albums-outline' },
] as const;

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0].toUpperCase()).join('') || 'U';
}

function formatMemberSince(createdAt?: string) {
  if (!createdAt) return null;
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return null;
  return `Member since ${date.toLocaleDateString('en-NG', { month: 'long', year: 'numeric' })}`;
}

type FinancialStanding = {
  active_cycles: number;
  debt_eligible: boolean;
  cycles_until_debt: number;
  current_interest_rate: number;
  savings_percentage: number | null;
};

export default function ProfileScreen() {
  const router = useRouter();
  const { session, signOut } = useSession();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const user = session?.user;
  const userId = getAccountUserId(user);
  const name = user?.username?.trim() || 'BudgetWise member';
  const memberSince = formatMemberSince(user?.created_at);
  const [financialStanding, setFinancialStanding] = useState<FinancialStanding | null>(null);

  useEffect(() => {
    let active = true;
    const loadFinancialStanding = async () => {
      if (!session?.token) return;
      const result = await request('/user/me', { token: session.token });
      if (!active) return;
      setFinancialStanding(
        result.outcome === 'ok' ? result.body?.financial_standing ?? null : null,
      );
    };

    void loadFinancialStanding();
    return () => { active = false; };
  }, [session?.token]);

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

  const showComingSoon = (name: string) => {
    Alert.alert(name, 'This section will be available when its account data is connected.');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.profileHero}>
          <View pointerEvents="none" style={styles.heroGlowTop} />
          <View pointerEvents="none" style={styles.heroGlowBottom} />
          <View style={styles.avatarRing}>
            <Text style={styles.avatarInitials}>{getInitials(name)}</Text>
          </View>
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
          <Text style={styles.email} numberOfLines={1}>{user?.email || 'Email not available'}</Text>
          {memberSince ? <Text style={styles.memberSince}>{memberSince}</Text> : null}
        </View>

        <View style={styles.financialGrid}>
          <ProfileMetric
            icon="sync-outline"
            label="Active Cycles"
            value={financialStanding ? `${financialStanding.active_cycles} / 6` : '—'}
          />
          <ProfileMetric
            icon="pricetag-outline"
            label="Interest Rate"
            value={financialStanding ? `${financialStanding.current_interest_rate}%` : '—'}
          />
          <ProfileMetric
            icon="shield-checkmark-outline"
            label="Debt Eligible"
            value={financialStanding ? (financialStanding.debt_eligible ? 'Yes' : 'No') : '—'}
            detail={financialStanding
              ? financialStanding.debt_eligible
                ? 'Unlocked at 6 cycles'
                : `${financialStanding.cycles_until_debt} more active cycle${financialStanding.cycles_until_debt === 1 ? '' : 's'}`
              : undefined}
          />
          <ProfileMetric
            icon="save-outline"
            label="Savings Rate"
            value={financialStanding?.savings_percentage != null
              ? `${financialStanding.savings_percentage}%`
              : financialStanding ? 'Not set' : '—'}
          />
        </View>

        <View style={styles.cycleCard}>
          <View style={styles.cycleHeading}>
            <Text style={styles.cycleTitle}>Current Cycle</Text>
            <Text style={styles.comingSoonTag}>Not connected</Text>
          </View>
          <View style={styles.cycleDivider} />
          <View style={styles.cycleValues}>
            <View>
              <Text style={styles.cycleLabel}>Total Spend</Text>
              <Text style={styles.cycleValue}>Not set</Text>
            </View>
            <View style={styles.remainingColumn}>
              <Text style={styles.cycleLabel}>Remaining Budget</Text>
              <Text style={styles.remainingValue}>Not set</Text>
            </View>
          </View>
          <View style={styles.emptyProgressTrack} />
        </View>

        <View style={styles.linkList}>
          {profileLinks.map((item) => (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              onPress={() => item.label === 'Settings'
                ? router.push('/(app)/settings' as any)
                : showComingSoon(item.label)}
              style={styles.linkRow}
            >
              <Ionicons name={item.icon} size={21} color={colors.textMuted} />
              <Text style={styles.linkLabel}>{item.label}</Text>
              {item.label !== 'Settings' ? <Text style={styles.placeholderTag}>Soon</Text> : null}
              <Ionicons name="chevron-forward" size={16} color={colors.iconMuted} />
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isLoggingOut ? 'Logging out' : 'Log out'}
            disabled={isLoggingOut}
            onPress={handleLogout}
            style={[styles.linkRow, styles.logoutRow]}
          >
            <Ionicons name="log-out-outline" size={21} color={colors.error} />
            <Text style={styles.logoutLabel}>{isLoggingOut ? 'Logging out...' : 'Log Out'}</Text>
            <View style={styles.rowSpacer} />
            <Ionicons name="chevron-forward" size={16} color="rgba(186,26,26,0.5)" />
          </Pressable>
        </View>
        <Text style={styles.accountReference}>Account ID · {userId ?? '—'}</Text>
      </ScrollView>

      <AppBottomNavigation active="profile" />
    </SafeAreaView>
  );
}

function ProfileMetric({
  icon,
  label,
  value,
  detail,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <View style={styles.metricCard}>
      <View style={styles.metricHeading}>
        <Ionicons name={icon} size={16} color={colors.textSubtle} />
        <Text style={styles.metricLabel}>{label}</Text>
      </View>
      <Text style={styles.metricValue}>{value}</Text>
      {detail ? <Text style={styles.metricDetail}>{detail}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  topBar: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: colors.brand,
  },
  topBarTitle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topBarIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: 'rgba(250,248,255,0.2)',
  },
  topBarText: { color: colors.white, fontSize: 20, lineHeight: 28, fontWeight: '600' },
  notificationButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 28 },
  profileHero: {
    minHeight: 212,
    overflow: 'hidden',
    alignItems: 'center',
    padding: 22,
    borderRadius: radius.card,
    backgroundColor: colors.brand,
    ...shadow.card,
  },
  heroGlowTop: {
    position: 'absolute',
    top: -50,
    right: -40,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  heroGlowBottom: {
    position: 'absolute',
    bottom: -100,
    left: -60,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  avatarRing: {
    zIndex: 1,
    width: 88,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.22)',
    borderRadius: 44,
    backgroundColor: colors.background,
    ...shadow.field,
  },
  avatarInitials: { color: colors.brand, fontSize: 29, lineHeight: 36, fontWeight: '700' },
  name: { zIndex: 1, maxWidth: '100%', color: colors.white, fontSize: 22, lineHeight: 30, fontWeight: '600' },
  email: { zIndex: 1, marginTop: 2, color: 'rgba(255,255,255,0.8)', fontSize: 14, lineHeight: 20 },
  memberSince: { zIndex: 1, marginTop: 6, color: 'rgba(255,255,255,0.72)', fontSize: 12, lineHeight: 16 },
  financialGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metricCard: {
    width: '48%',
    minHeight: 80,
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: radius.field,
    backgroundColor: colors.surface,
    ...shadow.field,
  },
  metricHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metricLabel: { color: colors.textSubtle, fontSize: 11, lineHeight: 16, fontWeight: '500' },
  metricValue: { color: colors.text, fontSize: 19, lineHeight: 26, fontWeight: '600' },
  metricDetail: { color: colors.textMuted, fontSize: 10, lineHeight: 14 },
  cycleCard: {
    gap: 14,
    padding: 16,
    borderRadius: radius.field,
    backgroundColor: colors.surface,
    ...shadow.field,
  },
  cycleHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cycleTitle: { color: colors.text, fontSize: 19, lineHeight: 26, fontWeight: '600' },
  comingSoonTag: { color: colors.textMuted, fontSize: 10, lineHeight: 14, fontWeight: '500' },
  cycleDivider: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(195,198,215,0.6)' },
  cycleValues: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  cycleLabel: { color: colors.textMuted, fontSize: 11, lineHeight: 16, fontWeight: '500' },
  cycleValue: { marginTop: 2, color: colors.text, fontSize: 22, lineHeight: 30, fontWeight: '600' },
  remainingColumn: { alignItems: 'flex-end' },
  remainingValue: { marginTop: 2, color: colors.textMuted, fontSize: 18, lineHeight: 30, fontWeight: '500' },
  emptyProgressTrack: { height: 8, borderRadius: 99, backgroundColor: colors.meterOff },
  linkList: { overflow: 'hidden', borderRadius: radius.field, backgroundColor: colors.surface, ...shadow.field },
  linkRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  linkLabel: { flex: 1, color: colors.text, fontSize: 15, lineHeight: 22 },
  placeholderTag: { color: colors.textMuted, fontSize: 10, lineHeight: 14 },
  logoutRow: { borderBottomWidth: 0 },
  logoutLabel: { color: colors.error, fontSize: 15, lineHeight: 22 },
  rowSpacer: { flex: 1 },
  accountReference: { color: colors.textMuted, fontSize: 11, lineHeight: 16, textAlign: 'center' },
});
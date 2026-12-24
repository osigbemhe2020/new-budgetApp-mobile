import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBottomNavigation } from '@/components/navigation/AppBottomNavigation';
import { AppHeader } from '@/components/navigation/AppHeader';
import { request } from '@/lib/api/client';
import { useSession } from '@/session/SessionProvider';
import { colors, radius, shadow } from '@/theme/tokens';

type SavingsRecord = {
  id: number;
  amount_saved: number | string;
  unlock_date: string;
  lock_duration_months: number;
  status: 'locked' | 'unlocked';
  created_at?: string;
  monthId?: number;
};

const formatNaira = (value: number) =>
  `₦${Math.max(0, Number(value) || 0).toLocaleString('en-NG', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

const monthLabel = (dateValue?: string) => {
  if (!dateValue) return 'Savings Cycle';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return 'Savings Cycle';
  return `${date.toLocaleDateString('en-NG', { month: 'short' })} Cycle`;
};

export default function SavingsScreen() {
  const { session } = useSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [locking, setLocking] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [rate, setRate] = useState(20);
  const [draftRate, setDraftRate] = useState(20);
  const [lockDuration, setLockDuration] = useState(6);
  const [projectedSavings, setProjectedSavings] = useState(0);
  const [history, setHistory] = useState<SavingsRecord[]>([]);
  const [currentLocked, setCurrentLocked] = useState(false);

  useEffect(() => {
    let active = true;

    const load = async () => {
      if (!session?.token) {
        setError('Your session is unavailable.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      const [settingsResult, savingsResult] = await Promise.all([
        request('/savings/settings', { token: session.token }),
        request('/savings', { token: session.token }),
      ]);

      if (!active) return;

      if (settingsResult.status === 404) {
        setRate(20);
        setDraftRate(20);
        setLockDuration(6);
      } else if (settingsResult.outcome === 'ok') {
        const settings = settingsResult.body?.settings;
        const summary = settingsResult.body?.current_cycle_summary;
        const nextRate = Number(settings?.savings_percentage ?? 20);
        const nextDuration = Number(settings?.lock_duration_months ?? 6);
        setRate(nextRate);
        setDraftRate(nextRate);
        setLockDuration(nextDuration);
        setProjectedSavings(Number(summary?.projected_savings ?? 0));
        setCurrentLocked(Boolean(summary?.is_locked));
      } else {
        setError(settingsResult.outcome === 'refused' ? settingsResult.message : 'Could not load savings settings.');
      }

      if (savingsResult.outcome === 'ok') {
        const records = Array.isArray(savingsResult.body?.savings) ? savingsResult.body.savings : [];
        setHistory(records);
        setProjectedSavings((current) => current > 0
          ? current
          : Number(savingsResult.body?.current_cycle?.projected_savings ?? 0));
        setCurrentLocked(Boolean(savingsResult.body?.current_cycle?.is_locked));
      } else {
        setHistory([]);
      }

      setLoading(false);
    };

    void load();
    return () => { active = false; };
  }, [session?.token, refreshKey]);

  const saveSettings = async () => {
    if (!session?.token || saving) return;
    setSaving(true);
    const result = await request('/savings/settings', {
      method: 'PUT',
      token: session.token,
      body: {
        savings_percentage: draftRate,
        lock_duration_months: lockDuration,
      },
    });

    if (result.outcome === 'ok') {
      setRate(draftRate);
      Alert.alert('Savings Updated', 'Your savings settings have been saved.');
      setRefreshKey((key) => key + 1);
    } else if (result.status === 404) {
      const created = await request('/savings/settings', {
        method: 'POST',
        token: session.token,
        body: { savings_percentage: draftRate, lock_duration_months: lockDuration },
      });
      if (created.outcome === 'ok') {
        setRate(draftRate);
        Alert.alert('Savings Updated', 'Your savings settings have been created.');
        setRefreshKey((key) => key + 1);
      } else {
        Alert.alert('Update Failed', created.outcome === 'refused' ? created.message : 'Could not save savings settings.');
      }
    } else {
      Alert.alert('Update Failed', result.outcome === 'refused' ? result.message : 'Could not save savings settings.');
    }
    setSaving(false);
  };

  const lockCurrentCycle = async () => {
    if (!session?.token || locking) return;
    setLocking(true);
    const result = await request('/savings/lock', {
      method: 'POST',
      token: session.token,
      body: {},
    });
    setLocking(false);

    if (result.outcome === 'ok') {
      Alert.alert('Cycle Locked', result.body?.message ?? 'Current cycle savings locked successfully.');
      setRefreshKey((key) => key + 1);
    } else {
      Alert.alert('Could Not Lock', result.outcome === 'refused' ? result.message : 'Could not lock current cycle savings.');
    }
  };

  const unlockRecord = async (record: SavingsRecord) => {
    if (!session?.token) return;
    const result = await request('/savings/unlock', {
      method: 'POST',
      token: session.token,
      body: { savingsId: record.id },
    });

    if (result.outcome === 'ok') {
      Alert.alert('Savings Unlocked', 'The savings record is now unlocked.');
      setRefreshKey((key) => key + 1);
    } else {
      Alert.alert('Cannot Unlock', result.outcome === 'refused' ? result.message : 'Could not unlock this savings record.');
    }
  };

  const lockedHistory = history.filter((record) => record.status === 'locked');
  const unlockedHistory = history.filter((record) => record.status === 'unlocked');
  const currentSavings = projectedSavings;
  const lockedTotal = lockedHistory.reduce((sum, record) => sum + Number(record.amount_saved || 0), 0);

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader />

      {loading ? (
        <View style={styles.centerState}><ActivityIndicator color={colors.brand} /><Text style={styles.stateText}>Loading savings</Text></View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {error ? (
            <View style={styles.errorBanner}>
              <Ionicons name="cloud-offline-outline" size={20} color={colors.error} />
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={() => setRefreshKey((key) => key + 1)}><Text style={styles.retryText}>Retry</Text></Pressable>
            </View>
          ) : null}

          <View style={styles.heroCard}>
            <View pointerEvents="none" style={styles.heroGlowTop} />
            <View pointerEvents="none" style={styles.heroGlowBottom} />
            <Text style={styles.heroLabel}>CURRENT SAVINGS</Text>
            <Text style={styles.heroAmount}>{formatNaira(currentSavings || lockedTotal)}</Text>
            <View style={styles.heroDivider} />
            <View style={styles.heroStats}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>Savings Rate</Text>
                <Text style={styles.heroStatValue}>{rate}%</Text>
              </View>
              <View style={styles.heroStatDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>Lock Duration</Text>
                <Text style={styles.heroStatValue}>{lockDuration} months</Text>
              </View>
            </View>
          </View>

          <View style={styles.settingsCard}>
            <View style={styles.cardHeading}>
              <Text style={styles.cardTitle}>Savings Settings</Text>
              <Ionicons name="options-outline" size={18} color={colors.brand} />
            </View>

            <View style={styles.settingGroup}>
              <View style={styles.settingHeading}>
                <Text style={styles.settingLabel}>CONTRIBUTION RATE</Text>
                <View style={styles.rateControl}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Decrease contribution rate"
                    onPress={() => setDraftRate((value) => Math.max(5, value - 1))}
                    style={styles.rateButton}
                  >
                    <Ionicons name="remove" size={16} color={colors.brand} />
                  </Pressable>
                  <Text style={styles.settingValue}>{draftRate}%</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Increase contribution rate"
                    onPress={() => setDraftRate((value) => Math.min(50, value + 1))}
                    style={styles.rateButton}
                  >
                    <Ionicons name="add" size={16} color={colors.brand} />
                  </Pressable>
                </View>
              </View>
              <ContributionTrack
                value={draftRate}
                onChange={setDraftRate}
              />
              <View style={styles.trackLabels}><Text style={styles.trackLabel}>5%</Text><Text style={styles.trackLabel}>50%</Text></View>
            </View>

            <View style={styles.settingGroup}>
              <Text style={styles.settingLabel}>LOCK DURATION</Text>
              <View style={styles.stepper}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Decrease lock duration"
                  onPress={() => setLockDuration((value) => Math.max(1, value - 1))}
                  style={styles.stepperButton}
                >
                  <Ionicons name="remove" size={22} color={colors.brand} />
                </Pressable>
                <Text style={styles.stepperValue}>{lockDuration}</Text>
                <Text style={styles.stepperUnit}>months</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Increase lock duration"
                  onPress={() => setLockDuration((value) => Math.min(24, value + 1))}
                  style={styles.stepperButton}
                >
                  <Ionicons name="add" size={22} color={colors.brand} />
                </Pressable>
              </View>
            </View>

            <Pressable accessibilityRole="button" onPress={saveSettings} disabled={saving} style={[styles.saveButton, saving && styles.disabledButton]}>
              {saving ? <ActivityIndicator size="small" color={colors.white} /> : <Text style={styles.saveButtonText}>Save Adjustments</Text>}
            </Pressable>
          </View>

          <View style={styles.historySection}>
            <Text style={styles.historyTitle}>Locked Savings History</Text>
            {[...lockedHistory, ...unlockedHistory].length === 0 ? (
              <View style={styles.emptyHistory}>
                <Ionicons name="lock-open-outline" size={24} color={colors.iconMuted} />
                <Text style={styles.emptyHistoryText}>No locked savings yet</Text>
              </View>
            ) : (
              [...lockedHistory, ...unlockedHistory].slice(0, 6).map((record) => (
                <View key={record.id} style={[styles.historyCard, record.status === 'unlocked' && styles.unlockedCard]}>
                  <View style={styles.historyIcon}>
                    <Ionicons name={record.status === 'locked' ? 'lock-closed' : 'lock-open'} size={20} color={record.status === 'locked' ? colors.textMuted : '#2563EB'} />
                  </View>
                  <View style={styles.historyCopy}>
                    <Text style={styles.historyAmount}>{formatNaira(Number(record.amount_saved))}</Text>
                    <Text style={styles.historyCycle}>{monthLabel(record.created_at)}</Text>
                  </View>
                  {record.status === 'locked' ? (
                    <View style={styles.statusTagLocked}><Text style={styles.statusTagLockedText}>LOCKED</Text></View>
                  ) : (
                    <View style={styles.statusTagUnlocked}>
                      <Text style={styles.statusTagUnlockedText}>UNLOCKED</Text>
                    </View>
                  )}
                </View>
              ))
            )}
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={lockCurrentCycle}
            disabled={locking || currentLocked}
            style={[styles.lockButton, (locking || currentLocked) && styles.disabledButton]}
          >
            {locking ? <ActivityIndicator size="small" color={colors.white} /> : <Ionicons name="lock-closed" size={20} color={colors.white} />}
            <Text style={styles.lockButtonText}>{currentLocked ? 'Current Cycle Locked' : 'Lock Current Cycle Savings'}</Text>
          </Pressable>
        </ScrollView>
      )}

      <AppBottomNavigation active="savings" />
    </SafeAreaView>
  );
}

function ContributionTrack({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const [trackWidth, setTrackWidth] = useState(308);
  const percent = ((value - 5) / 45) * 100;
  return (
    <Pressable
      accessibilityRole="adjustable"
      accessibilityValue={{ min: 5, max: 50, now: value }}
      onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
      onPress={(event) => {
        const position = event.nativeEvent.locationX;
        const next = 5 + Math.round((position / Math.max(trackWidth, 1)) * 45);
        onChange(Math.max(5, Math.min(50, next)));
      }}
      style={styles.track}
    >
      <View style={[styles.trackFill, { width: `${percent}%` }]} />
      <View style={[styles.trackThumb, { left: `${percent}%` }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  topBar: { height: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, backgroundColor: colors.brand },
  brandGroup: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.16)' },
  brandName: { color: colors.white, fontSize: 22, lineHeight: 30, fontWeight: '700' },
  topButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  stateText: { color: colors.textMuted, fontSize: 13 },
  content: { gap: 20, paddingHorizontal: 16, paddingTop: 32, paddingBottom: 30 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: radius.field, backgroundColor: '#FFF0EF' },
  errorText: { flex: 1, color: colors.error, fontSize: 12, lineHeight: 17 },
  retryText: { color: colors.brand, fontSize: 12, fontWeight: '600' },
  heroCard: { minHeight: 191, overflow: 'hidden', justifyContent: 'space-between', padding: 24, borderRadius: 24, backgroundColor: colors.brand, ...shadow.card },
  heroGlowTop: { position: 'absolute', width: 192, height: 192, right: -48, top: -96, borderRadius: 96, backgroundColor: 'rgba(255,255,255,0.1)' },
  heroGlowBottom: { position: 'absolute', width: 128, height: 128, left: -42, bottom: -42, borderRadius: 64, backgroundColor: 'rgba(208,225,251,0.2)' },
  heroLabel: { zIndex: 1, color: '#DBE1FF', fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: 0.6 },
  heroAmount: { zIndex: 1, color: colors.white, fontSize: 32, lineHeight: 40, fontWeight: '700' },
  heroDivider: { zIndex: 1, height: 1, marginTop: 8, backgroundColor: 'rgba(255,255,255,0.2)' },
  heroStats: { zIndex: 1, flexDirection: 'row', alignItems: 'center', paddingTop: 10 },
  heroStat: { flex: 1, gap: 3 },
  heroStatDivider: { width: 1, height: 46, marginRight: 16, backgroundColor: 'rgba(255,255,255,0.2)' },
  heroStatLabel: { color: 'rgba(219,225,255,0.8)', fontSize: 11, lineHeight: 14 },
  heroStatValue: { color: colors.white, fontSize: 20, lineHeight: 28, fontWeight: '600' },
  settingsCard: { gap: 20, padding: 24, borderWidth: 1, borderColor: 'rgba(225,226,237,0.5)', borderRadius: 24, backgroundColor: colors.surface, ...shadow.card },
  cardHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(225,226,237,0.5)' },
  cardTitle: { color: colors.text, fontSize: 20, lineHeight: 28, fontWeight: '600' },
  settingGroup: { gap: 8 },
  settingHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  settingLabel: { color: colors.textSubtle, fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: 0.6 },
  settingValue: { minWidth: 48, color: colors.brand, fontSize: 20, lineHeight: 28, fontWeight: '600', textAlign: 'center' },
  rateControl: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rateButton: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: 'rgba(37,99,235,0.18)', backgroundColor: '#F3F3FE' },
  track: { height: 24, justifyContent: 'center', marginHorizontal: 2 },
  trackFill: { position: 'absolute', left: 0, height: 4, borderRadius: 2, backgroundColor: colors.brand },
  trackThumb: { position: 'absolute', width: 24, height: 24, marginLeft: -12, borderWidth: 2, borderColor: colors.brand, borderRadius: 12, backgroundColor: colors.white, ...shadow.field },
  trackLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  trackLabel: { color: colors.icon, fontSize: 11, lineHeight: 14 },
  stepper: { height: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 4, borderWidth: 1, borderColor: colors.divider, borderRadius: 16, backgroundColor: '#F3F3FE' },
  stepperButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: colors.white, ...shadow.field },
  stepperValue: { marginLeft: 12, color: colors.text, fontSize: 24, lineHeight: 32, fontWeight: '600' },
  stepperUnit: { flex: 1, marginLeft: 4, color: colors.textSubtle, fontSize: 14, lineHeight: 20 },
  saveButton: { height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: colors.primary },
  saveButtonText: { color: colors.white, fontSize: 12, lineHeight: 16, fontWeight: '600' },
  disabledButton: { opacity: 0.65 },
  historySection: { gap: 10 },
  historyTitle: { color: colors.text, fontSize: 20, lineHeight: 28, fontWeight: '600' },
  emptyHistory: { height: 82, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: colors.divider, borderRadius: 16, backgroundColor: colors.surface },
  emptyHistoryText: { color: colors.textMuted, fontSize: 13 },
  historyCard: { minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderWidth: 1, borderColor: colors.divider, borderRadius: 16, backgroundColor: colors.surface, ...shadow.field },
  unlockedCard: { opacity: 0.72 },
  historyIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: '#F1F3F8' },
  historyCopy: { flex: 1 },
  historyAmount: { color: colors.text, fontSize: 20, lineHeight: 25, fontWeight: '600' },
  historyCycle: { color: colors.textSubtle, fontSize: 14, lineHeight: 20 },
  statusTagLocked: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: '#E1E2ED' },
  statusTagLockedText: { color: colors.textSubtle, fontSize: 11, lineHeight: 14, fontWeight: '600' },
  statusTagUnlocked: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: '#DDEAFF' },
  statusTagUnlockedText: { color: colors.primary, fontSize: 11, lineHeight: 14, fontWeight: '600' },
  lockButton: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 28, backgroundColor: colors.brand, ...shadow.card },
  lockButtonText: { color: colors.white, fontSize: 20, lineHeight: 28, fontWeight: '600' },
});

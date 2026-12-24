import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBottomNavigation } from '@/components/navigation/AppBottomNavigation';
import { AppHeader } from '@/components/navigation/AppHeader';
import { request } from '@/lib/api/client';
import { useSession } from '@/session/SessionProvider';
import { colors, radius, shadow } from '@/theme/tokens';

type Preferences = {
  currency: string;
  language: string;
  timezone?: string;
  notifications: boolean;
  cycle_start_day: number;
  expense_release_buffer_days: number;
};

type SavingsPreferences = {
  savings_percentage: number;
  lock_duration_months: number;
};

const defaultPreferences: Preferences = {
  currency: 'NGN',
  language: 'English',
  notifications: false,
  cycle_start_day: 1,
  expense_release_buffer_days: 3,
};

const currencies = [
  { label: '₦ NGN (Nigeria)', value: 'NGN' },
  { label: '$ USD (US Dollar)', value: 'USD' },
  { label: '€ EUR (Euro)', value: 'EUR' },
  { label: '£ GBP (British Pound)', value: 'GBP' },
  { label: 'KSh KES (Kenya)', value: 'KES' },
  { label: '₵ GHS (Ghana)', value: 'GHS' },
  { label: 'R ZAR (South Africa)', value: 'ZAR' },
];

const languages = ['English', 'French', 'Portuguese', 'Arabic', 'Swahili'].map((value) => ({
  label: value,
  value,
}));

const cycleDays = [1,2,3 ,5, 10, 15, 20, 25].map((value) => ({
  label: `${value}${value === 1 ? 'st' : 'th'} of month`,
  value,
}));

const releaseBuffers = [1, 3, 5, 7].map((value) => ({
  label: `${value} day${value === 1 ? '' : 's'}`,
  value,
}));

const lockDurations = [3, 6, 12, 24].map((value) => ({
  label: `${value} months`,
  value,
}));

export default function SettingsScreen() {
  const { session } = useSession();
  const [preferences, setPreferences] = useState<Preferences>(defaultPreferences);
  const [savings, setSavings] = useState<SavingsPreferences>({
    savings_percentage: 20,
    lock_duration_months: 6,
  });
  const [hasSavingsSettings, setHasSavingsSettings] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    const loadSettings = async () => {
      if (!session?.token) {
        setLoadError('Your session is unavailable. Please sign in again.');
        setIsLoading(false);
        return;
      }

      const [settingsResult, savingsResult] = await Promise.all([
        request('/settings', { token: session.token }),
        request('/savings/settings', { token: session.token }),
      ]);

      if (!active) return;

      if (settingsResult.outcome !== 'ok') {
        setLoadError(settingsResult.outcome === 'refused'
          ? settingsResult.message
          : 'Could not load your settings. Check your connection and try again.');
        setIsLoading(false);
        return;
      }

      setPreferences({ ...defaultPreferences, ...settingsResult.body?.settings });
      if (savingsResult.outcome === 'ok' && savingsResult.body?.settings) {
        setSavings({
          savings_percentage: Number(savingsResult.body.settings.savings_percentage ?? 20),
          lock_duration_months: Number(savingsResult.body.settings.lock_duration_months ?? 6),
        });
        setHasSavingsSettings(true);
      } else if (savingsResult.status === 404) {
        setHasSavingsSettings(false);
      }
      setLoadError(null);
      setIsLoading(false);
    };

    void loadSettings();
    return () => { active = false; };
  }, [session?.token, loadAttempt]);

  const savePreference = async (body: Partial<Preferences>) => {
    if (!session?.token) return;
    const result = await request('/settings', { method: 'PUT', token: session.token, body });
    if (result.outcome !== 'ok') {
      Alert.alert('Update Failed', result.outcome === 'refused' ? result.message : 'Could not update this setting.');
      return;
    }
    setPreferences((current) => ({ ...current, ...body, ...result.body?.settings }));
  };

  const saveDedicatedPreference = async (
    path: string,
    body: Record<string, number>,
    field: 'cycle_start_day' | 'expense_release_buffer_days',
  ) => {
    if (!session?.token) return;
    const result = await request(path, { method: 'PUT', token: session.token, body });
    if (result.outcome !== 'ok') {
      Alert.alert('Update Failed', result.outcome === 'refused' ? result.message : 'Could not update this setting.');
      return;
    }
    setPreferences((current) => ({ ...current, [field]: body[field] }));
  };

  const saveSavings = async () => {
    if (!session?.token || isSaving) return;
    if (!Number.isFinite(savings.savings_percentage) || savings.savings_percentage < 0 || savings.savings_percentage > 100) {
      Alert.alert('Check Savings Rate', 'Enter a percentage from 0 to 100.');
      return;
    }
    if (!Number.isInteger(savings.lock_duration_months) || savings.lock_duration_months < 1) {
      Alert.alert('Check Lock Duration', 'Lock duration must be at least one month.');
      return;
    }

    setIsSaving(true);
    const result = await request('/savings/settings', {
      method: hasSavingsSettings ? 'PUT' : 'POST',
      token: session.token,
      body: savings,
    });
    setIsSaving(false);

    if (result.outcome !== 'ok') {
      Alert.alert('Save Failed', result.outcome === 'refused' ? result.message : 'Could not save your financial settings.');
      return;
    }
    setHasSavingsSettings(true);
    Alert.alert('Settings Saved', 'Your savings settings have been updated.');
  };

  const retryLoad = () => {
    setLoadError(null);
    setIsLoading(true);
    setLoadAttempt((attempt) => attempt + 1);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader />

      {isLoading ? (
        <View style={styles.centerState}>
          <ActivityIndicator color={colors.brand} />
          <Text style={styles.stateText}>Loading settings</Text>
        </View>
      ) : loadError ? (
        <View style={styles.centerState}>
          <Ionicons name="cloud-offline-outline" size={28} color={colors.textMuted} />
          <Text style={styles.errorText}>{loadError}</Text>
          <Pressable onPress={retryLoad} style={styles.retryButton} accessibilityRole="button">
            <Text style={styles.retryLabel}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.intro}>
            <Text style={styles.subtitle}>Preferences and financial rules</Text>
          </View>

          <SettingsSection title="Financial Settings" icon="pie-chart-outline" accent="#16804A" tint="#E5F4EB">
            <View style={styles.field}>
              <Text style={styles.label}>Savings Rate (%)</Text>
              <TextInput
                accessibilityLabel="Savings rate percentage"
                value={String(savings.savings_percentage)}
                onChangeText={(value) => setSavings((current) => ({ ...current, savings_percentage: value === '' ? 0 : Number(value) }))}
                keyboardType="decimal-pad"
                maxLength={3}
                style={styles.input}
              />
              <Text style={styles.helpText}>Percentage of income to save each month</Text>
            </View>
            <OptionField
              label="Lock Duration"
              value={savings.lock_duration_months}
              options={lockDurations}
              onSelect={(value) => setSavings((current) => ({ ...current, lock_duration_months: value }))}
              helper="How long savings are locked before withdrawal"
            />
            <OptionField
              label="Release Buffer"
              value={preferences.expense_release_buffer_days}
              options={releaseBuffers}
              onSelect={(value) => void saveDedicatedPreference(
                '/settings/release-buffer',
                { expense_release_buffer_days: value },
                'expense_release_buffer_days',
              )}
              helper="Days before funds are released from lock"
            />
            <OptionField
              label="Cycle Start Day"
              value={preferences.cycle_start_day}
              options={cycleDays}
              onSelect={(value) => void saveDedicatedPreference(
                '/settings/cycle',
                { cycle_start_day: value },
                'cycle_start_day',
              )}
              helper="When your financial cycle starts each month"
            />
          </SettingsSection>

          <SettingsSection title="Preferences" icon="options-outline" accent="#9B5B00" tint="#FFF2D6">
            <OptionField
              label="Currency"
              value={preferences.currency}
              options={currencies}
              onSelect={(value) => void savePreference({ currency: value })}
            />
            <OptionField
              label="Language"
              value={preferences.language}
              options={languages}
              onSelect={(value) => void savePreference({ language: value })}
            />
            <View style={styles.notificationRow}>
              <View style={styles.notificationCopy}>
                <View style={styles.notificationIcon}>
                  <Ionicons name="notifications-outline" size={17} color={colors.textMuted} />
                </View>
                <View style={styles.flexOne}>
                  <Text style={styles.label}>Notifications</Text>
                  <Text style={styles.helpText}>Receive alerts about your finances</Text>
                </View>
              </View>
              <Switch
                accessibilityLabel="Notifications"
                value={preferences.notifications}
                onValueChange={(value) => void savePreference({ notifications: value })}
                trackColor={{ false: colors.meterOff, true: '#A8D9B8' }}
                thumbColor={preferences.notifications ? '#16804A' : '#FFFFFF'}
              />
            </View>
          </SettingsSection>

          <SettingsSection title="Security" icon="shield-checkmark-outline" accent="#B42318" tint="#FDE8E7">
            <View style={styles.securityRow}>
              <Ionicons name="checkmark-circle" size={19} color="#16804A" />
              <Text style={styles.securityText}>Your account uses secure sign-in and authenticated access.</Text>
            </View>
            <Text style={styles.securityFootnote}>To change your password, use the Profile page.</Text>
          </SettingsSection>

          <Pressable
            accessibilityRole="button"
            disabled={isSaving}
            onPress={() => void saveSavings()}
            style={[styles.saveButton, isSaving && styles.saveButtonDisabled]}
          >
            {isSaving ? <ActivityIndicator color={colors.white} /> : <Ionicons name="checkmark" size={19} color={colors.white} />}
            <Text style={styles.saveButtonLabel}>{isSaving ? 'Saving...' : 'Save Changes'}</Text>
          </Pressable>

          <View style={styles.aboutRow}>
            <View style={styles.aboutIcon}>
              <Ionicons name="information-circle-outline" size={19} color="#2563EB" />
            </View>
            <View style={styles.flexOne}>
              <Text style={styles.aboutTitle}>About BudgetWise</Text>
              <Text style={styles.aboutText}>Version 1.0.0 · Data synced through the BudgetWise service</Text>
            </View>
          </View>
        </ScrollView>
      )}

      <AppBottomNavigation active="settings" />
    </SafeAreaView>
  );
}

function SettingsSection({
  title,
  icon,
  accent,
  tint,
  children,
}: {
  title: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  accent: string;
  tint: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeading}>
        <View style={[styles.sectionIcon, { backgroundColor: tint }]}>
          <Ionicons name={icon} size={19} color={accent} />
        </View>
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function OptionField<T extends string | number>({
  label,
  value,
  options,
  onSelect,
  helper,
}: {
  label: string;
  value: T;
  options: { label: string; value: T }[];
  onSelect: (value: T) => void;
  helper?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const selected = options.find((option) => option.value === value)?.label ?? String(value);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected}`}
        accessibilityHint="Opens a list of options"
        onPress={() => setIsOpen(true)}
        style={styles.optionButton}
      >
        <Text style={styles.optionValue} numberOfLines={1}>{selected}</Text>
        <Ionicons name="chevron-down" size={17} color={colors.textMuted} />
      </Pressable>
      {helper ? <Text style={styles.helpText}>{helper}</Text> : null}
      <Modal visible={isOpen} transparent animationType="fade" onRequestClose={() => setIsOpen(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setIsOpen(false)} accessibilityLabel="Close options" />
          <View style={styles.optionSheet}>
            <View style={styles.modalHeading}>
              <Text style={styles.modalTitle}>{label}</Text>
              <Pressable onPress={() => setIsOpen(false)} accessibilityRole="button" accessibilityLabel="Close">
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            <ScrollView>
              {options.map((option) => {
                const active = option.value === value;
                return (
                  <Pressable
                    key={String(option.value)}
                    onPress={() => {
                      setIsOpen(false);
                      onSelect(option.value);
                    }}
                    style={[styles.optionRow, active && styles.optionRowSelected]}
                  >
                    <Text style={[styles.optionRowLabel, active && styles.optionRowLabelSelected]}>{option.label}</Text>
                    {active ? <Ionicons name="checkmark" size={19} color={colors.brand} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  content: { gap: 14, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 26 },
  intro: { paddingHorizontal: 2, paddingBottom: 1 },
  subtitle: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  section: {
    padding: 16,
    borderRadius: radius.field,
    backgroundColor: colors.surface,
    ...shadow.field,
  },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 15 },
  sectionIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  sectionTitle: { color: colors.text, fontSize: 17, lineHeight: 23, fontWeight: '600' },
  sectionBody: { gap: 15 },
  field: { gap: 6 },
  label: { color: colors.text, fontSize: 13, lineHeight: 18, fontWeight: '500' },
  input: {
    height: 48,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.field,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 16,
  },
  optionButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.field,
    backgroundColor: colors.surface,
  },
  optionValue: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 20 },
  helpText: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
  notificationRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  notificationCopy: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  notificationIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  flexOne: { flex: 1 },
  securityRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  securityText: { flex: 1, color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  securityFootnote: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  saveButton: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.field,
    backgroundColor: colors.brand,
  },
  saveButtonDisabled: { opacity: 0.65 },
  saveButtonLabel: { color: colors.white, fontSize: 15, lineHeight: 20, fontWeight: '600' },
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: radius.field,
    backgroundColor: '#EFF6FF',
  },
  aboutIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#DBEAFE' },
  aboutTitle: { color: colors.text, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  aboutText: { marginTop: 3, color: colors.textMuted, fontSize: 11, lineHeight: 16 },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 28 },
  stateText: { color: colors.textMuted, fontSize: 13 },
  errorText: { color: colors.textMuted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  retryButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 18, borderRadius: radius.field, backgroundColor: colors.brand },
  retryLabel: { color: colors.white, fontSize: 14, fontWeight: '600' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(18,24,38,0.42)' },
  optionSheet: {
    maxHeight: '75%',
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 24,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: colors.background,
  },
  modalHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 14 },
  modalTitle: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  optionRow: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  optionRowSelected: { backgroundColor: '#EAF1FF' },
  optionRowLabel: { color: colors.text, fontSize: 14, lineHeight: 20 },
  optionRowLabelSelected: { color: colors.brand, fontWeight: '600' },
});
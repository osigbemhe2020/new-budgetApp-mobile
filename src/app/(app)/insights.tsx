import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBottomNavigation } from '@/components/navigation/AppBottomNavigation';
import { AppHeader } from '@/components/navigation/AppHeader';
import { request } from '@/lib/api/client';
import { useSession } from '@/session/SessionProvider';
import { colors, radius, shadow } from '@/theme/tokens';

type Transaction = {
  amount?: string | number;
  monthId?: number | string;
  month_id?: number | string;
  category?: string | null;
  expense_name?: string;
  created_at?: string;
  release_date?: string;
};

type CycleTotals = { id: string; order: number; income: number; expenses: number };
type CategoryTotal = { label: string; amount: number };
type InsightsData = {
  incomes: Transaction[];
  expenses: Transaction[];
  savingsRate: number;
  currency: string;
  backendBalance: number;
};

const chartColors = ['#004AC6', '#D0E1FB', '#4D556B'];

function amountOf(row: Transaction) {
  const amount = Number(row.amount);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

function currencyText(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `NGN ${Math.round(amount).toLocaleString('en-NG')}`;
  }
}

function expenseRows(body: any): Transaction[] {
  const rows = body?.expenses;
  if (Array.isArray(rows)) return rows;
  if (Array.isArray(rows?.released) || Array.isArray(rows?.unreleased)) {
    return [...(rows.unreleased ?? []), ...(rows.released ?? [])];
  }
  return [];
}

function cycleTotals(incomes: Transaction[], expenses: Transaction[]): CycleTotals[] {
  const cycles = new Map<string, CycleTotals>();
  const addRows = (rows: Transaction[], direction: 'income' | 'expenses') => {
    rows.forEach((row) => {
      const monthId = row.monthId ?? row.month_id;
      const date = String(row.created_at ?? row.release_date ?? '').slice(0, 10);
      const id = monthId != null ? String(monthId) : date.slice(0, 7);
      if (!id) return;
      const parsedOrder = Number(monthId);
      const cycle = cycles.get(id) ?? {
        id,
        order: Number.isFinite(parsedOrder) ? parsedOrder : Date.parse(`${date}T00:00:00`),
        income: 0,
        expenses: 0,
      };
      cycle[direction] += amountOf(row);
      cycles.set(id, cycle);
    });
  };

  addRows(incomes, 'income');
  addRows(expenses, 'expenses');
  return [...cycles.values()].sort((a, b) => a.order - b.order).slice(-6);
}

function incomeTotalFallback(incomes: Transaction[], expenses: Transaction[]) {
  return incomes.reduce((sum, row) => sum + amountOf(row), 0)
    - expenses.reduce((sum, row) => sum + amountOf(row), 0);
}

function categoryTotals(expenses: Transaction[]): CategoryTotal[] {
  const totals = new Map<string, number>();
  expenses.forEach((row) => {
    const category = row.category?.trim() || row.expense_name?.trim() || 'Other';
    totals.set(category, (totals.get(category) ?? 0) + amountOf(row));
  });
  const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1]);
  if (ranked.length <= 3) return ranked.map(([label, amount]) => ({ label, amount }));
  const top = ranked.slice(0, 2).map(([label, amount]) => ({ label, amount }));
  const remainder = ranked.slice(2).reduce((sum, [, amount]) => sum + amount, 0);
  return [...top, { label: 'Other', amount: remainder }];
}

export default function InsightsScreen() {
  const router = useRouter();
  const { session } = useSession();
  const [data, setData] = useState<InsightsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!session?.token) {
        setError('Your session is unavailable. Please sign in again.');
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError(null);
      const [incomeResult, expenseResult, savingsResult, settingsResult] = await Promise.all([
        request('/income', { token: session.token }),
        request('/expenses', { token: session.token }),
        request('/savings/settings', { token: session.token }),
        request('/settings', { token: session.token }),
      ]);
      if (!active) return;
      if (incomeResult.outcome !== 'ok' || expenseResult.outcome !== 'ok') {
        setError('Insights could not load. Check your connection and try again.');
        setIsLoading(false);
        return;
      }

      const savings = savingsResult.outcome === 'ok' ? savingsResult.body?.settings : null;
      const preferences = settingsResult.outcome === 'ok' ? settingsResult.body?.settings : null;
      const rate = Number(savings?.savings_percentage ?? 20);
      setData({
        incomes: Array.isArray(incomeResult.body?.incomes) ? incomeResult.body.incomes : [],
        expenses: expenseRows(expenseResult.body),
        savingsRate: Number.isFinite(rate) ? rate : 20,
        currency: typeof preferences?.currency === 'string' ? preferences.currency : 'NGN',
        backendBalance: Number(expenseResult.body?.current_cycle?.balance ?? incomeTotalFallback(incomeResult.body?.incomes, expenseRows(expenseResult.body))),
      });
      setIsLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [session?.token, refreshKey]);

  const refresh = () => setRefreshKey((key) => key + 1);
  const incomes = data?.incomes ?? [];
  const expenses = data?.expenses ?? [];
  const incomeTotal = incomes.reduce((sum, row) => sum + amountOf(row), 0);
  const expenseTotal = expenses.reduce((sum, row) => sum + amountOf(row), 0);
  const cycles = cycleTotals(incomes, expenses);
  const categories = categoryTotals(expenses);
  const savingsRate = data?.savingsRate ?? 20;
  const currency = data?.currency ?? 'NGN';
  const maxCycleAmount = Math.max(1, ...cycles.flatMap((cycle) => [cycle.income, cycle.expenses]));
  const topCategory = categories[0];
  const tip = !data
    ? error ?? 'Reading your latest transactions.'
    : !expenses.length
    ? 'Add expenses to see which categories take the largest share of your spending.'
    : incomeTotal > 0 && expenseTotal / incomeTotal > 0.8
      ? `Expenses use ${Math.round((expenseTotal / incomeTotal) * 100)}% of recorded income. Review discretionary spending to protect your savings.`
      : topCategory && expenseTotal > 0 && topCategory.amount / expenseTotal > 0.4
        ? `${topCategory.label} is your largest spending category at ${Math.round((topCategory.amount / expenseTotal) * 100)}%. Check whether your next cycle budget still fits.`
        : `Your recorded spending is below your income. Keep your ${savingsRate}% savings target on track.`;

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.pageHeading}>
          <Text accessibilityRole="header" style={styles.pageTitle}>Financial Insights</Text>
          <Text style={styles.pageSubtitle}>Your money intelligence</Text>
        </View>

        {error ? (
          <View style={styles.errorBanner}>
            <Ionicons name="cloud-offline-outline" size={20} color={colors.error} />
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={refresh} accessibilityRole="button"><Text style={styles.retryText}>Retry</Text></Pressable>
          </View>
        ) : null}

        <View style={styles.summaryGrid}>
          <SummaryCard icon="arrow-down-outline" label="Income" value={data ? currencyText(incomeTotal, currency) : isLoading ? '...' : '—'} />
          <SummaryCard icon="arrow-up-outline" label="Expenses" value={data ? currencyText(expenseTotal, currency) : isLoading ? '...' : '—'} />
          <SummaryCard icon="business-outline" label="Balance" value={data ? currencyText(data.backendBalance, currency) : isLoading ? '...' : '—'} />
          <SummaryCard icon="trending-up-outline" label="Savings Rate" value={data ? `${savingsRate}%` : isLoading ? '...' : '—'} highlight />
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Income vs Expenses</Text>
            <Text style={styles.sectionMeta}>Last 6 cycles</Text>
          </View>
          {isLoading ? <ChartLoading /> : error && !data ? <EmptyChart message="Retry to load your cycle history." /> : cycles.length ? (
            <>
              <View style={styles.chartPlot}>
                <View style={[styles.gridLine, styles.gridLineTop]} />
                <View style={[styles.gridLine, styles.gridLineMiddle]} />
                <View style={[styles.gridLine, styles.gridLineBottom]} />
                <View style={styles.cycleBars}>
                  {cycles.map((cycle, index) => (
                    <View key={cycle.id} style={styles.cycleColumn}>
                      <View style={styles.barPair}>
                        <View
                          accessibilityLabel={`Cycle ${index + 1} income ${currencyText(cycle.income, currency)}`}
                          style={[styles.incomeBar, { height: `${Math.max(2, (cycle.income / maxCycleAmount) * 100)}%` }]}
                        />
                        <View
                          accessibilityLabel={`Cycle ${index + 1} expenses ${currencyText(cycle.expenses, currency)}`}
                          style={[styles.expenseBar, { height: `${Math.max(2, (cycle.expenses / maxCycleAmount) * 100)}%` }]}
                        />
                      </View>
                      <Text style={styles.axisLabel}>C{index + 1}</Text>
                    </View>
                  ))}
                </View>
              </View>
              <View style={styles.chartLegend}>
                <LegendItem color="#004AC6" label="Income" />
                <LegendItem color="#BA1A1A" label="Expenses" />
              </View>
            </>
          ) : <EmptyChart message="Add income or expenses to compare your cycles." />}
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Spending by Category</Text>
          {isLoading ? <ChartLoading /> : error && !data ? <EmptyChart message="Retry to load your spending categories." /> : categories.length ? (
            <View style={styles.categoryContent}>
              <View style={[styles.categoryChartWrap, categoryPieStyle(categories, expenseTotal)]}>
                <View style={styles.categoryChartLabel}><Text style={styles.donutCenterLabel}>Total</Text></View>
              </View>
              <View style={styles.categoryLegend}>
                {categories.map((category, index) => (
                  <View key={category.label} style={styles.categoryRow}>
                    <View style={styles.categoryName}>
                      <View style={[styles.categoryDot, { backgroundColor: chartColors[index] }]} />
                      <Text numberOfLines={1} style={styles.categoryLabel}>{category.label}</Text>
                    </View>
                    <Text style={styles.categoryPercent}>
                      {expenseTotal > 0 ? Math.round((category.amount / expenseTotal) * 100) : 0}%
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : <EmptyChart message="No expenses recorded yet." />}
        </View>

        <View style={styles.tipCard}>
          <View style={styles.tipIcon}><Ionicons name="bulb" size={20} color="#2563EB" /></View>
          <View style={styles.tipContent}>
            <Text style={styles.tipTitle}>Smart Tip</Text>
            <Text style={styles.tipText}>{tip}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/(app)/settings' as any)}
              style={styles.tipAction}
            >
              <Text style={styles.tipActionText}>Review savings settings</Text>
              <Ionicons name="arrow-forward" size={15} color="#2563EB" />
            </Pressable>
          </View>
          <View pointerEvents="none" style={styles.tipAccent} />
        </View>
      </ScrollView>
      <AppBottomNavigation active="insights" />
    </SafeAreaView>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  highlight = false,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <View style={styles.summaryCard}>
      <View style={styles.summaryHeading}>
        <Ionicons name={icon} size={16} color={colors.textMuted} />
        <Text style={styles.summaryLabel} numberOfLines={1}>{label}</Text>
      </View>
      <Text style={[styles.summaryValue, highlight && styles.savingsValue]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

function ChartLoading() {
  return <View style={styles.chartState}><ActivityIndicator color={colors.brand} /></View>;
}

function EmptyChart({ message }: { message: string }) {
  return (
    <View style={styles.emptyChart}>
      <Ionicons name="bar-chart-outline" size={24} color={colors.iconMuted} />
      <Text style={styles.emptyChartText}>{message}</Text>
    </View>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendSwatch, { backgroundColor: color }]} />
      <Text style={styles.legendLabel}>{label}</Text>
    </View>
  );
}

function categoryPieStyle(categories: CategoryTotal[], total: number) {
  if (!categories.length || total <= 0) return {};
  if (Platform.OS !== 'web') {
    return {
      backgroundColor: categories.length === 1 ? chartColors[0] : chartColors[0],
    };
  }
  let end = 0;
  const stops = categories.map((category, index) => {
    const start = end;
    end += (category.amount / total) * 360;
    return `${chartColors[index]} ${start}deg ${end}deg`;
  });
  return {
    experimental_backgroundImage: `conic-gradient(from 0deg, ${stops.join(', ')})`,
  } as any;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  topBar: { height: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, backgroundColor: colors.brand },
  brandGroup: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.16)' },
  brandName: { color: colors.white, fontSize: 22, lineHeight: 30, fontWeight: '700' },
  refreshButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  content: { gap: 20, paddingHorizontal: 16, paddingTop: 22, paddingBottom: 28 },
  pageHeading: { gap: 3 },
  pageTitle: { color: colors.text, fontSize: 29, lineHeight: 38, fontWeight: '700' },
  pageSubtitle: { color: colors.textMuted, fontSize: 15, lineHeight: 22 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12, borderRadius: radius.field, backgroundColor: '#FFF0EF' },
  errorText: { flex: 1, color: colors.error, fontSize: 12, lineHeight: 17 },
  retryText: { color: colors.brand, fontSize: 12, fontWeight: '600' },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  summaryCard: { width: '48%', minHeight: 88, justifyContent: 'space-between', padding: 14, borderRadius: radius.card, backgroundColor: colors.surface, ...shadow.field },
  summaryHeading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  summaryLabel: { flexShrink: 1, color: colors.textMuted, fontSize: 12, lineHeight: 16, fontWeight: '500' },
  summaryValue: { color: colors.text, fontSize: 22, lineHeight: 29, fontWeight: '700' },
  savingsValue: { color: colors.brand },
  sectionCard: { gap: 16, padding: 16, borderRadius: radius.card, backgroundColor: colors.surface, ...shadow.card },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { color: colors.text, fontSize: 19, lineHeight: 27, fontWeight: '600' },
  sectionMeta: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
  chartPlot: { height: 168, position: 'relative', justifyContent: 'flex-end' },
  gridLine: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.divider },
  gridLineTop: { top: 8 },
  gridLineMiddle: { top: '50%' },
  gridLineBottom: { bottom: 28 },
  cycleBars: { height: 140, flexDirection: 'row', alignItems: 'stretch', justifyContent: 'space-around', gap: 4, paddingHorizontal: 4 },
  cycleColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  barPair: { width: '100%', height: 116, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 4 },
  incomeBar: { width: 12, maxWidth: '40%', borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: '#004AC6' },
  expenseBar: { width: 12, maxWidth: '40%', borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: '#BA1A1A' },
  axisLabel: { color: colors.textMuted, fontSize: 10, lineHeight: 14, fontWeight: '500' },
  chartLegend: { flexDirection: 'row', justifyContent: 'center', gap: 22, paddingTop: 2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendSwatch: { width: 10, height: 10, borderRadius: 2 },
  legendLabel: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
  chartState: { height: 140, alignItems: 'center', justifyContent: 'center' },
  emptyChart: { minHeight: 130, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20 },
  emptyChartText: { color: colors.textMuted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  categoryContent: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  categoryChartWrap: { width: 112, height: 112, justifyContent: 'center', borderRadius: 56, backgroundColor: '#EEF1F7', overflow: 'hidden' },
  categoryChartLabel: { position: 'absolute', left: 21, right: 21, top: 21, bottom: 21, alignItems: 'center', justifyContent: 'center', borderRadius: 35, backgroundColor: colors.surface },
  donutCenterLabel: { color: colors.textMuted, fontSize: 12, lineHeight: 16, fontWeight: '500' },
  categoryLegend: { flex: 1, gap: 12 },
  categoryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  categoryName: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7 },
  categoryDot: { width: 11, height: 11, borderRadius: 6 },
  categoryLabel: { flex: 1, color: colors.text, fontSize: 13, lineHeight: 19 },
  categoryPercent: { color: colors.textMuted, fontSize: 12, lineHeight: 18, fontWeight: '500' },
  tipCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, overflow: 'hidden', padding: 16, borderWidth: 1, borderColor: '#2563EB', borderRadius: radius.card, backgroundColor: '#F1F5F9', ...shadow.card },
  tipIcon: { paddingTop: 3 },
  tipContent: { flex: 1, gap: 7 },
  tipTitle: { color: colors.text, fontSize: 20, lineHeight: 28, fontWeight: '600' },
  tipText: { color: colors.textSubtle, fontSize: 14, lineHeight: 22 },
  tipAction: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, marginTop: 3, paddingVertical: 5 },
  tipActionText: { color: '#2563EB', fontSize: 12, lineHeight: 17, fontWeight: '600' },
  tipAccent: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 4, backgroundColor: '#2563EB' },
});
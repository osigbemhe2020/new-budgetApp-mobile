import React, { useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, shadow } from '@/theme/tokens';
import { formatCycleRange, formatDisplayDate } from '@/utils/date';
import { CATEGORIES } from './categories';
import { EntryForm } from './EntryForm';
import { formatNaira } from './money';
import type { Entry } from './types';
import { useEntries } from './useEntries';
import { useSession } from '@/session/SessionProvider';

const categoryLabel = (value: string) => CATEGORIES.find((c) => c.value === value)?.label ?? value;

function EntryRow({
  entry,
  onEdit,
  onDelete,
  deleting,
}: {
  entry: Entry;
  onEdit: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  const isIncome = entry.direction === 'income';
  const signed = isIncome ? entry.amountKobo : -entry.amountKobo;
  return (
    <View style={styles.row}>
      <Pressable
        style={styles.rowPressable}
        onPress={onEdit}
        disabled={deleting}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${entry.label}`}
      >
        <View style={[styles.entryIcon, isIncome ? styles.incomeIcon : styles.expenseIcon]}>
          <Ionicons
            name={isIncome ? 'arrow-up-outline' : 'arrow-down-outline'}
            size={18}
            color={isIncome ? '#004AC6' : '#BA1A1A'}
          />
        </View>
        <View style={styles.rowMain}>
          <Text style={styles.rowLabel}>{entry.label}</Text>
          <Text style={styles.rowMeta}>
            {categoryLabel(entry.category)} · {formatDisplayDate(entry.date)}
          </Text>
        </View>
        <View style={styles.rowAmount}>
          <Text style={[styles.amount, isIncome ? styles.income : styles.expense]}>
            {isIncome ? '+' : '−'}₦{formatNaira(Math.abs(signed))}
          </Text>
          <Text style={styles.rowMeta}>{isIncome ? 'Money in · Income' : 'Money out · Expense'}</Text>
        </View>
      </Pressable>

      <View style={styles.rowActions}>
        <Pressable
          style={[styles.iconAction, deleting && styles.disabledActionButton]}
          onPress={onEdit}
          accessibilityRole="button"
          accessibilityLabel="Edit entry"
          disabled={deleting}
        >
          <Ionicons name="create-outline" size={18} color={colors.textMuted} />
        </Pressable>
        <Pressable
          style={[styles.iconAction, deleting && styles.disabledActionButton]}
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel="Delete entry"
          disabled={deleting}
        >
          <Ionicons name="trash-outline" size={18} color={colors.error} />
        </Pressable>
      </View>
    </View>
  );
}

export function EntriesDashboard({
  userId,
  userName,
  view = 'home',
}: {
  userId: string;
  userName?: string;
  view?: 'home' | 'money';
}) {
  const { session } = useSession();
  const {
    entries,
    balanceKobo,
    incomeKobo,
    expenseKobo,
    savingsKobo,
    savingsRate,
    cycleStartDate,
    cycleEndDate,
    loadError,
    refresh,
    save,
    update,
    remove,
  } = useEntries(
    userId,
    session?.token ?? null,
    view === 'money' ? 100 : 20,
  );
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<Entry | null>(null);
  const [newDirection, setNewDirection] = useState<'income' | 'expense'>('expense');
  const [moneyDirection, setMoneyDirection] = useState<'income' | 'expense'>('income');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const deletingIdRef = useRef<string | null>(null);
  const listRef = useRef<FlatList<Entry>>(null);

  const clearDeleting = () => {
    deletingIdRef.current = null;
    setDeletingId(null);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingEntry(null);
  };

  const openNewEntry = (direction: 'income' | 'expense') => {
    setEditingEntry(null);
    setNewDirection(direction);
    setFormOpen(true);
  };

  const loaded = entries !== null;
  const visibleEntries = view === 'money'
    ? (entries ?? []).filter((entry) => entry.direction === moneyDirection)
    : entries ?? [];

  return (
    <View style={styles.screen}>
      <FlatList
        ref={listRef}
        data={visibleEntries}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => (
          <EntryRow
            entry={item}
            deleting={deletingId !== null}
            onEdit={() => {
              setEditingEntry(item);
              setFormOpen(true);
            }}
            onDelete={() => {
              if (deletingIdRef.current !== null) {
                return;
              }

              deletingIdRef.current = item.id;
              setDeletingId(item.id);
              const signed = item.direction === 'income' ? item.amountKobo : -item.amountKobo;

              Alert.alert(
                'Delete entry?',
                `Delete “${item.label}” (${formatNaira(signed)})? This cannot be undone.`,
                [
                  {
                    text: 'Cancel',
                    style: 'cancel',
                    onPress: () => {
                      clearDeleting();
                    },
                  },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                      closeForm();
                      try {
                        await remove(item.id);
                      } catch {
                        Alert.alert('Not deleted', 'The entry is still here.');
                      } finally {
                        clearDeleting();
                      }
                    },
                  },
                ],
                { cancelable: false },
              );
            }}
          />
        )}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          view === 'money' ? (
            <MoneyHeader
              direction={moneyDirection}
              onChangeDirection={setMoneyDirection}
              incomeKobo={incomeKobo}
              expenseKobo={expenseKobo}
              loadError={loadError}
              onRetry={refresh}
            />
          ) : (
          <View style={styles.dashboardContent}>
            <View style={styles.balanceCard}>
              <View style={styles.balanceTop}>
                <View>
                  <Text style={styles.welcome}>Welcome back{userName ? `, ${userName}` : ''} 👋</Text>
                  <Text style={styles.balanceLabel}>
                    {cycleStartDate && cycleEndDate
                      ? formatCycleRange(cycleStartDate, cycleEndDate)
                      : 'Cycle dates unavailable'}
                  </Text>
                </View>
                <View style={styles.balanceMark}>
                  <Ionicons name="wallet-outline" size={20} color={colors.white} />
                </View>
              </View>
              <View>
                <Text style={styles.balanceLabel}>Available balance</Text>
                <Text style={styles.balance}>₦{formatNaira(balanceKobo)}</Text>
              </View>
            </View>

            <View style={styles.metrics}>
              <MetricCard
                title="Income"
                direction="Money in"
                amount={incomeKobo}
                icon="arrow-up-outline"
                tone="income"
              />
              <MetricCard
                title="Expenses"
                direction="Money out"
                amount={expenseKobo}
                icon="arrow-down-outline"
                tone="expense"
              />
            </View>

            <View style={styles.savingsStrip}>
              <View style={styles.savingsStripIcon}>
                <Ionicons name="save-outline" size={18} color="#2563EB" />
              </View>
              <View style={styles.savingsStripCopy}>
                <Text style={styles.savingsStripLabel}>Projected Savings</Text>
                <Text style={styles.savingsStripValue}>₦{formatNaira(savingsKobo)}</Text>
              </View>
              {savingsRate != null ? (
                <View style={styles.savingsRatePill}>
                  <Text style={styles.savingsRateText}>{savingsRate}%</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.quickActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => openNewEntry('income')}
                style={[styles.quickAction, styles.incomeAction]}
              >
                <Ionicons name="add-outline" size={20} color={colors.white} />
                <Text style={styles.incomeActionText}>Add income</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => openNewEntry('expense')}
                style={[styles.quickAction, styles.expenseAction]}
              >
                <Ionicons name="add-outline" size={20} color={colors.primary} />
                <Text style={styles.expenseActionText}>Add expense</Text>
              </Pressable>
            </View>

            <View style={styles.activityHeader}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Recent activity</Text>
              {entries && entries.length > 5 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => listRef.current?.scrollToEnd({ animated: true })}
                >
                  <Text style={styles.seeAll}>See all</Text>
                </Pressable>
              ) : null}
            </View>
            {loadError ? (
              <View style={styles.notice}>
                <Text style={styles.noticeText}>{loadError}</Text>
                <Pressable onPress={refresh} accessibilityRole="button">
                  <Text style={styles.retry}>Try again</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
          )
        }
        ListEmptyComponent={
          loaded && !loadError ? (
            <View style={styles.empty}>
              <Ionicons name="receipt-outline" size={28} color={colors.iconMuted} />
              <Text style={styles.emptyTitle}>
                {view === 'money' ? `No ${moneyDirection === 'income' ? 'income' : 'expenses'} yet` : 'No activity yet'}
              </Text>
              <Text style={styles.emptyText}>
                {view === 'money'
                  ? `Add ${moneyDirection === 'income' ? 'income' : 'an expense'} to see it here.`
                  : 'Record income or expenses to see your available balance and activity here.'}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => openNewEntry(view === 'money' ? moneyDirection : 'income')}
                style={styles.emptyButton}
              >
                <Text style={styles.emptyButtonText}>
                  {view === 'money' ? `Add ${moneyDirection === 'income' ? 'income' : 'expense'}` : 'Add your first income'}
                </Text>
              </Pressable>
            </View>
          ) : null
        }
      />

      {view === 'money' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add ${moneyDirection === 'income' ? 'income' : 'expense'}`}
          onPress={() => openNewEntry(moneyDirection)}
          style={styles.floatingAdd}
        >
          <Ionicons name="add" size={28} color={colors.white} />
        </Pressable>
      ) : null}

      <Modal
        visible={formOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeForm}
      >
        <KeyboardAvoidingView
          style={styles.modal}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{editingEntry ? 'Edit entry' : 'New entry'}</Text>
            <Pressable onPress={closeForm} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            <EntryForm
              key={editingEntry?.id ?? `new-${newDirection}`}
              entry={editingEntry}
              initialDirection={newDirection}
              serverBacked={!!session?.token}
              onSave={async (entry) => {
                if (editingEntry) {
                  await update(editingEntry.id, {
                    direction: entry.direction,
                    amountKobo: entry.amountKobo,
                    label: entry.label,
                    category: entry.category,
                    date: entry.date,
                  });
                } else {
                  await save(entry); // throws if the write failed, so the form shows its error
                }
                closeForm();
              }}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function MetricCard({
  title,
  direction,
  amount,
  icon,
  tone,
}: {
  title: string;
  direction: string;
  amount: number;
  icon: 'arrow-up-outline' | 'arrow-down-outline';
  tone: 'income' | 'expense';
}) {
  const isIncome = tone === 'income';

  return (
    <View style={styles.metricCard}>
      <View style={styles.metricHeading}>
        <View style={[styles.metricIcon, isIncome ? styles.incomeIcon : styles.expenseIcon]}>
          <Ionicons name={icon} size={16} color={isIncome ? '#004AC6' : '#BA1A1A'} />
        </View>
        <View>
          <Text style={styles.metricTitle}>{title}</Text>
          <Text style={styles.metricDirection}>{direction}</Text>
        </View>
      </View>
      <Text style={styles.metricAmount} numberOfLines={1} adjustsFontSizeToFit>
        ₦{formatNaira(amount)}
      </Text>
    </View>
  );
}

function MoneyHeader({
  direction,
  onChangeDirection,
  incomeKobo,
  expenseKobo,
  loadError,
  onRetry,
}: {
  direction: 'income' | 'expense';
  onChangeDirection: (direction: 'income' | 'expense') => void;
  incomeKobo: number;
  expenseKobo: number;
  loadError: string | null;
  onRetry: () => void;
}) {
  const isIncome = direction === 'income';
  const total = isIncome ? incomeKobo : expenseKobo;

  return (
    <View style={styles.moneyHeader}>
      <View accessibilityRole="tablist" style={styles.segmentedControl}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: isIncome }}
          onPress={() => onChangeDirection('income')}
          style={[styles.segment, isIncome && styles.segmentActive]}
        >
          <Text style={[styles.segmentLabel, isIncome && styles.segmentLabelActive]}>Income</Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: !isIncome }}
          onPress={() => onChangeDirection('expense')}
          style={[styles.segment, !isIncome && styles.segmentActive]}
        >
          <Text style={[styles.segmentLabel, !isIncome && styles.segmentLabelActive]}>Expenses</Text>
        </Pressable>
      </View>

      <View style={styles.totalCard}>
        <Text style={styles.totalLabel}>{isIncome ? 'TOTAL INCOME' : 'TOTAL EXPENSES'}</Text>
        <Text style={[styles.totalAmount, isIncome ? styles.totalIncome : styles.totalExpense]}>
          ₦{formatNaira(total)}
        </Text>
        <View style={styles.periodPill}>
          <Ionicons name="calendar-outline" size={14} color={colors.textMuted} />
          <Text style={styles.periodText}>All recorded transactions</Text>
        </View>
      </View>

      <View style={styles.transactionsHeading}>
        <Text accessibilityRole="header" style={styles.transactionsTitle}>Transactions</Text>
        <Text style={styles.transactionCount}>Latest 100</Text>
      </View>

      {loadError ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{loadError}</Text>
          <Pressable onPress={onRetry} accessibilityRole="button">
            <Text style={styles.retry}>Try again</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { padding: 16, paddingBottom: 24, gap: 0 },
  dashboardContent: { gap: 18, marginBottom: 14 },
  moneyHeader: { gap: 20, marginBottom: 12 },
  segmentedControl: {
    height: 48,
    flexDirection: 'row',
    padding: 4,
    borderRadius: 12,
    backgroundColor: '#EDEDF9',
  },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  segmentActive: { backgroundColor: colors.background, ...shadow.card },
  segmentLabel: { color: colors.textMuted, fontSize: 16, lineHeight: 24, fontWeight: '500' },
  segmentLabelActive: { color: colors.brand },
  totalCard: {
    minHeight: 146,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(225,226,237,0.5)',
    borderRadius: 12,
    backgroundColor: colors.surface,
    ...shadow.field,
  },
  totalLabel: { color: colors.textMuted, fontSize: 14, lineHeight: 20, fontWeight: '500', letterSpacing: 0.6 },
  totalAmount: { fontSize: 25, lineHeight: 34, fontWeight: '600' },
  totalIncome: { color: '#16A34A' },
  totalExpense: { color: '#BA1A1A' },
  periodPill: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    paddingHorizontal: 10,
    borderRadius: 99,
    backgroundColor: '#F3F3FE',
  },
  periodText: { color: colors.textMuted, fontSize: 12, lineHeight: 16 },
  transactionsHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  transactionsTitle: { color: colors.text, fontSize: 17, lineHeight: 24, fontWeight: '600' },
  transactionCount: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
  floatingAdd: {
    position: 'absolute',
    right: 16,
    bottom: 18,
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
    backgroundColor: colors.primary,
    ...shadow.card,
  },
  balanceCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: colors.brand,
    borderRadius: radius.card,
    minHeight: 160,
    justifyContent: 'space-between',
    padding: 18,
    ...shadow.card,
  },
  balanceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  welcome: { color: colors.white, fontSize: 17, lineHeight: 24, fontWeight: '600' },
  balanceLabel: { marginTop: 3, color: 'rgba(255,255,255,0.78)', fontSize: 13, lineHeight: 20 },
  balance: { marginTop: 2, color: colors.white, fontSize: 32, lineHeight: 40, fontWeight: '700' },
  balanceMark: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  metrics: { flexDirection: 'row', gap: 12 },
  metricCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 104,
    justifyContent: 'space-between',
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(195,198,215,0.3)',
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    ...shadow.field,
  },
  metricHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metricIcon: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  incomeIcon: { backgroundColor: '#E7EDF9' },
  expenseIcon: { backgroundColor: '#FCEDEC' },
  metricTitle: { color: colors.textMuted, fontSize: 12, lineHeight: 16, fontWeight: '500' },
  metricDirection: { marginTop: 1, color: colors.textMuted, fontSize: 10, lineHeight: 14 },
  metricAmount: { color: colors.text, fontSize: 19, lineHeight: 26, fontWeight: '700' },
  savingsStrip: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(37,99,235,0.12)',
    borderRadius: radius.card,
    backgroundColor: '#EFF6FF',
  },
  savingsStripIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: '#DBEAFE' },
  savingsStripCopy: { flex: 1, gap: 2 },
  savingsStripLabel: { color: colors.textMuted, fontSize: 12, lineHeight: 16, fontWeight: '500' },
  savingsStripValue: { color: colors.text, fontSize: 20, lineHeight: 26, fontWeight: '700' },
  savingsRatePill: { minWidth: 48, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: '#FFFFFF' },
  savingsRateText: { color: '#2563EB', fontSize: 12, lineHeight: 16, fontWeight: '700' },
  quickActions: { flexDirection: 'row', gap: 12 },
  quickAction: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 24,
  },
  incomeAction: { backgroundColor: colors.primary },
  expenseAction: { borderWidth: 1, borderColor: colors.border, backgroundColor: 'transparent' },
  incomeActionText: { color: colors.white, fontSize: 13, fontWeight: '600' },
  expenseActionText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  activityHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  sectionTitle: { color: colors.text, fontSize: 20, lineHeight: 28, fontWeight: '700' },
  seeAll: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  notice: { gap: 8, padding: 12, borderRadius: radius.field, backgroundColor: '#FFF0EF' },
  noticeText: { color: colors.error, fontSize: 13, lineHeight: 18 },
  retry: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 32, paddingHorizontal: 24 },
  emptyTitle: { color: colors.text, fontSize: 16, lineHeight: 24, fontWeight: '600' },
  emptyText: { color: colors.textMuted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  emptyButton: { marginTop: 8, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, backgroundColor: colors.primary },
  emptyButtonText: { color: colors.white, fontSize: 13, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 72,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(195,198,215,0.4)',
  },
  rowPressable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minWidth: 0,
  },
  entryIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19 },
  rowMain: { flex: 1, gap: 2 },
  rowLabel: { color: colors.text, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  rowMeta: { color: colors.textMuted, fontSize: 11, lineHeight: 15 },
  rowAmount: { maxWidth: 116, alignItems: 'flex-end', gap: 2 },
  rowActions: {
    flexDirection: 'row',
    gap: 2,
    alignItems: 'center',
  },
  iconAction: {
    width: 30,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledActionButton: { opacity: 0.5 },
  amount: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  income: { color: colors.primary },
  expense: { color: colors.text },
  modal: { flex: 1, backgroundColor: colors.background },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  modalTitle: { color: colors.text, fontSize: 20, lineHeight: 28, fontWeight: '600' },
  close: { color: colors.primary, fontSize: 14, fontWeight: '500' },
  modalBody: { padding: 16, paddingBottom: 48 },
});
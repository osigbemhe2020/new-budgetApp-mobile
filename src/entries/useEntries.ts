import { useCallback, useEffect, useState } from 'react';
import {
  addEntry,
  deleteEntry,
  getCycleSummary,
  getEntryTotals,
  listRecentEntries,
  saveCycleSummary,
  upsertServerEntries,
  updateEntry,
} from './db';
import type { Entry, NewEntry } from './types';
import { request } from '@/lib/api/client';
import { koboToServerNaira, mapExpenseRows, mapIncomeRows, serverAmountToKobo } from '@/lib/api/mappers';

export function useEntries(userId: string | null, token: string | null = null, limit = 20) {
  const [entries, setEntries] = useState<Entry[] | null>(null); // null = not loaded yet
  const [balanceKobo, setBalanceKobo] = useState(0);
  const [incomeKobo, setIncomeKobo] = useState(0);
  const [expenseKobo, setExpenseKobo] = useState(0);
  const [savingsKobo, setSavingsKobo] = useState(0);
  const [savingsRate, setSavingsRate] = useState<number | null>(null);
  const [cycleStartDate, setCycleStartDate] = useState<string | null>(null);
  const [cycleEndDate, setCycleEndDate] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const [list, totals, cachedSummary] = await Promise.all([
        listRecentEntries(userId, limit),
        getEntryTotals(userId),
        getCycleSummary(userId),
      ]);

      setEntries(list);
      if (cachedSummary) {
        setIncomeKobo(cachedSummary.totalIncomeKobo);
        setExpenseKobo(cachedSummary.totalExpenseKobo);
        setBalanceKobo(cachedSummary.balanceKobo);
        setCycleStartDate(cachedSummary.cycleStartDate);
        setCycleEndDate(cachedSummary.cycleEndDate);
      } else {
        setIncomeKobo(totals.incomeKobo);
        setExpenseKobo(totals.expenseKobo);
        setBalanceKobo(totals.incomeKobo - totals.expenseKobo);
        setCycleStartDate(null);
        setCycleEndDate(null);
      }
      setLoadError(null);

      if (!token) return;

      const [incomeResult, expenseResult, savingsResult] = await Promise.all([
        request('/income', { token }),
        request('/expenses', { token }),
        request('/savings/settings', { token }),
      ]);

      if (incomeResult.outcome === 'ok' && expenseResult.outcome === 'ok') {
        const serverEntries = [
          ...mapIncomeRows(incomeResult.body),
          ...mapExpenseRows(expenseResult.body),
        ];
        await upsertServerEntries(userId, serverEntries);

        const currentCycle = expenseResult.body?.current_cycle;
        const monthSummary = expenseResult.body?.month_summary;
        await saveCycleSummary(userId, {
          totalIncomeKobo: serverAmountToKobo(monthSummary?.total_income ?? currentCycle?.total_income) || totals.incomeKobo,
          totalExpenseKobo: serverAmountToKobo(monthSummary?.total_expense ?? currentCycle?.total_expense) || totals.expenseKobo,
          balanceKobo: serverAmountToKobo(currentCycle?.balance ?? monthSummary?.balance),
          debtKobo: serverAmountToKobo(monthSummary?.debt_cost),
          cycleStartDate: currentCycle?.cycle_start_date ?? null,
          cycleEndDate: currentCycle?.cycle_end_date ?? null,
          fetchedAt: Date.now(),
        });

        const refreshed = await listRecentEntries(userId, limit);
        const summary = await getCycleSummary(userId);
        setEntries(refreshed);
        if (summary) {
          setIncomeKobo(summary.totalIncomeKobo);
          setExpenseKobo(summary.totalExpenseKobo);
          setBalanceKobo(summary.balanceKobo);
          setCycleStartDate(summary.cycleStartDate);
          setCycleEndDate(summary.cycleEndDate);
        }

        if (savingsResult.outcome === 'ok') {
          const savingsSettings = savingsResult.body?.settings;
          const cycleSummary = savingsResult.body?.current_cycle_summary;
          const rate = Number(savingsSettings?.savings_percentage);
          setSavingsRate(Number.isFinite(rate) ? rate : null);
          setSavingsKobo(serverAmountToKobo(cycleSummary?.projected_savings));
        }
        setLoadError(null);
      } else if (
        incomeResult.outcome === 'auth_required' ||
        expenseResult.outcome === 'auth_required'
      ) {
        setLoadError('Your session needs to be checked again. Showing cached entries.');
      } else {
        setLoadError('Could not refresh from the server. Showing cached entries.');
      }
    } catch {
      setLoadError('Could not read your entries. They have not been deleted.');
    }
  }, [userId, token, limit]);

  useEffect(() => {
    setEntries(null); // never show the previous user's entries while the new ones load
    setBalanceKobo(0);
    setIncomeKobo(0);
    setExpenseKobo(0);
    setSavingsKobo(0);
    setSavingsRate(null);
    setCycleStartDate(null);
    setCycleEndDate(null);
    refresh();
  }, [refresh]);

  // Pass this to <EntryForm onSave={save} />.
  // Rejects if the write fails. A failed refresh afterwards does NOT reject, because the entry is already saved.
  const save = useCallback(
    async (entry: NewEntry) => {
      if (!userId) throw new Error('Not signed in');

      if (!token) {
        await addEntry(userId, entry);
        await refresh();
        return;
      }

      const baseline = await request('/income', { token });
      if (baseline.outcome !== 'ok') {
        throw new Error(baseline.outcome === 'auth_required'
          ? 'Your session needs to be checked again.'
          : baseline.outcome === 'refused'
            ? baseline.message
            : 'Could not confirm the server baseline. Not saved.');
      }

      const amount = koboToServerNaira(entry.amountKobo);
      const result = entry.direction === 'income'
        ? await request('/income/add', {
            method: 'POST',
            token,
            body: { name: entry.label, amount: Number(amount) },
          })
        : await request('/expenses', {
            method: 'POST',
            token,
            body: {
              expense_name: entry.label,
              amount: Number(amount),
              category: entry.category,
            },
          });

      if (result.outcome === 'ok') {
        await refresh();
        return;
      }
      if (result.outcome === 'refused') throw new Error(result.message);
      if (result.outcome === 'auth_required') throw new Error('Your session needs to be checked again. Not saved.');
      throw new Error('Could not confirm the save. Not saved.');
    },
    [userId, token, refresh]
  );

  // Writes the update, then reloads the canonical list and balance from SQLite so they
  // stay in sync without manually patching state.
  const update = useCallback(
    async (id: string, update: Pick<NewEntry, 'direction' | 'amountKobo' | 'label' | 'category' | 'date'>) => {
      if (!userId) throw new Error('Not signed in');
      const entry = entries?.find((item) => item.id === id);

      if (token && entry?.origin === 'server' && entry.serverId != null) {
        const amount = koboToServerNaira(update.amountKobo);
        const result = update.direction === 'income'
          ? await request(`/income/${entry.serverId}`, {
              method: 'PUT', token,
              body: { name: update.label, amount: Number(amount) },
            })
          : await request(`/expenses/${entry.serverId}`, {
              method: 'PUT', token,
              body: { expense_name: update.label, amount: Number(amount), category: update.category },
            });
        if (result.outcome !== 'ok') {
          throw new Error(result.outcome === 'refused' ? result.message : 'Could not update the server entry.');
        }
        await refresh();
        return;
      }

      await updateEntry(userId, id, update);
      await refresh();
    },
    [userId, token, entries, refresh]
  );

  // Deletes the row, then reloads the canonical list and balance from SQLite. If the
  // delete fails, the row must remain visible; if the reload fails afterwards, we reuse
  // the existing read-error notice instead of reporting a failed delete.
  const remove = useCallback(
    async (id: string) => {
      if (!userId) throw new Error('Not signed in');
      const entry = entries?.find((item) => item.id === id);

      if (token && entry?.origin === 'server' && entry.serverId != null) {
        const path = entry.direction === 'income'
          ? `/income/${entry.serverId}`
          : `/expenses/${entry.serverId}`;
        const result = await request(path, { method: 'DELETE', token });
        if (result.outcome !== 'ok') {
          throw new Error(result.outcome === 'refused' ? result.message : 'Could not delete the server entry.');
        }
        await refresh();
        return;
      }

      await deleteEntry(userId, id);
      await refresh();
    },
    [userId, token, entries, refresh]
  );

  return {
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
  };
}
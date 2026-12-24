import { useCallback, useEffect, useState } from 'react';
import { addEntry, deleteEntry, getEntryTotals, listRecentEntries, updateEntry } from './db';
import type { Entry, NewEntry } from './types';

export function useEntries(userId: string | null, limit = 20) {
  const [entries, setEntries] = useState<Entry[] | null>(null); // null = not loaded yet
  const [balanceKobo, setBalanceKobo] = useState(0);
  const [incomeKobo, setIncomeKobo] = useState(0);
  const [expenseKobo, setExpenseKobo] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const [list, totals] = await Promise.all([listRecentEntries(userId, limit), getEntryTotals(userId)]);
      setEntries(list);
      setIncomeKobo(totals.incomeKobo);
      setExpenseKobo(totals.expenseKobo);
      setBalanceKobo(totals.incomeKobo - totals.expenseKobo);
      setLoadError(null);
    } catch {
      // Don't fall back to the empty state here: it would look like the data was lost.
      setLoadError('Could not read your entries. They have not been deleted.');
    }
  }, [userId, limit]);

  useEffect(() => {
    setEntries(null); // never show the previous user's entries while the new ones load
    setBalanceKobo(0);
    setIncomeKobo(0);
    setExpenseKobo(0);
    refresh();
  }, [refresh]);

  // Pass this to <EntryForm onSave={save} />.
  // Rejects if the write fails. A failed refresh afterwards does NOT reject, because the entry is already saved.
  const save = useCallback(
    async (entry: NewEntry) => {
      if (!userId) throw new Error('Not signed in');
      await addEntry(userId, entry);
      await refresh();
    },
    [userId, refresh]
  );

  // Writes the update, then reloads the canonical list and balance from SQLite so they
  // stay in sync without manually patching state.
  const update = useCallback(
    async (id: string, update: Pick<NewEntry, 'direction' | 'amountKobo' | 'label' | 'category' | 'date'>) => {
      if (!userId) throw new Error('Not signed in');
      await updateEntry(userId, id, update);
      await refresh();
    },
    [userId, refresh]
  );

  // Deletes the row, then reloads the canonical list and balance from SQLite. If the
  // delete fails, the row must remain visible; if the reload fails afterwards, we reuse
  // the existing read-error notice instead of reporting a failed delete.
  const remove = useCallback(
    async (id: string) => {
      if (!userId) throw new Error('Not signed in');
      await deleteEntry(userId, id);
      await refresh();
    },
    [userId, refresh]
  );

  return { entries, balanceKobo, incomeKobo, expenseKobo, loadError, refresh, save, update, remove };
}
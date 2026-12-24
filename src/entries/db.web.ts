import AsyncStorage from '@react-native-async-storage/async-storage';
import { calculateBalanceKobo, sortEntriesByDate } from './money';
import type { Entry, NewEntry } from './types';
import type { EntryTotals, EntryUpdate } from './db';

const STORAGE_PREFIX = '@budgetwise/entries/';
const writeQueues = new Map<string, Promise<void>>();

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${encodeURIComponent(userId)}`;
}

async function readEntries(userId: string): Promise<Entry[]> {
  const raw = await AsyncStorage.getItem(storageKey(userId));
  if (!raw) return [];

  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error('Stored entries are invalid.');
  }

  return parsed as Entry[];
}

async function updateEntries(userId: string, update: (entries: Entry[]) => Entry[]) {
  const key = storageKey(userId);
  const previous = writeQueues.get(key) ?? Promise.resolve();
  const operation = previous.catch(() => undefined).then(async () => {
    const entries = await readEntries(userId);
    await AsyncStorage.setItem(key, JSON.stringify(update(entries)));
  });

  writeQueues.set(key, operation);
  try {
    await operation;
  } finally {
    if (writeQueues.get(key) === operation) {
      writeQueues.delete(key);
    }
  }
}

export type { EntryUpdate };

export async function listRecentEntries(userId: string, limit = 20): Promise<Entry[]> {
  return sortEntriesByDate(await readEntries(userId)).slice(0, limit);
}

export async function getBalanceKobo(userId: string): Promise<number> {
  return calculateBalanceKobo(await readEntries(userId));
}

export async function getEntryTotals(userId: string): Promise<EntryTotals> {
  return (await readEntries(userId)).reduce<EntryTotals>(
    (totals, entry) => {
      if (entry.direction === 'income') totals.incomeKobo += entry.amountKobo;
      else totals.expenseKobo += entry.amountKobo;
      return totals;
    },
    { incomeKobo: 0, expenseKobo: 0 },
  );
}

export async function addEntry(userId: string, entry: NewEntry): Promise<void> {
  await updateEntries(userId, (entries) => {
    if (entries.some((existing) => existing.id === entry.id)) return entries;
    return [...entries, { ...entry, createdAt: Date.now() }];
  });
}

export async function updateEntry(userId: string, id: string, update: EntryUpdate): Promise<void> {
  let changed = false;
  await updateEntries(userId, (entries) => entries.map((entry) => {
    if (entry.id !== id) return entry;
    changed = true;
    return { ...entry, ...update };
  }));

  if (!changed) {
    throw new Error('Entry not found or not editable by this user');
  }
}

export async function deleteEntry(userId: string, id: string): Promise<void> {
  let removed = false;
  await updateEntries(userId, (entries) => entries.filter((entry) => {
    if (entry.id !== id) return true;
    removed = true;
    return false;
  }));

  if (!removed) {
    throw new Error('Entry not found or not deletable by this user');
  }
}
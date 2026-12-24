import * as SQLite from 'expo-sqlite';
import type { Entry, NewEntry } from './types';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function open() {
  const db = await SQLite.openDatabaseAsync('budget.db');
  await db.execAsync('PRAGMA journal_mode = WAL;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((row?.user_version ?? 0) < 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS entries (
          id TEXT PRIMARY KEY NOT NULL,
          user_id TEXT NOT NULL,
          direction TEXT NOT NULL CHECK (direction IN ('income','expense')),
          amount_kobo INTEGER NOT NULL CHECK (amount_kobo > 0),
          label TEXT NOT NULL,
          category TEXT NOT NULL,
          entry_date TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_entries_user_created
          ON entries (user_id, created_at DESC);
        PRAGMA user_version = 1;
      `);
    });
  }

  const version = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
  if (version < 2) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        ALTER TABLE entries ADD COLUMN server_id INTEGER;
        ALTER TABLE entries ADD COLUMN origin TEXT NOT NULL DEFAULT 'legacy';
        ALTER TABLE entries ADD COLUMN sync_state TEXT NOT NULL DEFAULT 'legacy';
        CREATE UNIQUE INDEX IF NOT EXISTS idx_entries_server_unique
          ON entries (user_id, direction, server_id)
          WHERE server_id IS NOT NULL;
        CREATE TABLE IF NOT EXISTS cycle_summary (
          user_id TEXT PRIMARY KEY NOT NULL,
          total_income_kobo INTEGER NOT NULL,
          total_expense_kobo INTEGER NOT NULL,
          balance_kobo INTEGER NOT NULL,
          debt_kobo INTEGER NOT NULL DEFAULT 0,
          cycle_start_date TEXT,
          cycle_end_date TEXT,
          fetched_at INTEGER NOT NULL
        );
        PRAGMA user_version = 2;
      `);
    });
  }
  return db;
}

export function getDb() {
  if (!dbPromise) {
    dbPromise = open().catch((e) => {
      dbPromise = null; // don't cache a failure, allow a retry
      throw e;
    });
  }
  return dbPromise;
}

export type EntryUpdate = Pick<NewEntry, 'direction' | 'amountKobo' | 'label' | 'category' | 'date'>;

// Updates the editable fields on a row while preserving created_at.
// The match is by both id and user_id, so one account cannot edit another user's row.
// A no-op update indicates the row did not change, so it is surfaced as an error.
export async function updateEntry(userId: string, id: string, e: EntryUpdate): Promise<void> {
  const db = await getDb();
  const result = await db.runAsync(
    `UPDATE entries
        SET direction = ?,
            amount_kobo = ?,
            label = ?,
            category = ?,
            entry_date = ?
      WHERE id = ?
        AND user_id = ?`,
    e.direction, e.amountKobo, e.label, e.category, e.date, id, userId
  );

  const changed = typeof (result as { changes?: number } | undefined)?.changes === 'number'
    ? (result as { changes: number }).changes
    : 0;

  if (changed === 0) {
    throw new Error('Entry not found or not editable by this user');
  }
}

export async function deleteEntry(userId: string, id: string): Promise<void> {
  const db = await getDb();
  const result = await db.runAsync(
    `DELETE FROM entries
      WHERE id = ?
        AND user_id = ?`,
    id, userId
  );

  const removed = typeof (result as { changes?: number } | undefined)?.changes === 'number'
    ? (result as { changes: number }).changes
    : 0;

  if (removed === 0) {
    throw new Error('Entry not found or not deletable by this user');
  }
}

// Resolves only after SQLite has committed the row. Throws on any failure.
// A single INSERT is atomic, so no explicit transaction is needed.
// INSERT OR IGNORE + a stable id means retrying the same entry cannot create a duplicate.
export async function addEntry(userId: string, e: NewEntry): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR IGNORE INTO entries
       (id, user_id, direction, amount_kobo, label, category, entry_date, created_at, server_id, origin, sync_state)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 'legacy', 'legacy')`,
    e.id, userId, e.direction, e.amountKobo, e.label, e.category, e.date, Date.now()
  );
}

// Sort by the actual money movement date, newest first, with created_at only as
// the tie-breaker for rows that share the same day. This keeps a past-dated entry
// above newer records when the day is later, without creating a migration.
export async function listRecentEntries(userId: string, limit = 20): Promise<Entry[]> {
  const db = await getDb();
  return db.getAllAsync<Entry>(
    `SELECT id, direction, amount_kobo AS amountKobo, label, category,
            entry_date AS date, created_at AS createdAt,
            server_id AS serverId, origin, sync_state AS syncState
       FROM entries
      WHERE user_id = ?
      ORDER BY entry_date DESC, created_at DESC
      LIMIT ?`,
    userId, limit
  );
}

// Balance = money in minus money out, worked out from the rows every time (never stored),
// so it can't drift out of sync with the list. Negative is allowed.
export async function getBalanceKobo(userId: string): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ balance: number }>(
    `SELECT COALESCE(SUM(CASE direction WHEN 'income' THEN amount_kobo ELSE -amount_kobo END), 0) AS balance
       FROM entries
      WHERE user_id = ?`,
    userId
  );
  return row?.balance ?? 0;
}

export async function upsertServerEntries(userId: string, entries: Entry[]): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const entry of entries) {
      if (entry.serverId == null) continue;
      await db.runAsync(
        `INSERT INTO entries
           (id, user_id, direction, amount_kobo, label, category, entry_date, created_at, server_id, origin, sync_state)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'server', 'synced')
         ON CONFLICT(id) DO UPDATE SET
           direction = excluded.direction,
           amount_kobo = excluded.amount_kobo,
           label = excluded.label,
           category = excluded.category,
           entry_date = excluded.entry_date,
           created_at = excluded.created_at,
           origin = 'server',
           sync_state = 'synced'`,
        entry.id, userId, entry.direction, entry.amountKobo, entry.label,
        entry.category ?? '', entry.date, entry.createdAt, entry.serverId
      );
    }
  });
}

export type CycleSummary = {
  totalIncomeKobo: number;
  totalExpenseKobo: number;
  balanceKobo: number;
  debtKobo: number;
  cycleStartDate: string | null;
  cycleEndDate: string | null;
  fetchedAt: number;
};

export async function saveCycleSummary(userId: string, summary: CycleSummary): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO cycle_summary
       (user_id, total_income_kobo, total_expense_kobo, balance_kobo, debt_kobo,
        cycle_start_date, cycle_end_date, fetched_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       total_income_kobo = excluded.total_income_kobo,
       total_expense_kobo = excluded.total_expense_kobo,
       balance_kobo = excluded.balance_kobo,
       debt_kobo = excluded.debt_kobo,
       cycle_start_date = excluded.cycle_start_date,
       cycle_end_date = excluded.cycle_end_date,
       fetched_at = excluded.fetched_at`,
    userId, summary.totalIncomeKobo, summary.totalExpenseKobo, summary.balanceKobo,
    summary.debtKobo, summary.cycleStartDate, summary.cycleEndDate, summary.fetchedAt
  );
}

export async function getCycleSummary(userId: string): Promise<CycleSummary | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{
    total_income_kobo: number;
    total_expense_kobo: number;
    balance_kobo: number;
    debt_kobo: number;
    cycle_start_date: string | null;
    cycle_end_date: string | null;
    fetched_at: number;
  }>('SELECT * FROM cycle_summary WHERE user_id = ?', userId);
  if (!row) return null;
  return {
    totalIncomeKobo: row.total_income_kobo,
    totalExpenseKobo: row.total_expense_kobo,
    balanceKobo: row.balance_kobo,
    debtKobo: row.debt_kobo,
    cycleStartDate: row.cycle_start_date,
    cycleEndDate: row.cycle_end_date,
    fetchedAt: row.fetched_at,
  };
}

export type EntryTotals = {
  incomeKobo: number;
  expenseKobo: number;
};

export async function getEntryTotals(userId: string): Promise<EntryTotals> {
  const db = await getDb();
  const row = await db.getFirstAsync<EntryTotals>(
    `SELECT
       COALESCE(SUM(CASE WHEN direction = 'income' THEN amount_kobo ELSE 0 END), 0) AS incomeKobo,
       COALESCE(SUM(CASE WHEN direction = 'expense' THEN amount_kobo ELSE 0 END), 0) AS expenseKobo
     FROM entries
     WHERE user_id = ?`,
    userId
  );

  return {
    incomeKobo: row?.incomeKobo ?? 0,
    expenseKobo: row?.expenseKobo ?? 0,
  };
}

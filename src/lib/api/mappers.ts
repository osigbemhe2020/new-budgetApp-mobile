import type { Direction, Entry } from '@/entries/types';

export function serverAmountToKobo(value: unknown): number {
  const naira = Number(value);
  if (!Number.isFinite(naira) || naira <= 0) return 0;
  return Math.round(naira * 100);
}

export function koboToServerNaira(kobo: number): string {
  return (kobo / 100).toFixed(2);
}

export function mapIncomeRows(body: any): Entry[] {
  const rows = Array.isArray(body?.incomes) ? body.incomes : [];
  return rows.map((row: any) => ({
    id: `server-income-${row.id}`,
    serverId: Number(row.id),
    origin: 'server' as const,
    syncState: 'synced' as const,
    direction: 'income' as Direction,
    amountKobo: serverAmountToKobo(row.amount),
    label: String(row.source_name ?? row.name ?? 'Income'),
    category: '' as any,
    date: String(row.created_at ?? '').slice(0, 10),
    createdAt: row.created_at ? new Date(row.created_at).getTime() : 0,
  }));
}

export function mapExpenseRows(body: any): Entry[] {
  const nested = body?.expenses;
  const rows = Array.isArray(nested)
    ? nested
    : Array.isArray(nested?.unreleased) || Array.isArray(nested?.released)
      ? [...(nested.unreleased ?? []), ...(nested.released ?? [])]
      : [];

  return rows.map((row: any) => ({
    id: `server-expense-${row.id}`,
    serverId: Number(row.id),
    origin: 'server' as const,
    syncState: 'synced' as const,
    direction: 'expense' as Direction,
    amountKobo: serverAmountToKobo(row.amount),
    label: String(row.expense_name ?? row.name ?? 'Expense'),
    category: String(row.category ?? '') as any,
    date: String(row.created_at ?? row.release_date ?? '').slice(0, 10),
    createdAt: row.created_at ? new Date(row.created_at).getTime() : 0,
  }));
}

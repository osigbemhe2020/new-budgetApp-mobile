import { jwtDecode } from 'jwt-decode';

export type SessionUser = {
  userId: number;
  username: string;
  email: string;
  created_at?: string;
};

type UnknownRecord = Record<string, unknown>;

function readPositiveInteger(...values: unknown[]): number | null {
  for (const value of values) {
    if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) {
      return value;
    }
    if (typeof value === 'string' && /^\d+$/.test(value)) {
      const parsed = Number(value);
      if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
    }
  }
  return null;
}

export function normalizeSessionUser(rawUser: unknown, token: string): SessionUser | null {
  const raw = rawUser && typeof rawUser === 'object'
    ? rawUser as UnknownRecord
    : null;

  let tokenUserId: number | null = null;
  try {
    const claims = jwtDecode<{ id?: unknown }>(token);
    tokenUserId = readPositiveInteger(claims.id);
  } catch {
    // The session may still be usable offline when the token cannot be decoded.
  }

  const userId = readPositiveInteger(
    raw?.userId,
    raw?.UserID,
    raw?.id,
    raw?.ID,
    raw?.Id,
    tokenUserId,
  );

  if (!userId) return null;

  const username = typeof raw?.username === 'string'
    ? raw.username
    : typeof raw?.FullName === 'string'
      ? raw.FullName
      : typeof raw?.name === 'string'
        ? raw.name
        : '';
  const email = typeof raw?.email === 'string'
    ? raw.email
    : typeof raw?.Email === 'string'
      ? raw.Email
      : '';
  const createdAt = typeof raw?.created_at === 'string' ? raw.created_at : undefined;

  return {
    userId,
    username,
    email,
    ...(createdAt ? { created_at: createdAt } : {}),
  };
}

export function getAccountUserId(user: SessionUser | null | undefined): string | null {
  if (!user) return null;
  const userId = readPositiveInteger(user.userId);
  return userId ? String(userId) : null;
}

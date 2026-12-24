import { API_BASE_URL } from './config';

export type ApiResult =
  | { outcome: 'ok'; status: number; body: any }
  | { outcome: 'refused'; status: number; message: string; body: any }
  | { outcome: 'auth_required'; status: number; message: string }
  | { outcome: 'unknown'; status: number | null; message: string };

export type ApiRequest = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  token: string;
  timeoutMs?: number;
};

function messageFromBody(body: any, fallback: string): string {
  if (typeof body?.message === 'string' && body.message.trim()) return body.message;
  return fallback;
}

function classifyStatus(status: number, body: any): 'refused' | 'auth_required' | 'unknown' {
  const message = typeof body?.message === 'string' ? body.message.toLowerCase() : '';

  if (status === 401) return 'auth_required';
  if (status === 403 && (message.includes('token') || message.includes('authentication'))) {
    return 'auth_required';
  }
  if (status === 400) return 'refused';
  if (status === 403) {
    if (
      message.includes('locked') ||
      message.includes('cycle') ||
      body?.cycles_remaining != null
    ) return 'refused';
  }
  return 'unknown';
}

export async function request(path: string, options: ApiRequest): Promise<ApiResult> {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 12000;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${options.token}`,
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });

    let body: any = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }

    if (response.ok) return { outcome: 'ok', status: response.status, body };

    const classification = classifyStatus(response.status, body);
    if (classification === 'refused') {
      return {
        outcome: 'refused',
        status: response.status,
        message: messageFromBody(body, 'The server refused this request.'),
        body,
      };
    }
    if (classification === 'auth_required') {
      return {
        outcome: 'auth_required',
        status: response.status,
        message: messageFromBody(body, 'Your session is no longer valid.'),
      };
    }
    return {
      outcome: 'unknown',
      status: response.status,
      message: messageFromBody(body, 'The server could not complete this request.'),
    };
  } catch (error) {
    return {
      outcome: 'unknown',
      status: null,
      message: error instanceof Error && error.name === 'AbortError'
        ? 'The request timed out.'
        : 'Could not reach the server.',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

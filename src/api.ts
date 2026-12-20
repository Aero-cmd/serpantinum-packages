import type { Job, JobStartResponse } from './types';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { signal, headers: { Accept: 'application/json' } });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the local Packages service. Is the server running?', 0);
  }
  const data = await parseBody(res);
  if (!res.ok) {
    const message = (data as { error?: string } | null)?.error || `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}

export async function apiPost<T>(path: string, body: unknown): Promise<{ status: number; data: T }> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Cannot reach the local Packages service. Is the server running?', 0);
  }
  const data = await parseBody(res);
  if (!res.ok && res.status !== 412) {
    const message = (data as { error?: string } | null)?.error || `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return { status: res.status, data: data as T };
}

export function startJob(items: unknown[]): Promise<{ status: number; data: JobStartResponse }> {
  return apiPost<JobStartResponse>('/api/jobs', { items });
}

export function getJob(id: string): Promise<Job> {
  return apiGet<Job>(`/api/jobs/${encodeURIComponent(id)}`);
}

export function openJobTerminal(id: string): Promise<{ status: number; data: { ok: boolean; jobId: string } }> {
  return apiPost<{ ok: boolean; jobId: string }>(`/api/jobs/${encodeURIComponent(id)}/terminal`, {});
}

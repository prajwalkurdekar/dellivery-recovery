export class RequestError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function requestJson<T>(path: string, { token, body, signal }: {
  token?: string; body?: object; signal?: AbortSignal
} = {}): Promise<T> {
  const response = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}), signal
  });
  const result = await response.json();
  if (!response.ok) throw new RequestError(response.status, result.error || 'Couldn’t connect. Please try again.');
  return result as T;
}

export function messageId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // Secure random bytes remain available on a local HTTP network preview.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const value = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return [value.slice(0, 8), value.slice(8, 12), value.slice(12, 16), value.slice(16, 20), value.slice(20)].join('-');
}

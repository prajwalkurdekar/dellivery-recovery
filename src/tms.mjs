import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

export const TMS_URL = 'https://d2fx6o52qv8n2b.cloudfront.net';
export const keyScope = key => createHash('sha256').update(key).digest('hex');

export class TmsError extends Error {
  constructor(status) {
    super('The transport system did not return a successful response');
    this.status = status;
  }
  get uncertain() {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

export class TmsClient {
  constructor({ base = TMS_URL, fetcher = fetch, spacing = 2100, retries = 3 } = {}) {
    this.base = base;
    this.fetcher = fetcher;
    this.spacing = spacing;
    this.retries = retries;
    this.windows = new Map();
  }

  async request(key, path, { body, operation, maxRetries = this.retries } = {}) {
    const scope = keyScope(key);
    for (let attempt = 0; ; attempt++) {
      // Reserve a start time synchronously so concurrent calls share the same quota.
      const now = Date.now();
      const start = Math.max(now, this.windows.get(scope) || 0);
      this.windows.set(scope, start + this.spacing);
      await sleep(Math.max(0, start - now));
      let error;
      let delay;
      try {
        const headers = { Authorization: `Bearer ${key}` };
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        if (operation) headers['Idempotency-Key'] = operation;
        const response = await this.fetcher(this.base + path, {
          method: body === undefined ? 'GET' : 'POST', headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(5500)
        });
        if (response.ok) return await response.json();
        error = new TmsError(response.status);
        const retryAfter = response.headers.get('Retry-After');
        if (retryAfter) delay = /^\d+$/.test(retryAfter)
          ? Number(retryAfter) * 1000 : Math.max(0, Date.parse(retryAfter) - Date.now());
        if (Number.isFinite(delay)) {
          this.windows.set(scope, Math.max(this.windows.get(scope) || 0, Date.now() + delay));
        }
      } catch {
        error = new TmsError(0);
      }
      if (!error.uncertain || attempt >= maxRetries) throw error;
      await sleep(Math.max(delay || 0, 250 * 2 ** attempt + Math.random() * 200));
    }
  }

  async *pages(key, { status = 'open', awb } = {}) {
    let page = 1;
    const seen = new Set();
    while (page !== null && !seen.has(page)) {
      seen.add(page);
      const query = new URLSearchParams({ status, page, per_page: 50 });
      if (awb) query.set('awb', awb);
      const result = await this.request(key, '/v1/ndr?' + query);
      yield result.data;
      page = result.next_page ?? null;
    }
  }

  async ndr(key, awb) {
    for (const status of ['open', 'closed']) {
      for await (const page of this.pages(key, { status, awb })) {
        const match = page.find(event => event.awb === awb);
        if (match) return match;
      }
    }
    throw new TmsError(404);
  }

  shipment(key, awb) {
    return this.request(key, '/v1/shipments/' + encodeURIComponent(awb));
  }

  async apply(key, awb, action) {
    const path = '/v1/shipments/' + encodeURIComponent(awb) + '/' + action.type;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await this.request(key, path, { body: action.body, operation: action.id, maxRetries: 0 });
      } catch (error) {
        if (!error.uncertain) {
          if (attempt || action.dispatched) {
            const current = await this.shipment(key, awb);
            if (matches(current, action)) return current;
          }
          if (![409, 422].includes(error.status) || !attempt) throw error;
        }
      }
      const shipment = await this.shipment(key, awb);
      if (matches(shipment, action)) return shipment;
    }
    throw new TmsError(0);
  }
}

export function matches(shipment, { type, body }) {
  if (type === 'reattempt') return shipment.next_attempt?.date === body.date
    && shipment.next_attempt?.slot === body.slot;
  if (type === 'address') return ['line1', 'city', 'pincode', 'landmark']
    .every(field => String(shipment.address?.[field] ?? '') === String(body[field] ?? ''));
  if (type === 'payment-mode') return ['prepaid', 'prepaid_pending'].includes(shipment.payment_mode?.toLowerCase());
  if (type === 'opt-out') return shipment.opted_out === true;
  return ['RTO', 'RTO_CONFIRMED'].includes(shipment.status?.toUpperCase());
}

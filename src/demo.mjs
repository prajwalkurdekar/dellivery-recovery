import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { scenarios } from './practice.mjs';
import { demoActive } from './pairing.mjs';
import { keyScope, TmsClient, TmsError } from './tms.mjs';

export function demoClient(store, fetcher) {
  return new TmsClient({
    fetcher, spacing: 0, retries: 2, maxWait: 1500,
    reserve(scope, path) {
      // Keep capacity for in-progress conversations when many guests arrive together.
      const limit = path === '/v1/sandbox/ndr' ? 20 : 30;
      if (!store.reserveDemoRequest(scope, limit)) throw new TmsError(429);
    }
  });
}

// Sandbox creation can return a different AWB for the same Idempotency-Key.
// On an ambiguous response, search for our unique synthetic name in the most
// recent open NDRs. Never attach an arbitrary tenant shipment to a guest.
async function recoverEvent(tms, key, marker) {
  const page = n => tms.request(key, '/v1/ndr?status=open&page=' + n + '&per_page=50', { maxRetries: 1 });
  const first = await page(1);
  const last = Math.ceil(first.total / first.per_page);
  if (!Number.isSafeInteger(last) || last < 1) throw new TmsError(502);
  const find = result => result.data?.find(e => e.customer?.name === marker);
  return find(first) || (last > 1 && find(await page(last))) || (last > 2 && find(await page(last - 1))) || null;
}

async function createEvent(tms, key, marker, reason, language, operation, markRejected) {
  const body = { customer_name: marker, reason_code: reason, language };
  async function post() {
    try {
      return await tms.request(key, '/v1/sandbox/ndr', { body, operation, maxRetries: 0 });
    } catch (error) {
      // A refused start hasn't created anything. A retry may safely POST again.
      if (error.status === 429 || (error instanceof TmsError && !error.uncertain)) markRejected();
      throw error;
    }
  }
  try {
    return await post();
  } catch (error) {
    if (!(error instanceof TmsError) || !error.uncertain || error.status === 429) throw error;
    await sleep(350);
    const found = await recoverEvent(tms, key, marker);
    if (found) return found;
    // A timeout can still be committing. Don't replay an unacknowledged POST.
    if (error.status !== 500) throw error;
    return post();
  }
}

export function createDemo({ store, sandbox, practice, locked, key }) {
  return async function start({ scenario, language, start_id: startId, fallback }) {
    const id = keyScope('start:' + (startId || randomBytes(24).toString('hex')));
    return locked('demo:' + id, async () => {
      const prior = store.demoStart(id);
      if (prior && (prior.scenario !== scenario || prior.language !== language)) throw new TmsError(409);
      if (prior?.conversation) {
        const existing = store.get(prior.conversation);
        if (!demoActive(existing, +practice.now()) || (existing.audience === 'sandbox-demo' && !key)) throw new TmsError(410);
        return existing;
      }
      const start = prior || { scenario, language };
      let c;
      if (key && !fallback) {
        const marker = 'Demo ' + keyScope('marker:' + id).slice(0, 24);
        const reason = scenarios[scenario];
        if (!start.event) {
          const pending = start.pending;
          start.pending = true;
          store.saveDemoStart(id, start);
          const result = pending ? await recoverEvent(sandbox.tms, key, marker)
            : await createEvent(sandbox.tms, key, marker, reason, language, keyScope('operation:' + id),
              () => store.saveDemoStart(id, { scenario, language }));
          if (pending && !result) {
            // The previous opening was inconclusive. Let the visitor explicitly
            // start over, without ever reporting that a live AWB was verified.
            throw new TmsError(410);
          }
          const event = result?.event || result?.ndr || result;
          if (!event || typeof event.awb !== 'string' || !/^[a-z0-9_-]{1,160}$/i.test(event.awb)
            || event.reason_code !== reason || event.customer?.name !== marker) throw new TmsError(502);
          start.event = {
            awb: event.awb, ndr_id: event.ndr_id, brand: event.brand, reason_code: reason,
            customer: { preferred_language: language }, cod_amount: event.cod_amount
          };
          store.saveDemoStart(id, start);
        }
        c = await sandbox.openEvent(start.event, key, { audience: 'sandbox-demo' });
        if (c.demo && c.startId !== id) throw new TmsError(409);
        c.displayAwb = c.awb;
      } else {
        const awb = randomBytes(16).toString('hex');
        c = await practice.start(awb, 'practice:' + scenario + ':' + language + ':' + awb, { audience: 'practice' });
        c.displayAwb = 'DEMO-' + awb.slice(0, 6).toUpperCase();
      }
      c.demo = true;
      c.startId = id;
      c.opsScope ||= randomBytes(24).toString('hex');
      store.save(c);
      store.saveDemoStart(id, { scenario, language, conversation: c.id });
      return c;
    });
  };
}

import assert from 'node:assert/strict';
import { once } from 'node:events';
import { makeServer } from '../src/server.mjs';
import { Store } from '../src/store.mjs';
import { demoClient } from '../src/demo.mjs';

const key = process.env.DEMO_TMS_KEY?.trim();
assert.ok(key && key !== process.env.TMS_SANDBOX_KEY?.trim() && process.env.DEMO_ONLY !== 'true',
  'Configure a dedicated DEMO_TMS_KEY and disable DEMO_ONLY for this live check.');
const store = new Store('.local/demo-sandbox-check');
const lost = new Set();
const accepted = [];
const demoTms = demoClient(store, async (url, options) => {
  const response = await fetch(url, options);
  if (options.method === 'POST' && response.ok) {
    const action = new URL(url).pathname.split('/').at(-1);
    accepted.push(action);
    if (!lost.has(action)) {
      lost.add(action);
      await response.body?.cancel();
      throw new Error('Dropped a successful sandbox response');
    }
  }
  return response;
});
const server = makeServer({ store, demoTms, demoKey: key, providers: [], pollKey: null, evalEnabled: false });
server.listen(0, '127.0.0.1');
await once(server, 'listening');

async function api(path, body, token) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, {
    method: body ? 'POST' : 'GET', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) }
  });
  const value = await response.json();
  assert.equal(response.status, 200, value.error);
  assert.ok(!JSON.stringify(value).includes(key), 'A demo response exposed a key');
  return value;
}

try {
  const start = { scenario: 'reschedule', language: 'en', start_id: crypto.randomUUID() };
  const chat = await api('demo/conversations', start);
  assert.equal(chat.demo_mode, 'sandbox');
  assert.equal(chat.transport.status, 'NDR');
  assert.equal((await api('demo/conversations', start)).conversation_id, chat.conversation_id);
  const send = (text, message_id = crypto.randomUUID()) =>
    api('customer/conversation', { text, message_id }, chat.conversation_id);
  assert.equal((await send(chat.suggestions[0].text)).proposal, 'reattempt');
  const id = crypto.randomUUID();
  const [result, repeated] = await Promise.all([send('Yes, correct', id), send('Yes, correct', id)]);
  assert.equal(result.status, 'resolved');
  assert.deepEqual(repeated.transport, result.transport);
  const ops = await api('ops/cases/' + chat.conversation_id, undefined, chat.ops_path.split('#')[1]);
  assert.equal(ops.awb, chat.shipment_label);
  assert.deepEqual(ops.transport, result.transport);
  const shipment = await demoClient(store).shipment(key, chat.shipment_label);
  assert.equal(shipment.status, 'REATTEMPT_SCHEDULED');
  assert.equal(shipment.timeline.filter(e => e.event === 'REATTEMPT_SCHEDULED').length, 1);
  const verified = ops.timeline.filter(e => e.type === 'tms_verified');
  assert.equal(verified.length, 1);
  assert.equal(verified[0].date, shipment.next_attempt.date);
  assert.equal(verified[0].slot, shipment.next_attempt.slot);
  assert.deepEqual(accepted, ['ndr', 'reattempt']);
  console.log('Verified one sandbox shipment and one booking after two dropped responses and a repeated confirmation.');
} finally {
  server.close();
  store.db.close();
}

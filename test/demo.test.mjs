import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Store } from '../src/store.mjs';
import { makeServer } from '../src/server.mjs';
import { demoClient } from '../src/demo.mjs';
import { TmsError } from '../src/tms.mjs';

const now = () => new Date('2026-12-24T06:00:00.000Z');
const startPath = '/api/demo/conversations';
const chatPath = '/api/customer/conversation';
const secret = 'server-only-demo-secret';
const input = (scenario = 'reschedule', language = 'en') => ({ scenario, language, start_id: crypto.randomUUID() });
const message = text => ({ text, message_id: crypto.randomUUID() });

function fakeTms() {
  const events = [];
  const shipments = new Map();
  const calls = [];
  const state = { calls, events, shipments, fail: '', reject: false, lose: '', outage: false };
  state.fetcher = async (url, options) => {
    const path = new URL(url).pathname;
    const payload = options.body && JSON.parse(options.body);
    calls.push({ path, payload, key: options.headers.Authorization, operation: options.headers['Idempotency-Key'] });
    if (state.fail === path) return Response.json({}, { status: 429 });
    if (state.outage) throw new Error('offline');
    if (path === '/v1/sandbox/ndr') {
      const awb = 'TEST-' + events.length;
      const event = {
        awb, ndr_id: 'event-' + awb, brand: 'Store', reason_code: payload.reason_code,
        customer: { name: payload.customer_name, phone: 'private-customer-phone', preferred_language: payload.language }
      };
      events.push(event);
      shipments.set(awb, {
        awb, status: 'NDR', payment_mode: 'COD', address: { city: 'Mumbai', pincode: '400001' },
        timeline: [{ at: now().toISOString(), event: 'DELIVERY_FAILED', detail: 'private driver note' }]
      });
      if (state.lose === 'start') throw new Error('response lost');
      return Response.json(event);
    }
    if (path === '/v1/ndr') {
      const page = new URL(url).searchParams.get('page');
      return Response.json({ total: 2000 + events.length, per_page: 50, data: page === '41' ? events : [] });
    }
    if (path.startsWith('/v1/pincodes/')) return Response.json({ city: 'Mumbai', serviceable: true });
    const [, , , awb, action] = path.split('/');
    const shipment = shipments.get(awb);
    if (!shipment) return Response.json({}, { status: 404 });
    if (!action) return Response.json(shipment);
    if (state.reject) return Response.json({}, { status: 422 });
    if (action === 'reattempt') Object.assign(shipment, { next_attempt: payload, status: 'REATTEMPT_SCHEDULED' });
    if (action === 'address') shipment.address = payload;
    if (action === 'payment-mode') shipment.payment_mode = 'PREPAID_PENDING';
    if (action === 'rto') shipment.status = 'RTO_CONFIRMED';
    if (action === 'opt-out') shipment.opted_out = true;
    shipment.timeline.push({ at: now().toISOString(), event: 'UPDATED', detail: 'driver note' });
    if (state.lose === 'write') throw new Error('response lost');
    return Response.json({ ok: true });
  };
  return state;
}

async function serve(t, fake, { dir = mkdtempSync(join(tmpdir(), 'demo-test-')), ...settings } = {}) {
  const store = new Store(dir);
  const demoTms = demoClient(store, fake.fetcher);
  const server = makeServer({ store, demoKey: secret, now, pollKey: null, demoTms, providers: [],
    demoOnly: false, evalEnabled: true, ...settings });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const close = async () => {
    if (!server.listening) return;
    await new Promise(resolve => server.close(resolve));
    store.db.close();
  };
  t.after(close);
  async function api(path, body, token, status = 200) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body)
    });
    assert.equal(response.status, status);
    const json = await response.json();
    assert.doesNotMatch(JSON.stringify(json), /server-only-demo-secret|private-customer-phone|private driver note/);
    return json;
  }
  return { api, store, close, dir, demoTms };
}

test('sandbox demo binds one fresh AWB to the start ID, including concurrent requests and restart', async t => {
  const fake = fakeTms();
  fake.lose = 'start';
  const first = await serve(t, fake);
  const request = { ...input('reschedule', 'hinglish'), awb: 'ATTACKER-AWB', tms_api_key: 'other' };
  const [a, b] = await Promise.all([first.api(startPath, request), first.api(startPath, request)]);
  assert.equal(a.conversation_id, b.conversation_id);
  assert.equal(a.demo_mode, 'sandbox');
  assert.equal(a.practice, false);
  assert.equal(a.shipment_label, 'TEST-0');
  assert.equal(a.transport.status, 'NDR');
  assert.equal(a.language, 'hinglish');
  assert.equal(fake.events.length, 1);
  assert.ok(fake.calls.every(call => call.key === 'Bearer ' + secret));
  assert.ok(fake.calls[0].operation);
  await first.close();
  const { api } = await serve(t, fake, { dir: first.dir });
  assert.deepEqual(await api(startPath, request), a);
  assert.deepEqual(await api(startPath, { ...request, fallback: true }), a);
  const count = fake.calls.length;
  const id = a.conversation_id;
  await api(chatPath, undefined, id);
  await api('/api/eval/conversations/' + id + '/messages', { text: 'STOP' }, null, 404);
  const ops = a.ops_path.split('#')[1];
  const queue = await api('/api/ops/queue', undefined, ops);
  assert.equal(queue.sandbox, true);
  assert.equal(queue.count, 1);
  assert.equal(queue.cases[0].awb, a.shipment_label);
  await api('/api/ops/queue', undefined, id, 401);
  const proposal = await api(chatPath, message('Kal shaam ko bhejo'), id);
  assert.equal(proposal.proposal, 'reattempt');
  assert.equal(fake.calls.length, count);
  fake.lose = 'write';
  const yes = message('Haan, sahi hai');
  const [result, duplicate] = await Promise.all([api(chatPath, yes, id), api(chatPath, yes, id)]);
  assert.deepEqual(duplicate, result);
  assert.equal(result.transport.status, 'REATTEMPT_SCHEDULED');
  assert.equal(result.status, 'resolved');
  assert.equal(fake.calls.filter(c => c.path.endsWith('/reattempt')).length, 1);
  assert.equal(fake.shipments.get('TEST-0').next_attempt.slot, 'evening');
  const detail = await api('/api/ops/cases/' + id, undefined, ops);
  assert.deepEqual(detail.transport, result.transport);
  assert.equal(detail.timeline.filter(e => e.type === 'tms_verified').length, 1);
  const other = await api(startPath, input());
  await api('/api/ops/cases/' + other.conversation_id, undefined, ops, 404);
});

test('sandbox address sample uses the shipment city and verifies the pincode before confirmation', async t => {
  const fake = fakeTms();
  const { api } = await serve(t, fake);
  const c = await api(startPath, input('address', 'ta'));
  const address = c.suggestions[0].text;
  assert.match(address, /400001/);
  const plan = await api(chatPath, message(address), c.conversation_id);
  assert.equal(fake.calls.at(-1).path, '/v1/pincodes/400001');
  assert.equal(plan.proposal, 'address');
  const result = await api(chatPath, message('ஆம், சரி'), c.conversation_id);
  assert.equal(result.status, 'resolved');
  assert.equal(fake.shipments.get(c.shipment_label).address.city, 'Mumbai');
  assert.equal(result.transport.timeline.at(-1).event, 'UPDATED');
});

test('failed opening offers explicit simulation and preserves isolation on fallback, reset and retry', async t => {
  const fake = fakeTms();
  const { api } = await serve(t, fake);
  fake.fail = '/v1/sandbox/ndr';
  const req = input('cash', 'en');
  const problem = await api(startPath, req, null, 503);
  assert.match(problem.error, /busy/);
  const count = fake.calls.length;
  const fallback = await api(startPath, { ...req, fallback: true });
  assert.equal(fallback.demo_mode, 'simulation');
  assert.equal(fallback.sandbox_available, true);
  assert.ok(!fallback.transport);
  assert.match(fallback.shipment_label, /^DEMO-/);
  fake.fail = '';
  assert.equal((await api(startPath, req)).conversation_id, fallback.conversation_id);
  await api(chatPath, message('STOP'), fallback.conversation_id);
  assert.equal(fake.calls.length, count);
  const fresh = input();
  fake.fail = '/v1/sandbox/ndr';
  await api(startPath, fresh, null, 503);
  fake.fail = '';
  const live = await api(startPath, fresh);
  assert.equal(live.demo_mode, 'sandbox');
  assert.notEqual(live.conversation_id, fallback.conversation_id);
});

test('demo-only isolation and missing key never use the network', async t => {
  for (const settings of [{ demoOnly: true }, { demoKey: '' }]) {
    const fake = fakeTms();
    const { api } = await serve(t, fake, settings);
    const c = await api(startPath, input());
    assert.equal(c.demo_mode, 'simulation');
    assert.equal(c.sandbox_available, false);
    assert.equal(c.practice, true);
    assert.equal(fake.calls.length, 0);
  }
});

test('malformed shipment verification offers fallback and preserves the original opening', async t => {
  const fake = fakeTms();
  const original = fake.fetcher;
  let invalid = true;
  fake.fetcher = (url, options) => invalid && url.endsWith('/shipments/TEST-0')
    ? Response.json({ awb: 'TEST-0', status: 'NDR', timeline: 'unavailable' })
    : original(url, options);
  const { api } = await serve(t, fake);
  const req = input();
  await api(startPath, req, null, 503);
  invalid = false;
  const c = await api(startPath, req);
  assert.equal(c.demo_mode, 'sandbox');
  assert.equal(c.shipment_label, 'TEST-0');
  assert.equal(fake.events.length, 1);
});

test('unavailable read-back keeps one pending sandbox action and recovers it across restart', async t => {
  const fake = fakeTms();
  const first = await serve(t, fake);
  const c = await first.api(startPath, input());
  const id = c.conversation_id;
  await first.api(chatPath, message('Tomorrow morning'), id);
  fake.fail = '/v1/shipments/' + c.shipment_label;
  const result = await first.api(chatPath, message('yes'), id);
  assert.equal(result.status, 'pending');
  assert.equal(result.demo_mode, 'sandbox');
  assert.equal(result.verification_pending, true);
  assert.doesNotMatch(result.messages.at(-1).text, /transport system confirmed/i);
  assert.equal(result.timeline.some(e => e.type === 'tms_verified'), false);
  await first.close();
  fake.fail = '';
  const { api } = await serve(t, fake, { dir: first.dir });
  const done = await api(chatPath, message('yes'), id);
  assert.equal(done.verification_pending, false);
  assert.equal(done.transport.status, 'REATTEMPT_SCHEDULED');
  assert.equal(done.timeline.filter(e => e.type === 'tms_verified').length, 1);
  assert.equal(fake.calls.filter(c => c.path.endsWith('/reattempt')).length, 1);
});

test('retries the saved AWB if the opening read fails, and never simulates a rejected write', async t => {
  const fake = fakeTms();
  const { api } = await serve(t, fake);
  const req = input('refused');
  fake.fail = '/v1/shipments/TEST-0';
  await api(startPath, req, null, 503);
  fake.fail = '';
  const c = await api(startPath, req);
  assert.equal(fake.events.length, 1);
  assert.equal(c.shipment_label, 'TEST-0');
  await api(chatPath, message('return to seller'), c.conversation_id);
  fake.reject = true;
  const result = await api(chatPath, message('Yes, correct'), c.conversation_id);
  assert.equal(result.status, 'escalated');
  assert.equal(result.demo_mode, 'sandbox');
  assert.ok(result.timeline.some(e => e.type === 'tms_rejected'));
  assert.ok(!result.timeline.some(e => e.type === 'tms_verified'));
});

test('rolling demo quota reserves write capacity across restarts and blocks long Retry-After', async t => {
  const fake = fakeTms();
  const first = await serve(t, fake);
  const send = async (client, path) => client.request(secret, path, { maxRetries: 0 });
  const newEvent = client => client.request(secret, '/v1/sandbox/ndr', { body: {}, maxRetries: 0 });
  const denied = error => error instanceof TmsError && error.status === 429;
  await Promise.all(Array.from({ length: 20 }, () => newEvent(first.demoTms)));
  await assert.rejects(newEvent(first.demoTms), denied);
  await first.close();
  const { store, demoTms } = await serve(t, fake, { dir: first.dir });
  await Promise.all(Array.from({ length: 10 }, () => send(demoTms, '/v1/shipments/TEST-0')));
  await assert.rejects(send(demoTms, '/v1/shipments/TEST-0'), denied);
  assert.equal(fake.calls.length, 30);
  assert.equal(store.reserveDemoRequest('other', 1, 10000), true);
  assert.equal(store.reserveDemoRequest('other', 1, 70000), false);
  assert.equal(store.reserveDemoRequest('other', 1, 71000), true);
  let sent = 0;
  const limited = demoClient(store, async () => {
    sent++;
    return Response.json({}, { status: 429, headers: { 'Retry-After': '45' } });
  });
  await assert.rejects(limited.request('another', '/read'), denied);
  await assert.rejects(limited.request('another', '/read'), denied);
  assert.equal(sent, 1);
});

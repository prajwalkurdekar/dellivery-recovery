import { test } from 'node:test';
import assert from 'node:assert/strict';
import { schedule } from '../src/agent.mjs';
import { TmsClient } from '../src/tms.mjs';
import { makeServer } from '../src/server.mjs';
import { once } from 'node:events';

test('relative dates use the IST calendar in English, Hindi and Tamil', () => {
  const now = new Date('2026-12-22T20:00:00Z');
  assert.deepEqual(schedule('tomorrow morning', now), { date: '2026-12-24', slot: 'morning' });
  assert.deepEqual(schedule('परसों शाम', now), { date: '2026-12-25', slot: 'evening' });
  assert.deepEqual(schedule('நாளை மதியம்', now), { date: '2026-12-24', slot: 'afternoon' });
});

test('the write is retried with the same key only after checking the shipment', async () => {
  const calls = [];
  const body = { date: '2026-12-24', slot: 'morning' };
  const client = new TmsClient({ spacing: 0, fetcher: async (url, options) => {
    calls.push([options.method, options.headers['Idempotency-Key']]);
    if (calls.length === 1) throw new Error('Lost connection');
    const shipment = { next_attempt: calls.length === 2 ? null : body };
    return Response.json(options.method === 'GET' ? shipment : { ok: true });
  } });
  assert.deepEqual(await client.apply('test', 'AWB001', { type: 'reattempt', id: 'same', body }),
    { next_attempt: body });
  assert.deepEqual(calls, [['POST', 'same'], ['GET', undefined], ['POST', 'same'], ['GET', undefined]]);
});

test('evaluation hooks are unavailable when disabled', async () => {
  const server = makeServer({ store: { all: () => [] }, evalEnabled: false });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/eval/conversations`, {
      method: 'POST', body: '{}'
    });
    assert.equal(response.status, 404);
  } finally {
    server.close();
  }
});

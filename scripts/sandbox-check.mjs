import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeServer } from '../src/server.mjs';
import { Store } from '../src/store.mjs';
import { TmsClient } from '../src/tms.mjs';

const key = process.env.TMS_SANDBOX_KEY || readFileSync('.tms-local-key', 'utf8').trim();
let dropped = false;
let writes = 0;
const tms = new TmsClient({ fetcher: async (url, options) => {
  const response = await fetch(url, options);
  if (url.endsWith('/reattempt') && options.method === 'POST') {
    writes++;
    if (!dropped && response.ok) {
      dropped = true;
      await response.body?.cancel();
      throw new Error('Simulated response loss after the sandbox accepted the write');
    }
  }
  return response;
} });
const created = await tms.request(key, '/v1/sandbox/ndr', {
  body: { reason_code: 'CUSTOMER_NOT_REACHABLE', language: 'en', customer_name: 'Sandbox QA' },
  maxRetries: 0
});
const awb = created.awb || created.event?.awb || created.ndr?.awb;
assert.ok(awb, 'Sandbox should return the new shipment reference');
const before = await tms.shipment(key, awb);
const isoToday = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());
const date = [1, 2, 3].map(offset => new Date(Date.parse(isoToday) + offset * 86400000))
  .find(day => day.getUTCDay() !== 0).toISOString().slice(0, 10);
const store = new Store(mkdtempSync(join(tmpdir(), 'dellivery-sandbox-')));
process.env.CUSTOMER_INVITE_SECRET ||= 'temporary-sandbox-check-invite-secret';
process.env.TMS_SANDBOX_KEY ||= key;
const server = makeServer({ store, evalEnabled: true, tms, pollKey: null });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
async function post(path, body) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/eval${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  assert.equal(response.status, 200);
  return response.json();
}
try {
  const started = await post('/conversations', { awb, tms_api_key: key });
  assert.ok(started.conversation_id && started.messages[0].text);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const invitation = await fetch(origin + '/api/customer/invitations', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.CUSTOMER_INVITE_SECRET, 'Content-Type': 'application/json' },
    body: JSON.stringify({ awb })
  });
  assert.equal(invitation.status, 200);
  const { path } = await invitation.json();
  const customerToken = path.split('#')[1];
  const customerView = async () => {
    const response = await fetch(origin + '/api/customer/conversation', {
      headers: { Authorization: 'Bearer ' + customerToken }
    });
    assert.equal(response.status, 200);
    return response.json();
  };
  assert.equal((await customerView()).practice, false);
  const route = `/conversations/${started.conversation_id}/messages`;
  const proposed = await post(route, { text: `Please deliver ${date} in the morning` });
  assert.match(proposed.messages[0].text, /Please confirm/);
  const confirmations = await Promise.all([post(route, { text: 'Yes, correct' }), post(route, { text: 'Yes, correct' })]);
  const replies = confirmations.flatMap(result => result.messages);
  assert.equal(replies.length, 1);
  assert.match(replies[0].text, /transport system confirmed/);
  const after = await tms.shipment(key, awb);
  assert.equal(after.next_attempt.date, date);
  assert.equal(after.next_attempt.slot, 'morning');
  assert.equal(after.timeline.length, before.timeline.length + 1);
  assert.equal((await customerView()).status, 'resolved');
  assert.equal(dropped, true);
  assert.equal(writes, 1);
  console.log('Passed both evaluation hooks, private customer chat, one lost response, concurrent confirmations, and one verified live TMS booking.');
} finally {
  server.close();
  store.db.close();
}

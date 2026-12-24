import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { scryptSync } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeServer } from '../src/server.mjs';
import { Store } from '../src/store.mjs';

test('staff queue ingests paginated NDR events, enforces brand scope, and isolates guest workspaces', async () => {
  const pages = [];
  const store = new Store(mkdtempSync(join(tmpdir(), 'dellivery-ops-')));
  const salt = 'a'.repeat(32);
  const password = 'isolated-test-password';
  const passwordHash = salt + ':' + scryptSync(password, salt, 64).toString('hex');
  const agents = [{ email: 'agent@example.test', name: 'Test agent', passwordHash, role: 'agent', brands: ['Own store'] }];
  const tms = {
    request: async (_key, path) => {
      const url = new URL(path, 'http://local.test');
      const page = Number(url.searchParams.get('page'));
      pages.push(page);
      return { data: [{ awb: 'AWB0' + page, ndr_id: 'ndr' + page, reason_code: 'COD_NOT_READY',
        brand: page === 1 ? 'Own store' : 'Other store' }], next_page: page === 1 ? 2 : null };
    },
    shipment: async () => ({ status: 'NDR', opted_out: false })
  };
  const server = makeServer({ store, accounts: agents, pollKey: 'test-poll-key', pollInterval: 45, tms, evalEnabled: false });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const api = async (path, token, body) => {
    const response = await fetch(origin + '/api/ops' + path, {
      method: body ? 'POST' : 'GET',
      headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    return { status: response.status, value: await response.json() };
  };
  try {
    const until = Date.now() + 1500;
    while (!pages.includes(2) && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 20));
    assert.deepEqual(pages.slice(0, 2), [1, 2]);
    assert.equal((await api('/queue')).status, 401);
    const login = await api('/login', '', { email: 'agent@example.test', password });
    assert.equal(login.status, 200);
    const staff = login.value.token;
    const queue = await api('/queue', staff);
    assert.deepEqual(queue.value.cases.map(c => c.awb), ['AWB01']);
    const restricted = store.all().find(c => c.awb === 'AWB02');
    assert.equal((await api('/cases/' + restricted.id, staff)).status, 404);
    const guestA = (await api('/guest', '', {})).value.token;
    const guestB = (await api('/guest', '', {})).value.token;
    assert.equal((await api('/cases/' + queue.value.cases[0].id, guestA)).status, 404);
    const guestCase = (await api('/queue', guestA)).value.cases[0];
    assert.equal((await api('/cases/' + guestCase.id, guestB)).status, 404);
    const takeover = await api('/cases/' + guestCase.id + '/takeover', guestA, {});
    assert.equal(takeover.value.mine, true);
    for (const text of ['Refund guaranteed', 'Discount milega', 'आपको छूट मिलेगी', 'தள்ளுபடி கிடைக்கும்']) {
      assert.equal((await api('/cases/' + guestCase.id + '/translate', guestA, { text })).status, 422);
      assert.equal((await api('/cases/' + guestCase.id + '/reply', guestA, { text, message_id: crypto.randomUUID() })).status, 422);
    }
    const resolved = await api('/cases/' + guestCase.id + '/resolve', guestA, {});
    assert.equal(resolved.value.status, 'resolved');
    assert.equal((await api('/cases/' + guestCase.id + '/reply', guestA, { text: 'Late reply' })).status, 409);
  } finally {
    await new Promise(resolve => server.close(resolve));
    store.db.close();
  }
});

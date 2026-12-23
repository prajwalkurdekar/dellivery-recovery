import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Store } from '../src/store.mjs';

test('device lookups require only one row, survive restart, and revoke old links immediately', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dellivery-links-'));
  let store = new Store(dir);
  try {
    const c = store.insert({ id: 'A', pair: { invite: 'tokenA' } });
    store.insert({ id: 'B', customerToken: 'customerB' });
    assert.equal(store.findByPairToken('tokenA').id, 'A');
    c.pair = { phone: 'phoneA' };
    store.save(c);
    assert.equal(store.findByPairToken('tokenA'), undefined);
    store.db.close();
    store = new Store(dir);
    store.all = () => assert.fail('Lookup should not scan the database');
    assert.equal(store.findByPairToken('phoneA').id, 'A');
    assert.equal(store.findByCustomerToken('phoneA'), undefined);
    assert.equal(store.findByCustomerToken('customerB').id, 'B');
    assert.equal(store.findByPairToken('customerB'), undefined);
    c.pair = null;
    store.save(c);
    assert.equal(store.findByPairToken('phoneA'), undefined);
  } finally {
    store.db.close();
  }
});

test('restart rebuilds both device indexes across multiple pages on a populated volume', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dellivery-link-pages-'));
  let store = new Store(dir);
  try {
    store.db.exec('BEGIN');
    for (let i = 0; i < 2000; i++) {
      store.insert({ id: String(i), customerToken: 'customer-' + i, pair: { phone: 'device-' + i },
        messages: [{ text: 'Synthetic test message'.repeat(4) }] });
    }
    store.db.exec('COMMIT');
    store.db.close();
    store = new Store(dir);
    for (const i of [0, 127, 128, 129, 999, 1999]) {
      assert.equal(store.findByPairToken('device-' + i).id, String(i));
      assert.equal(store.findByCustomerToken('customer-' + i).id, String(i));
    }
  } finally {
    store.db.close();
  }
});

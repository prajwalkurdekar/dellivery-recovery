import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maskForProvider, tryInterpret } from '../src/provider.mjs';
import { Agent } from '../src/agent.mjs';

test('backup model can suggest a slot but only customer confirmation writes it', async () => {
  const writes = [];
  const agent = new Agent({
    store: { save() {} },
    tms: { apply: async (_key, _awb, action) => { writes.push(action); return {}; } },
    now: () => new Date('2026-12-22T10:00:00Z'),
    providers: [
      { interpret: async () => { throw new Error('Provider unavailable'); } },
      { interpret: async () => ({ intent: 'reattempt', dayOffset: 1, slot: 'morning' }) }
    ]
  });
  const c = { id: 'test', status: 'open', language: 'en', messages: [], events: [] };
  const proposal = await agent.turn(c, 'I need another delivery slot');
  assert.match(proposal[0].text, /Please confirm.*2026-12-23.*morning/u);
  assert.equal(writes.length, 0);
  await agent.turn(c, 'Yes, correct');
  assert.equal(writes.length, 1);
});

test('provider only receives allowlisted words and output cannot be a write command', async () => {
  const text = 'Please deliver tomorrow morning. Jane Rao, 70 Floral Gardens, 9999900000, 560038, jane@example.net.';
  const masked = maskForProvider(text);
  assert.match(masked, /deliver tomorrow morning/);
  assert.doesNotMatch(masked, /Jane|Rao|Gardens|\d|@|example/i);
  const result = await tryInterpret({ interpret: async input => {
    assert.equal(input.text, masked);
    return { intent: 'reattempt', dayOffset: 1, slot: 'morning', execute: true };
  } }, text, 'en', 'CUSTOMER_NOT_REACHABLE');
  assert.deepEqual(result, { intent: 'reattempt', dayOffset: 1, slot: 'morning' });
  assert.equal(await tryInterpret({ interpret: async () => { throw new Error('down'); } }, text, 'en', ''), null);
});

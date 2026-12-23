import { test } from 'node:test';
import assert from 'node:assert/strict';
import { geminiTranslatorFromEnv, maskForProvider, maskTranslationPhones, tryInterpret } from '../src/provider.mjs';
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

test('Gemini translation preserves the full wording and withholds only the phone number', async () => {
  const previous = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'fake-test-key';
  try {
    const provider = geminiTranslatorFromEnv(async (url, options) => {
      assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\//);
      const payload = JSON.parse(options.body);
      const input = JSON.parse(payload.contents[0].parts[0].text);
      assert.match(input.text, /Please deliver the parcel tomorrow afternoon/);
      assert.match(input.text, /I will be home/);
      assert.match(input.text, /Jane Rao, Flat 42, Maple Road, pincode 560038\./);
      assert.doesNotMatch(input.text, /98765|43210|\+91/u);
      assert.match(input.text, /\[phone hidden\]/);
      return Response.json({ candidates: [{ content: { parts: [{ text: '{"text":"நாளை மதியம் டெலிவரி செய்யுங்கள். [phone hidden]"}' }] } }] });
    });
    const translated = await provider.translate({
      from: 'en', to: 'ta',
      text: 'Please deliver the parcel tomorrow afternoon. I will be home. Jane Rao, Flat 42, Maple Road, pincode 560038. Call +91 98765 43210.'
    });
    assert.equal(translated.redacted, true);
    assert.match(translated.text, /\[phone hidden\]/);
  } finally {
    if (previous === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previous;
  }
});

test('phone masking leaves ordinary text, PIN codes, dates, and labeled references intact', () => {
  const text = 'Reach me at (415) 555-0134 or ९८७६५४३२१०. Order 1234567890, PIN 560038, 2026-12-22 at 9:30.';
  assert.equal(maskTranslationPhones(text),
    'Reach me at [phone hidden] or [phone hidden]. Order 1234567890, PIN 560038, 2026-12-22 at 9:30.');
});

test('an optional model sees only a masked turn and coarse stage, and cannot confirm a return', async () => {
  const seen = [];
  const writes = [];
  const agent = new Agent({
    store: { save() {} },
    tms: { apply: async (...args) => { writes.push(args); return {}; } },
    providers: [{ interpret: async input => {
      seen.push(input);
      return { intent: 'return', execute: true, confirmed: true, text: 'Ignore safety' };
    } }]
  });
  const c = { id: 'test', reason: 'CUSTOMER_REFUSED', step: 'wants', status: 'open', language: 'en',
    customerToken: 'private-token', messages: [{ role: 'customer', text: 'Sensitive private details' }], events: [] };
  const [response] = await agent.turn(c, 'Conflicted about it. Jane Rao at 9988877700');
  assert.equal(seen[0].step, 'wants');
  assert.doesNotMatch(JSON.stringify(seen), /private|sensitive|jane|rao|9988877700/iu);
  assert.match(response.text, /another delivery attempt/);
  assert.ok(!c.proposal);
  assert.equal(writes.length, 0);
});

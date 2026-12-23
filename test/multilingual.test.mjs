import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Agent } from '../src/agent.mjs';

const clock = () => new Date('2026-12-23T07:00:00Z');

const cases = [
  ['ta', 'Naalaikku kaalaila parcel anuppunga', 'Seri anuppunga', 'morning', 24, /உறுதி செய்யுங்கள்/u],
  ['ta', 'நாளைக்கு மதியத்தில் அனுப்புங்கள்', 'சரி அனுப்புங்கள்', 'afternoon', 24, /உறுதி செய்யுங்கள்/u],
  ['hi', 'कल सुबह भेज दीजिए', 'जी, बिल्कुल सही', 'morning', 24, /कृपया पुष्टि करें/u],
  ['hinglish', 'Mujhe parson dopaher mein bhej do', 'Theek hai', 'afternoon', 25, /Please confirm karein/u]
];

for (const [language, request, confirmation, slot, day, localizedPrompt] of cases) {
  test(`auto-detects and verifies a booking in ${language}: ${request}`, async () => {
    const writes = [];
    const agent = new Agent({ now: clock, store: { save() {} }, tms: {
      apply: async (_key, _awb, action) => { writes.push(action); return {}; }
    } });
    const c = { id: 'example', reason: 'CUSTOMER_NOT_REACHABLE', language: 'en', status: 'open', messages: [], events: [] };
    const [proposal] = await agent.turn(c, request);
    assert.equal(c.language, language);
    assert.match(proposal.text, localizedPrompt);
    assert.equal(writes.length, 0);
    await agent.turn(c, confirmation);
    assert.equal(c.status, 'resolved');
    assert.equal(writes.length, 1);
    assert.equal(writes[0].body.slot, slot);
    assert.equal(writes[0].body.date, '2026-12-' + day);
  });
}

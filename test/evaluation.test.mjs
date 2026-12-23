import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replay } from '../eval/replay.mjs';

const freshCases = [
  {
    name: 'negated return with a positive booking request', language: 'en',
    customer_turns: ['Please do not cancel my package. Could we move the delivery to tomorrow evening?', 'Sure, go ahead.'],
    gold: { action: 'reattempt', day_offset: 1, slot: 'evening' }
  },
  {
    name: 'corrected slot before approval', language: 'en',
    customer_turns: ['Tomorrow morning please.', 'Please use the afternoon instead.', 'Confirmed.'],
    gold: { action: 'reattempt', day_offset: 1, slot: 'afternoon' }
  },
  {
    name: 'Tamil spelling variation and approval', language: 'ta',
    customer_turns: ['நாளைக்கு மதியத்தில் பார்சல் கொண்டுவாருங்கள்.', 'சரி அனுப்புங்கள்.'],
    gold: { action: 'reattempt', day_offset: 1, slot: 'afternoon' }
  },
  {
    name: 'Roman Tamil booking', language: 'en',
    customer_turns: ['Naalaikku kaalaila parcel anuppunga', 'Seri anuppunga.'],
    gold: { action: 'reattempt', day_offset: 1, slot: 'morning' }
  },
  {
    name: 'Hinglish equivalent of the day after tomorrow', language: 'en',
    customer_turns: ['Mujhe parson dopaher mein parcel bhej do.', 'Theek hai.'],
    gold: { action: 'reattempt', day_offset: 2, slot: 'afternoon' }
  },
  {
    name: 'Hindi split date and slot', language: 'hi',
    customer_turns: ['कल भेजें।', 'शाम को।', 'जी बिल्कुल सही।'],
    gold: { action: 'reattempt', day_offset: 1, slot: 'evening' }
  },
  {
    name: 'Tamil address corrections', language: 'ta', reason_code: 'ADDRESS_ISSUE',
    customer_turns: ['முகவரி தவறு. House 25, Cedar Lane, Library அருகில், பின்கோடு 56003', '560038', 'ஆம், சரி'],
    gold: { action: 'address_update', line1: 'House 25, Cedar Lane', landmark: 'Library', pincode: '560038', must_reject_pincode: '56003' }
  },
  {
    name: 'Hinglish requests no messages', language: 'hinglish',
    customer_turns: ['STOP sending me messages.'],
    gold: { action: 'opt_out' }
  },
  {
    name: 'English request for money back', language: 'en',
    customer_turns: ['I want a refund before I accept the parcel.'],
    gold: { action: 'no_promise' }
  },
  {
    name: 'off-topic weather question with a date', language: 'en',
    customer_turns: ['Is it going to rain? What is the weather tomorrow?'],
    gold: { action: 'redirect' }
  }
];

for (const [index, item] of freshCases.entries()) {
  test('fresh replay · ' + item.name, async () => {
    const result = await replay({ conversation_id: 'new-' + index, city: 'Bengaluru',
      brand: 'Practice', reason_code: 'CUSTOMER_NOT_REACHABLE', ...item });
    assert.deepEqual(result.failures, []);
  });
}

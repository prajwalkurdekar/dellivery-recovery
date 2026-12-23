import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeServer } from '../src/server.mjs';
import { Store } from '../src/store.mjs';
import { TmsClient } from '../src/tms.mjs';

const key = process.env.TMS_SANDBOX_KEY || readFileSync('.tms-local-key', 'utf8').trim();
const tms = new TmsClient();
const store = new Store(mkdtempSync(join(tmpdir(), 'dellivery-language-check-')));
const server = makeServer({ store, tms, evalEnabled: true, pollKey: null, providers: [] });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}/api/eval/conversations`;

async function jsonPost(url, value) {
  const response = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value)
  });
  assert.equal(response.status, 200);
  return response.json();
}

async function open(reason_code, language) {
  const fixture = await tms.request(key, '/v1/sandbox/ndr', {
    body: { reason_code, language, customer_name: 'Language sandbox QA' }, maxRetries: 0
  });
  const awb = fixture.awb || fixture.event?.awb || fixture.ndr?.awb;
  assert.ok(awb);
  const { conversation_id: id } = await jsonPost(origin, { awb, tms_api_key: key });
  return { awb, turn: text => jsonPost(`${origin}/${id}/messages`, { text }) };
}

try {
  const ta = await open('ADDRESS_ISSUE', 'ta');
  const beforeAddress = await tms.shipment(key, ta.awb);
  const pincode = String(beforeAddress.address?.pincode || '560038');
  assert.match(pincode, /^\d{6}$/u);
  const address = 'Flat 19, Cedar Lane';
  const rejected = await ta.turn(`முகவரி தவறு. ${address}, Sample Park அருகில், பின்கோடு 999999`);
  assert.match(rejected.messages[0].text, /புதிய|வேறு|கிடையாது/u);
  const proposedAddress = await ta.turn(pincode);
  assert.match(proposedAddress.messages[0].text, /உறுதி செய்யுங்கள்/u);
  const confirmAddress = await ta.turn('ஆம், சரி');
  assert.match(confirmAddress.messages[0].text, /டெலிவரி அமைப்பு உறுதி செய்தது/u);
  const afterAddress = await tms.shipment(key, ta.awb);
  assert.equal(afterAddress.address.line1, address);
  assert.equal(afterAddress.address.landmark, 'Sample Park');
  assert.equal(String(afterAddress.address.pincode), pincode);
  assert.equal(afterAddress.timeline.length, beforeAddress.timeline.length + 1);
  console.log('Tamil · unsupported pincode rejected, corrected address confirmed and written once.');

  const hi = await open('FUTURE_DELIVERY_REQUESTED', 'hi');
  const beforeBooking = await tms.shipment(key, hi.awb);
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format();
  const date = [1, 2].map(offset => new Date(Date.parse(today) + offset * 86400000))
    .find(candidate => candidate.getUTCDay() !== 0).toISOString().slice(0, 10);
  assert.match((await hi.turn(`${date} की शाम को भेजें।`)).messages[0].text, /शाम/u);
  assert.match((await hi.turn('सुबह बेहतर है।')).messages[0].text, /कृपया पुष्टि करें.*सुबह/u);
  assert.match((await hi.turn('हाँ, सही है')).messages[0].text, /डिलीवरी सिस्टम ने पुष्टि की/u);
  assert.equal((await hi.turn('हाँ, सही है')).messages.length, 0);
  const afterBooking = await tms.shipment(key, hi.awb);
  assert.equal(afterBooking.next_attempt.date, date);
  assert.equal(afterBooking.next_attempt.slot, 'morning');
  assert.equal(afterBooking.timeline.length, beforeBooking.timeline.length + 1);
  console.log('Hindi · corrected slot confirmed and written once despite repeated confirmation.');
} finally {
  await new Promise(resolve => server.close(resolve));
  store.db.close();
}

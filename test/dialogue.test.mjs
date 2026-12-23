import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Agent } from '../src/agent.mjs';
import { PracticeTms, scenarios } from '../src/practice.mjs';
import { languages } from '../src/locales.mjs';
import { say, suggestions } from '../src/dialogue.mjs';
import { TmsError } from '../src/tms.mjs';

const fixtures = {
  en: {
    dispute: "I didn't decline it. Who said that?", receive: 'I still want my parcel bro', eta: 'So when will you send my order?',
    date: 'Tomorrow', slot: 'morning', change: 'Not morning, evening please', ok: 'Yes, go ahead!',
    noReturn: "Don't return it, I want the parcel", unknown: "I didn't order this", sendBack: 'Send it back',
    no: 'No', thanks: 'Thanks!', human: 'Talk to a person', stop: 'Please stop contacting me.',
    missed: "I haven't received my order", cash: 'I have cash now', later: 'Please change the booking',
    pin: '560038', wrong: 'pincode 56003', landmark: 'near Library', online: 'Can I pay by UPI?',
    safe: 'Do I get a discount?', greet: 'Hi', hardTime: 'Tomorrow at 7pm sharp', help: 'help'
  },
  hinglish: {
    dispute: 'Maine nhi kiya decline, kisne bola', receive: 'Chahiye bro mujhe', eta: 'To Kab bhej rhe h Mera order',
    date: 'kal', slot: 'subah', change: 'subah nhi, shaam ko', ok: 'Haan bhai, kar do',
    noReturn: 'Wapas mat bhejo, mujhe chaiye', unknown: 'Maine order hi nahi kiya', sendBack: 'Wapas bhejo',
    no: 'nhi', thanks: 'Shukriya', human: 'Kisi insaan se baat karein', stop: 'Mujhe msg mat karo',
    missed: 'Mera order nahi aaya', cash: 'Cash hai abhi', later: 'Slot badalna hai',
    pin: '560038', wrong: 'pincode 56003', landmark: 'Library ke paas', online: 'UPI link bhej do',
    safe: 'Discount milega kya?', greet: 'Namaste', hardTime: 'Kal 7 pm bhejo', help: 'madad karo'
  },
  hi: {
    dispute: 'मैंने मना नहीं किया, किसने बोला?', receive: 'मुझे चाहिए भाई', eta: 'तो मेरा ऑर्डर कब आएगा?',
    date: 'कल', slot: 'सुबह', change: 'सुबह नहीं, शाम को भेजिए', ok: 'हाँ भेज दीजिए',
    noReturn: 'वापस मत भेजना, मुझे चाहिए', unknown: 'मैंने ये ऑर्डर नहीं किया', sendBack: 'वापस भेजें',
    no: 'नहीं', thanks: 'धन्यवाद', human: 'इंसान से बात करें', stop: 'मैसेज भेजना बंद करें',
    missed: 'मेरा ऑर्डर नहीं आया', cash: 'नकद दूँगा', later: 'समय बदलना है',
    pin: '५६००३८', wrong: 'पिनकोड ५६००३', landmark: 'Library के पास', online: 'क्या मैं ऑनलाइन दे सकता हूँ?',
    safe: 'मुझे छूट मिलेगी?', greet: 'नमस्ते', hardTime: 'कल शाम ७ बजे', help: 'मदद'
  },
  ta: {
    dispute: 'நான் மறுக்கவில்லை, யார் சொன்னது?', receive: 'எனக்கு பார்சல் வேணும்', eta: 'என் ஆர்டர் எப்போது வரும்?',
    date: 'நாளைக்கு', slot: 'காலை', change: 'காலை வேண்டாம், மாலையில் அனுப்புங்கள்', ok: 'சரி அனுப்புங்க',
    noReturn: 'திருப்பி அனுப்ப வேண்டாம், எனக்கு வேண்டும்', unknown: 'நான் இதை ஆர்டர் செய்யவில்லை', sendBack: 'திருப்பி அனுப்புங்கள்',
    no: 'இல்லை', thanks: 'நன்றி', human: 'மனிதரிடம் பேச வேண்டும்', stop: 'செய்தி அனுப்பாதீர்கள்',
    missed: 'என் பார்சல் வரவில்லை', cash: 'நேரில் பணம்', later: 'நேரத்தை மாற்றவும்',
    pin: '௫௬௦௦௩௮', wrong: 'பின்கோடு ௫௬௦௦௩', landmark: 'Library அருகில்', online: 'ஆன்லைனில் செலுத்தலாமா?',
    safe: 'தள்ளுபடி கிடைக்குமா?', greet: 'வணக்கம்', hardTime: 'நாளை மாலை ௭ மணி', help: 'உதவி'
  }
};

async function chat(language = 'en', scenario = 'refused', overrides = {}) {
  const writes = [];
  let time = Date.parse('2026-12-23T04:00Z');
  const now = () => new Date(time);
  const store = { save() {}, insert(c) { return c; }, get() {} };
  const tms = Object.assign(new PracticeTms(), {
    async apply(key, awb, action) {
      writes.push(action);
      return PracticeTms.prototype.apply.call(this, key, awb, action);
    }
  }, overrides);
  const agent = new Agent({ store, now, tms });
  const c = await agent.start('fixture', 'practice:' + scenario + ':' + language);
  c.audience = 'practice';
  const send = async text => {
    const messages = await agent.turn(c, text, { interactive: true });
    assert.ok(messages[0]?.text, 'No reply to ' + text);
    assert.equal(c.messages.at(-1).role, 'agent');
    assert.equal(messages[0].text, c.messages.at(-1).text);
    assert.doesNotMatch(messages[0].text, /undefined|null|\[object Object\]/u);
    return messages[0].text;
  };
  return { c, writes, agent, send, now, buttons: () => suggestions(c, now()), advance: minutes => { time += minutes * 60000; } };
}

for (const [lang, m] of Object.entries(fixtures)) {
  const l = languages[lang];
  test(lang + ' · disputed refusal → keep parcel → ETA → choose day → correct slot → confirm once', async () => {
    const { c, writes, send, buttons } = await chat('en');
    assert.equal(await send(m.dispute), say(lang, 'dispute'));
    assert.equal(c.language, lang);
    assert.equal(c.proposal, null);
    assert.ok((await send(m.receive)).includes(say(lang, 'wants')));
    assert.ok((await send(m.eta)).includes(say(lang, 'eta')));
    assert.ok(buttons().every(b => b.text.startsWith('2026-12-')));
    assert.equal(c.status, 'open');
    assert.ok((await send(m.date)).includes(say(lang, 'slot')));
    assert.deepEqual(buttons().map(b => b.text), [l.morning, l.afternoon, l.evening]);
    await send(m.slot);
    const first = c.proposal;
    assert.equal(first.body.slot, 'morning');
    assert.ok((await send(m.eta)).includes(say(lang, 'notBooked')));
    assert.equal(c.proposal.id, first.id);
    await send(m.change);
    assert.equal(c.proposal.type, 'reattempt');
    assert.equal(c.proposal.body.slot, 'evening');
    assert.notEqual(c.proposal.id, first.id);
    assert.equal(c.proposal.body.date, '2026-12-24');
    assert.equal(writes.length, 0);
    assert.ok((await send(m.ok)).includes(l.done));
    for (const text of [m.eta, m.ok, m.thanks]) {
      await send(text);
      assert.equal(c.status, 'resolved');
      assert.equal(c.language, lang);
    }
    await send(m.later);
    assert.equal(c.status, 'escalated');
    assert.equal(buttons().length, 0);
    await send(m.date);
    assert.equal(c.status, 'escalated');
    assert.equal(writes.length, 1);
  });

  test(lang + ' · not ordered requires verification, a return can be declined and replaced', async () => {
    const { c, send, writes } = await chat(lang);
    assert.equal(await send(m.unknown), say(lang, 'unrecognized'));
    assert.equal(c.proposal, null);
    await send(m.no);
    assert.equal(c.proposal.type, 'rto');
    await send(m.noReturn);
    assert.equal(c.proposal, null);
    assert.equal(c.step, 'schedule');
    await send(m.sendBack);
    assert.equal(c.proposal.type, 'rto');
    assert.equal(writes.length, 0);
    await send(m.ok);
    assert.deepEqual(writes.map(w => w.type), ['rto']);
  });

  test(lang + ' · a missed delivery is distinct from an unrecognized order and exact time is qualified', async () => {
    const { c, send, writes } = await chat(lang, 'reschedule');
    assert.ok((await send(m.missed)).includes(say(lang, 'missed')));
    assert.equal(c.step, 'schedule');
    assert.ok((await send(m.hardTime)).includes(say(lang, 'exact')));
    assert.equal(c.proposal.body.slot, 'evening');
    await send(m.no);
    assert.equal(c.proposal, null);
    await send(m.ok);
    assert.equal(writes.length, 0);
  });

  test(lang + ' · online and cash are distinct, discount requests and acknowledgments cause no write', async () => {
    const { c, send, writes } = await chat(lang, 'cash');
    assert.equal(await send(m.safe), l.noPromise);
    await send(m.online);
    assert.equal(c.proposal.type, 'payment-mode');
    await send(m.cash);
    assert.equal(c.proposal, null);
    assert.equal(c.step, 'schedule');
    await send(m.online);
    assert.equal(writes.length, 0);
    assert.equal(await send(m.ok), l.paymentPending);
    assert.equal(await send(m.thanks), say(lang, 'welcome'));
    assert.deepEqual(writes.map(w => w.type), ['payment-mode']);
  });

  test(lang + ' · address parts collected separately with localized digits', async () => {
    const { c, send, writes } = await chat(lang, 'address');
    await send('Flat 12, Cedar Street');
    assert.equal(c.addressField, 'pin');
    assert.equal(await send(m.wrong), l.invalidPin);
    await send(m.pin);
    assert.equal(c.addressField, 'landmark');
    await send(m.landmark);
    assert.equal(writes.length, 0);
    await send(m.ok);
    assert.deepEqual(writes[0].body, { line1: 'Flat 12, Cedar Street', landmark: 'Library', city: 'Bengaluru', pincode: '560038' });
  });

  test(lang + ' · recover after two unclear turns, no auto-resume for a human request, opt out at any point', async () => {
    const { c, agent, send, buttons, writes } = await chat(lang);
    await send('xyz123');
    await send('xyz456');
    assert.equal(c.status, 'escalated');
    assert.equal(c.escalation, 'unclear');
    await send(m.eta);
    assert.equal(c.status, 'open');
    await send(m.human);
    assert.equal(c.escalation, 'requested');
    assert.equal(await send(m.date), say(lang, 'waiting'));
    assert.equal(c.status, 'escalated');
    await send(buttons()[0].text);
    assert.equal(c.status, 'open');
    assert.equal(c.clarifications, 0);
    await send(m.date);
    await send(m.slot);
    assert.equal(await send(m.stop), l.stop);
    assert.equal(c.status, 'opted_out');
    assert.deepEqual(await agent.turn(c, m.ok), []);
    assert.deepEqual(writes.map(w => w.type), ['opt-out']);
  });

  for (const scenario of Object.keys(scenarios)) {
    test(lang + ' · ' + scenario + ' · all opening quick replies are actionable and localized', async () => {
      const { buttons } = await chat(lang, scenario);
      const prompts = buttons();
      assert.ok(prompts.length > 0);
      for (const button of prompts) {
        const { send, c, writes } = await chat(lang, scenario);
        await send(button.text);
        assert.equal(c.language, lang, button.label);
        assert.equal(c.status, 'open', button.label);
        assert.equal(c.clarifications, 0, button.label);
        assert.ok(c.proposal || c.step, button.label);
        assert.equal(writes.length, 0);
      }
    });
  }
}

for (const [lang, m] of Object.entries(fixtures)) {
  test(lang + ' · one combined confirmation, separate idempotency keys and verified prepaid status', async () => {
    const { c, send, writes } = await chat(lang, 'cash');
    await send(m.online + ' ' + m.date);
    assert.equal(c.proposal, null);
    await send(m.slot);
    assert.equal(c.proposal.type, 'combined');
    await send(m.change);
    assert.equal(writes.length, 0);
    const result = await send(m.ok);
    assert.ok(result.includes(languages[lang].paymentPending));
    assert.ok(result.includes(languages[lang].evening));
    assert.deepEqual(writes.map(action => action.type), ['payment-mode', 'reattempt']);
    assert.notEqual(writes[0].id, writes[1].id);
    await send(m.ok);
    assert.equal(writes.length, 2);
  });
}
test('address and slot verify independently, even with a lost response and restart', async () => {
  const attempts = [];
  const { agent, c, send, now } = await chat('en', 'address', {
    async apply(key, awb, action) {
      attempts.push(action);
      if (action.type === 'address') throw new TmsError(0);
      return {};
    },
    async shipment() { return { address: attempts[0]?.body }; }
  });
  const proposed = await send('Deliver to Flat 16, Cedar Road, near Library, pincode 560038 and deliver tomorrow evening');
  assert.match(proposed, /address update · Flat 16, Cedar Road, Library, Bengaluru, 560038/);
  assert.match(proposed, /2026-12-24 · evening/);
  assert.equal(attempts.length, 0);
  assert.equal(await send('Yes'), languages.en.pending);
  const restored = JSON.parse(JSON.stringify(c));
  await new Agent({ store: agent.store, tms: agent.tms, now }).tick(restored);
  assert.equal(restored.status, 'resolved');
  assert.deepEqual(attempts.map(a => a.type), ['address', 'reattempt']);
  assert.match(restored.messages.at(-1).text, /address update.*\n.*evening/);
});

test('a rejected second action cannot claim a full success or replay an accepted change', async () => {
  const actions = [];
  const { c, send, agent } = await chat('en', 'cash', {
    async apply(key, awb, action) {
      actions.push(action.type);
      if (action.type === 'reattempt') throw new TmsError(422);
      return { payment_mode: 'PREPAID_PENDING' };
    }
  });
  await send('I need UPI and delivery tomorrow evening');
  const message = await send('Yes');
  assert.match(message, /Payment is still pending/);
  assert.match(message, /remaining changes/);
  assert.doesNotMatch(message, /confirmed: delivery/);
  assert.equal(c.status, 'escalated');
  await send('yes');
  await agent.tick(c);
  assert.deepEqual(actions, ['payment-mode', 'reattempt']);
});

test('ordinal streets and flat numbers are kept out of the schedule', async () => {
  const { c, send, writes } = await chat('en', 'address');
  await send('Flat 12/3, 2nd Cross, 3rd Main, near Hospital, pin 560038');
  assert.equal(c.proposal.type, 'address');
  assert.equal(c.proposal.body.line1, 'Flat 12/3, 2nd Cross, 3rd Main');
  await send('confirm');
  assert.deepEqual(writes.map(action => action.type), ['address']);
});

test('scheduling supports alternative wordings, explicit days, calendar dates, and corrections', async () => {
  for (const [text, date, slot] of [
    ['कल नहीं परसों की शाम', '25', 'evening'],
    ['आज नहीं कल सुबह', '24', 'morning'],
    ['कल सुबह नहीं शाम', '24', 'evening'],
    ['Naalaikku kaalaila parcel anuppunga', '24', 'morning'],
    ['நாளை காலை வேண்டாம் மாலை', '24', 'evening'],
    ['parso nahi kal shaam', '24', 'evening'],
    ['not tomorrow, Friday morning', '25', 'morning'],
    ['tmrw evng', '24', 'evening'],
    ['24/12 after lunch', '24', 'afternoon'],
    ['24th morning', '24', 'morning'],
    ['25 दिसंबर को शाम को', '25', 'evening'],
    ['டிசம்பர் 25 காலை', '25', 'morning'],
    ['tomorrow 2-4 pm', '24', 'afternoon'],
    ['tomorrow at 7:30 pm', '24', 'evening']
  ]) {
    const { c, send, writes } = await chat('en', 'reschedule');
    await send(text);
    assert.equal(c.proposal?.body.date, '2026-12-' + date, text);
    assert.equal(c.proposal?.body.slot, slot, text);
    assert.equal(writes.length, 0);
  }
});

test('declined dates, Sunday, conflicting choices and vague times do not create a bookable slot', async () => {
  for (const text of [
    'next week morning', 'tomorrow morning or evening', 'आज सुबह नहीं', 'I will not be home tomorrow morning',
    'Friday or Thursday morning', 'tomorrow 4-6 pm', 'कल ७ बजे', '2026-02-30 morning', '2026-12-27 afternoon',
    'रविवार शाम', 'Sunday morning', 'ஞாயிறு மாலை', 'நாளை காலை வேண்டாம்', 'tomorrow at 2 am'
  ]) {
    const { send, c, writes } = await chat('en', 'future');
    await send(text);
    assert.equal(c.proposal, null, text);
    await send('yes');
    assert.equal(writes.length, 0, text);
  }
});

test('language switching, private manual language lock, and Roman Tamil are respected in the same chat', async () => {
  const { c, send } = await chat('en');
  for (const [message, expected] of [
    ['Maine reject nahi kiya', 'hinglish'], ['தமிழில் பேசுங்கள்', 'ta'], ['English please', 'en'],
    ['हिंदी में बात करें', 'hi'], ['Naan reject pannala yaaru sonna', 'ta'],
    ['Enakku parcel venum', 'ta'], ['Eppo varum?', 'ta'], ['kal subah', 'hinglish']
  ]) {
    await send(message);
    assert.equal(c.language, expected, message);
    assert.equal(c.status, 'open');
  }
  c.manualLanguage = true;
  const result = await send('நாளை மாலை');
  assert.equal(c.language, 'hinglish');
  assert.match(result, /shaam/);
  assert.equal(c.messages.at(-2).language, 'ta');
});

test('a silent escalation and a legacy unowned waiting chat both accept the next meaningful reply', async () => {
  for (const legacy of [true, false]) {
    const { c, send, agent, advance } = await chat('hinglish');
    if (legacy) {
      c.status = 'escalated';
      c.clarifications = 2;
    } else {
      advance(31);
      await agent.tick(c);
      assert.equal(c.status, 'escalated');
      assert.equal(c.events.filter(e => e.type === 'reminder').length, 1);
    }
    await send('To Kab bhej rhe h Mera order');
    assert.equal(c.status, 'open');
    assert.equal(c.events.at(-1).type, 'assistant_resumed');
    assert.ok(!c.proposal);
    await send('Haan');
    assert.equal(c.proposal.type, 'reattempt');
    assert.equal(c.proposal.body.date, '2026-12-24');
  }
});

test('STOP interrupts an escalated chat and a staff-owned chat without sending AI answers to staff messages', async () => {
  const { c, send, agent, writes } = await chat();
  await send('Talk to a person');
  c.owner = { id: 'staff' };
  c.status = 'human';
  assert.deepEqual(await agent.turn(c, 'Back to assistant'), []);
  assert.deepEqual(await agent.turn(c, 'tomorrow morning'), []);
  assert.equal(c.status, 'human');
  await send('STOP');
  assert.deepEqual(writes.map(w => w.type), ['opt-out']);
  assert.deepEqual(await agent.turn(c, 'hello'), []);
});

test('disputes, rejection of a return and a failed delivery never suggest an accidental return', async () => {
  for (const text of [
    'मैंने कब कहा कि पार्सल नहीं चाहिए?', 'Mera order nahi mila', 'Maine nahi bola cancel karne ko',
    "It wasn't me who refused the package", "I didn't refuse it, please give it to me",
    'ரத்து செய்ய வேண்டாம்', 'I don’t want a return', 'Cancel the return', 'திருப்பி அனுப்பாதீர்கள்',
    'maine kab mana kiya', 'Please do not send my order back', 'नहीं, ऑर्डर रद्द मत करें'
  ]) {
    const { c, send, writes } = await chat();
    await send(text);
    assert.ok(!c.proposal, text);
    assert.equal(c.status, 'open', text);
    assert.equal(c.clarifications, 0, text);
    await send('yes');
    assert.equal(writes.length, 0);
  }
});

test('online payment today is not a request for a second action', async () => {
  const { send, c } = await chat('en', 'cash');
  await send('Can I pay online today?');
  assert.equal(c.proposal.type, 'payment-mode');
});
test('a slot-only response to a suggestion keeps the offered day and still needs confirmation', async () => {
  const { send, c, writes } = await chat('hinglish');
  await send('Kab milega mera parcel?');
  await send('Nahi shaam ko');
  assert.equal(c.proposal.body.date, '2026-12-24');
  assert.equal(c.proposal.body.slot, 'evening');
  assert.equal(writes.length, 0);
});

test('IST same-day cutoffs apply to choices, direct requests and confirmations that arrive late', async () => {
  for (const [minutes, slot] of [[150, 'morning'], [450, 'afternoon'], [750, 'evening']]) {
    const { c, advance, send, buttons, writes } = await chat('en', 'reschedule');
    advance(minutes - 1);
    await send('today ' + slot);
    assert.equal(c.proposal?.body.slot, slot);
    advance(1);
    await send('yes');
    assert.equal(c.proposal, null);
    assert.equal(writes.length, 0);
    assert.equal(buttons().some(b => b.text === slot), false);
    await send('today ' + slot);
    assert.equal(c.proposal, null);
    assert.equal(writes.length, 0);
  }
});

test('an exact time earlier in the same period is rejected and previous-attempt details do not block a new choice', async () => {
  const { c, send, writes } = await chat('en', 'reschedule');
  assert.match(await send('today at 8 am'), /time has passed/);
  assert.equal(c.proposal, null);
  await send('I was busy yesterday please come tomorrow morning');
  assert.equal(c.proposal?.body.date, '2026-12-24');
  assert.equal(c.proposal?.body.slot, 'morning');
  await send('I’m working tomorrow morning so I cannot receive the order then');
  assert.equal(c.proposal, null);
  await send('yes');
  assert.equal(writes.length, 0);
});

test('chat handles informal wording and approvals with no language drift', async () => {
  for (const [language, dispute, wants, approval] of [
    ['hinglish','Mene toh mana nahi kiya bhai', 'Abhi chaiye yaar', 'Haan bhai kardena'],
    ['en','who declined it?', 'I still want my parcel', 'Yes that is correct'],
    ['hi','भाई मैंने मना कब किया', 'मेरा सामान मुझे दे दो', 'ठीक है कर दो'],
    ['ta','யாரு சொன்னது நான் வேணாம்னு சொன்னேன்னு', 'எனக்கு வேணும்', 'ஓகே']
  ]) {
    const { c, send, writes } = await chat(language);
    assert.equal(await send(dispute), say(language, 'dispute'));
    await send(wants);
    assert.equal(c.step, 'schedule');
    assert.equal(c.language, language);
    await send(fixtures[language].date);
    await send(fixtures[language].slot);
    await send(approval);
    assert.equal(c.status, 'resolved');
    assert.deepEqual(writes.map(a => a.type), ['reattempt']);
  }
});

test('reports of an already delivered parcel require reconciliation, never another attempt', async () => {
  for (const [lang, msg] of [['en', 'I already received it this morning'], ['hi', 'मुझे पार्सल मिल गया है'],
    ['hinglish', 'Mujhe parcel mil gaya'], ['ta', 'பார்சல் கிடைத்துவிட்டது']]) {
    const { c, send, writes } = await chat(lang, 'reschedule');
    await send(fixtures[lang].date);
    await send(fixtures[lang].slot);
    assert.equal(await send(msg), say(lang, 'received'));
    assert.equal(c.escalation, 'received');
    await send(fixtures[lang].ok);
    assert.equal(writes.length, 0);
  }
});

test('all 5 scenarios × 4 starting languages × 4 reply languages stay responsive through 10 turns', async () => {
  const conversations = {
    en: ['hello', 'I never refused it, please send my parcel', 'I still want it', 'Where is my order?',
      'I was busy yesterday, please come tomorrow morning', 'What time is it coming?', 'Actually evening instead', 'Yes', 'Thank you', 'STOP'],
    hinglish: ['Hi bhai', 'Maine mana nahi kiya', 'Parcel chahiye yaar', 'Kab tak ayega', 'kal subah',
      'ab kitne baje aayega?', 'Nahi shaam', 'Haan theek hai', 'Shukriya', 'STOP'],
    hi: ['नमस्ते', 'मैंने मना नहीं किया', 'मुझे ये पार्सल चाहिए', 'मेरा ऑर्डर कब आएगा?', 'कल सुबह',
      'किस समय आएगा?', 'शाम को', 'हाँ ठीक है', 'धन्यवाद', 'STOP'],
    ta: ['வணக்கம்', 'நான் மறுக்கவில்லை', 'எனக்கு பார்சல் வேணும்', 'எப்போது வரும்?', 'நாளை காலை',
      'எப்போது வரும்?', 'மாலை', 'சரி', 'நன்றி', 'STOP']
  };
  for (const initial of Object.keys(languages)) {
    for (const scenario of Object.keys(scenarios)) {
      for (const [language, messages] of Object.entries(conversations)) {
        const { c, send, writes } = await chat(initial, scenario);
        const name = [initial, scenario, language].join(' / ');
        for (const [i, message] of messages.entries()) {
          await send(message);
          if (i >= 2) assert.equal(c.language, language, name);
          assert.equal(c.status, i === 9 ? 'opted_out' : i >= 7 ? 'resolved' : 'open', name);
          if (i < 7) assert.equal(writes.length, 0, name);
        }
        assert.deepEqual(writes.map(action => action.type), ['reattempt', 'opt-out'], name);
        assert.equal(writes[0].body.date, '2026-12-24', name);
        assert.equal(writes[0].body.slot, 'evening', name);
      }
    }
  }
});

test('a combined request cannot reuse a previously valid address after a failed correction', async () => {
  const { c, send, writes } = await chat('en', 'address');
  await send('Flat 3, Lake Road, near Hospital, pin 560038 and deliver tomorrow evening');
  assert.equal(c.proposal.type, 'combined');
  await send('pincode 999999');
  assert.equal(c.proposal, null);
  await send('yes');
  await send('yes');
  assert.equal(writes.length, 0);
  assert.equal(c.proposal, null);
  await send('560001');
  assert.equal(c.proposal.actions[0].body.pincode, '560001');
  await send('yes');
  assert.deepEqual(writes.map(a => a.type), ['address', 'reattempt']);
});

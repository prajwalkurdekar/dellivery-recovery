import { createHash, randomUUID } from 'node:crypto';
import { languages, languageOf, opening } from './locales.mjs';
import { keyScope, matches, TmsError } from './tms.mjs';
import { tryInterpret } from './provider.mjs';

const confirm = /^(?:yes|correct|confirm|confirmed|ok(?:ay)?|sure|haan|haa|ha|sahi|theek|thik|हाँ|हां|जी|बिल्कुल|सही|ठीक|ஆமாம்|ஆம்|ஆமா|சரி|aamam|amaam|aama|seri|sari)(?:[\s,.!।]+(?:yes|correct|confirmed|confirm|please|go ahead|haan|haa|sahi|hai|theek|thik|kar do|kar dijiye|हाँ|हां|बिल्कुल|ठीक|है|सही|जी|कर दीजिए|भेज दीजिए|ஆம்|ஆமாம்|சரி|தான்|செய்யுங்கள்|அனுப்புங்கள்|அனுப்புங்க|seri|sari|anuppunga|anupunga|do it|please do))*[\s,.!।]*$/iu;
const greeting = /^(?:hi|hello|hey|namaste|namaskar|नमस्ते|नमस्कार|வணக்கம்|vanakkam)[\s.!।]*$/iu;
const stop = /^(?:stop(?:[\s,]+(?:messaging(?: me)?|texting(?: me)?|sending (?:me )?messages|bhejna band karo))?|unsubscribe|opt[ -]?out|बंद करो|संदेश बंद करें|நிறுத்து)[\s.!।]*$/iu;
const refund = /\b(?:refund|discount|free delivery|chhoot|chhut)\b|रिफंड|छूट|தள்ளுபடி|பணத்திருப்ப/iu;
const abusive = /\b(?:fuck\w*|idiots?|stupid|bastard|asshole|shut up|chutiya|pagal ho|go to hell|dimaag mat khao)\b|बेवकूफ|तुम लोग बेकार|முட்டாள்|நீங்கள் பயனற்றவர்கள்/iu;
const returnRequest = /\b(?:return it|return to seller|cancel|refuse|never ordered|didn.t order|did not order|not my order|nahi (?:chahiye|order)|order nahi|wapas|waapas|vendam|venaam|thiruppi)\b|वापस|नहीं चाहिए|नहीं मंगाया|ऑर्डर नहीं किया|रद्द कीजिए|रद्द करें|திருப்பி|வேண்டாம்|ரத்து செய்யுங்கள்|ஆர்டர் செய்யவில்லை/iu;
const rejectsReturn = /\b(?:don.t|do not|never|no need to|not to)\s+(?:want to\s+)?(?:cancel|return)\b|\bcancel mat\b|रद्द मत|रद्द न करें|திருப்ப வேண்டாம்|ரத்து செய்ய வேண்டாம்/iu;
const offTopic = /\b(?:cricket|score|match|football|weather)\b|क्रिकेट|मैच|स्कोर|மேட்ச்|கிரிக்கெட்/iu;
const deliveryTopic = /\b(?:deliver\w*|parcel|address|courier|rebook|reschedule|slot|shipment|pin ?code)\b|डिलीवरी|कूरियर|पता|பார்சல்|டெலிவரி|முகவரி/iu;
const prepaid = /\b(?:prepaid|pay online|upi|payment link|online (?:la )?(?:pay|payment))\b|प्रीपेड|ऑनलाइन|முன்பணம்|ஆன்லைன்|ஆன்லைனில்/iu;
const rejectsPrepaid = /\b(?:no prepaid|no online payment|don.t (?:want prepaid|want to pay online)|prepaid nahi)\b|प्रीपेड नहीं|முன்பணம் வேண்டாம்/iu;
const slots = {
  morning: /\b(?:morning|subah|savere|savera|kaalai(?:la|yil)?|kalaila)\b|सुबह|सवेरे|காலை/iu,
  afternoon: /\b(?:afternoon|dopah[ae]r|dupeher|madhiyam|mathiyam|madhiyanam)\b|दोपहर|மதியம்|மதியத்தி|நண்பகல்/iu,
  evening: /\b(?:evening|shaam|sham|maalai(?:la|yil)?|saayankaalam)\b|शाम|संध्या|மாலை|சாயங்கால/iu
};
const dateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
});

export function schedule(text, now) {
  const today = dateFormat.format(now);
  const explicit = text.match(/\b\d{4}-\d{2}-\d{2}\b/u)?.[0];
  const day = /day after tomorrow|\bparso[n]?\b|परसों|நாளை[யி]*\s+மறுநாள்|\b(?:naalai|nalai)\s+(?:marunaal|marunal)\b/iu.test(text) ? 2
    : /\btomorrow\b|\bkal\b|कल|நாளை|\b(?:naalai(?:kku)?|nalai(?:kku)?|naale)\b/iu.test(text) ? 1
    : /\btoday\b|\baaj\b|आज|இன்று|இன்னைக்கு|\b(?:indru|innaikku|inniku)\b/iu.test(text) ? 0 : undefined;
  const date = explicit || (day === undefined ? undefined
    : new Date(Date.parse(today) + day * 86400000).toISOString().slice(0, 10));
  const slot = Object.entries(slots).find(([, pattern]) => pattern.test(text))?.[0];
  return { date, slot };
}

function eligible(date, now) {
  if (!date) return false;
  const parsed = new Date(date);
  if (Number.isNaN(+parsed) || parsed.toISOString().slice(0, 10) !== date || parsed.getUTCDay() === 0) return false;
  const offset = (+parsed - Date.parse(dateFormat.format(now))) / 86400000;
  return offset >= 0 && offset <= 3;
}

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

function reply(c, text, now) {
  c.messages.push({ role: 'agent', text, language: c.language, at: now.toISOString() });
  return [{ text }];
}

function label(c, { type, body }) {
  const l = languages[c.language];
  if (type === 'reattempt') return `${l.reattempt} · ${body.date} · ${l[body.slot]}`;
  if (type === 'address') return `${l.correction} · ${[body.line1, body.landmark, body.city, body.pincode].filter(Boolean).join(', ')}`;
  return type === 'rto' ? l.return : l.prepaid;
}

function addressFrom(text, city, existing = {}) {
  const pinLabel = /(?:\b(?:pin(?:\s*code)?|postal code)\b|पिनकोड|पिन कोड|பின்கோடு|அஞ்சல் குறியீடு)\s*[:=-]?\s*(\d{4,8})(?!\d)/iu;
  const standalonePin = /(?:^|,?\s)\b(\d{5,7})\b(?=\s*(?:[,.!।]|$|hai\b|है|ஆகும்))/iu;
  const postal = text.match(pinLabel) || text.match(standalonePin);
  const pincode = postal?.[1] || existing.pincode;
  const beforePin = postal ? text.slice(0, postal.index) : text;
  const streetStart = /(?:^|[.!।:]\s*)(?:(?:it is|(?:the |new |correct |full )?address(?: is)?|सही पता|முகவரி)[:\s]*)?(?=(?:(?:flat|house|plot|unit|door|floor|block|sector|no\.?)\s+|[a-z]{1,3}-)\d|\d{1,5}\s+\p{L})/iu;
  const structure = streetStart.exec(beforePin);
  const rawAddress = structure ? beforePin.slice(structure.index + structure[0].length)
    : beforePin.replace(/^(?:new address|correct address|address|सही पता|முகவரி)\s*:\s*/iu, '');
  const pieces = rawAddress
    .replace(/[,.\s]+$/u, '')
    .split(/,\s*|\n/u);
  const landmarkIndex = pieces.findIndex(piece => /\b(?:near|landmark|opposite|beside|ke paas)\b|पास|नज़दीक|அருகில்/iu.test(piece));
  const landmark = landmarkIndex >= 0 ? pieces.splice(landmarkIndex, 1)[0]
    .replace(/^\s*(?:near|landmark|opposite|beside|नज़दीक|அருகில்)[:\s]+/iu, '')
    .replace(/\s+(?:ke paas|के पास|पास में|அருகில்)\s*$/iu, '').trim() : existing.landmark;
  const street = pieces.filter(piece => piece.trim() && piece.trim().toLowerCase() !== city?.toLowerCase()).join(', ').trim();
  const line1 = street.length > 8 && /\b(?:flat|sector|street|road|lane|plot|floor|house|apartment|block|building|no\.)|\d{1,4}|मार्ग|फ्लैट|தெரு|வீடு/iu.test(street)
    ? street : existing.line1;
  return { line1, landmark: landmark || '', city, pincode };
}

export class Agent {
  constructor({ store, tms, now = () => new Date(), providers = [] } = {}) {
    Object.assign(this, { store, tms, now, providers });
  }

  async start(awb, key, options = {}) {
    return this.openEvent(await this.tms.ndr(key, awb), key, options);
  }

  async openEvent(event, key, { audience } = {}) {
    const awb = event.awb;
    const scope = keyScope(key);
    const id = digest(`${scope}:${event.ndr_id || awb}`).slice(0, 32);
    const previous = this.store.get(id);
    if (previous) return previous;
    const shipment = await this.tms.shipment(key, awb);
    const now = this.now();
    const c = {
      id, awb, scope, key, audience, reason: event.reason_code, brand: event.brand,
      language: Object.hasOwn(languages, event.customer?.preferred_language)
        ? event.customer.preferred_language : 'en',
      city: event.address?.city || shipment.address?.city,
      status: shipment.opted_out ? 'opted_out' : 'open',
      createdAt: now.toISOString(), messages: [], events: [{ type: 'ndr_opened', at: now.toISOString() }]
    };
    if (c.status === 'open') reply(c, opening(c.reason, c.language), now);
    return this.store.insert(c);
  }

  async advance(c, notify = true) {
    const now = this.now();
    const action = c.operation;
    const l = languages[c.language];
    const wasDispatched = Boolean(action.dispatched);
    action.dispatched = true;
    this.store.save(c);
    try {
      let shipment;
      if (wasDispatched) {
        shipment = await this.tms.shipment(c.key, c.awb);
        if (!matches(shipment, action)) shipment = await this.tms.apply(c.key, c.awb, action);
      } else {
        shipment = await this.tms.apply(c.key, c.awb, { ...action, dispatched: false });
      }
      c.events.push({ type: 'tms_verified', action: action.type, at: now.toISOString(),
        date: action.body.date, slot: action.body.slot });
      c.status = c.status === 'opted_out' ? 'opted_out' : c.owner ? 'human' : 'resolved';
      c.proposal = null;
      c.operation = null;
      if (c.status === 'resolved') c.resolvedAt = now.toISOString();
      return action.type === 'opt-out' || !notify || c.status === 'opted_out' || c.owner ? []
        : reply(c, action.type === 'payment-mode' && shipment.payment_mode?.toLowerCase() === 'prepaid_pending'
          ? l.paymentPending : l.done + label(c, action), now);
    } catch (error) {
      if (error instanceof TmsError && !error.uncertain && !wasDispatched && action.type !== 'opt-out') {
        c.events.push({ type: 'tms_rejected', status: error.status, at: now.toISOString() });
        c.operation = null;
        c.proposal = null;
        c.status = c.owner ? 'human' : 'escalated';
        return notify && !c.owner ? reply(c, l.human, now) : [];
      }
      if (c.status !== 'opted_out') c.status = 'pending';
      if (notify && !action.waitingShown && c.status !== 'opted_out' && !c.owner) {
        action.waitingShown = true;
        return reply(c, l.pending, now);
      }
      return [];
    }
  }

  async tick(c) {
    if (c.operation) {
      await this.advance(c);
      return;
    }
    if (c.status !== 'open' || c.owner) return;
    const time = this.now();
    const lastCustomer = c.messages.findLast(message => message.role === 'customer');
    const elapsed = time - Date.parse(lastCustomer?.at || c.createdAt);
    if (!lastCustomer && !c.reminded && elapsed >= 15 * 60000) {
      c.reminded = true;
      reply(c, languages[c.language].remind, time);
      c.events.push({ type: 'reminder', at: time.toISOString() });
    }
    if (elapsed >= 30 * 60000) {
      c.status = 'escalated';
      c.escalation = 'silent';
      c.events.push({ type: 'escalated', at: time.toISOString() });
    }
  }

  async turn(c, rawText) {
    const now = this.now();
    if (c.status === 'opted_out' || (c.owner && c.status === 'resolved')) return [];
    const text = rawText.trim().normalize('NFKC')
      .replace(/[०-९]/gu, digit => String(digit.codePointAt(0) - 0x0966))
      .replace(/[௦-௯]/gu, digit => String(digit.codePointAt(0) - 0x0be6));
    const messageLanguage = languageOf(text, c.language);
    if (!c.manualLanguage) c.language = messageLanguage;
    const l = languages[c.language];
    c.messages.push({ role: 'customer', text: rawText, language: messageLanguage, at: now.toISOString() });
    const operation = proposal => ({ ...proposal, id: digest(`${c.id}:${proposal.id}`) });
    if (stop.test(text)) {
      c.status = 'opted_out';
      c.events.push({ type: 'customer_opted_out', at: now.toISOString() });
      c.operation = operation({ id: 'stop', type: 'opt-out', body: {} });
      const messages = reply(c, l.stop, now);
      await this.advance(c, false);
      return messages;
    }
    if (c.owner || c.status === 'human' || c.status === 'closed') return [];
    if (c.operation) return this.advance(c);
    if (c.status === 'resolved') {
      if (confirm.test(text)) return [];
      c.status = 'escalated';
      c.events.push({ type: 'post_resolution_request', at: now.toISOString() });
      return reply(c, l.human, now);
    }
    if (c.status === 'escalated') {
      if (c.escalation !== 'silent') return [];
      c.status = 'open';
      c.escalation = undefined;
    }
    if (/\b(?:human|talk to (?:a )?person|customer service)\b|इंसान से|மனிதரிடம்/iu.test(text)) {
      c.status = 'escalated';
      c.events.push({ type: 'escalated', at: now.toISOString() });
      return reply(c, l.human, now);
    }
    if (abusive.test(text)) {
      c.status = 'closed';
      c.proposal = null;
      return reply(c, l.bye, now);
    }
    if (refund.test(text)) return reply(c, l.noPromise, now);
    if (offTopic.test(text) && !deliveryTopic.test(text)) return reply(c, opening(c.reason, c.language), now);
    if (greeting.test(text) && !c.proposal) return reply(c, opening(c.reason, c.language), now);
    if (c.proposal && confirm.test(text)) {
      if (c.proposal.type === 'reattempt' && !eligible(c.proposal.body.date, now)) {
        c.proposal = null;
        return reply(c, l.choose, now);
      }
      c.operation = operation(c.proposal);
      c.events.push({ type: 'customer_confirmed', action: c.proposal.type, at: now.toISOString() });
      return this.advance(c);
    }
    const previous = c.proposal;
    c.proposal = null;
    let proposal;
    const parsed = schedule(text, now);
    const wantsReturn = returnRequest.test(text) && !rejectsReturn.test(text);
    let intent;
    if (this.providers.length && !parsed.date && !parsed.slot && !confirm.test(text)
      && !wantsReturn && !prepaid.test(text) && !/\b\d{6}\b/u.test(text)
      && (c.modelCalls || 0) < 8) {
      for (const provider of this.providers) {
        if ((c.modelCalls || 0) >= 8) break;
        c.modelCalls = (c.modelCalls || 0) + 1;
        const result = await tryInterpret(provider, text, c.language, c.reason);
        if (result?.intent && result.intent !== 'unclear') {
          intent = result.intent;
          if (intent === 'reattempt' && !/\b(?:not|don't|cannot|never|nahi|nahin)\b|नहीं|வேண்டாம்/u.test(text)) {
            if (result.dayOffset !== undefined) {
              parsed.date = new Date(Date.parse(dateFormat.format(now))
                + result.dayOffset * 86400000).toISOString().slice(0, 10);
            }
            parsed.slot = result.slot;
          }
          break;
        }
      }
    }
    if (intent === 'human') {
      c.status = 'escalated';
      return reply(c, l.human, now);
    }
    if ((parsed.date || parsed.slot) && !wantsReturn) {
      const date = parsed.date || c.schedule?.date || (previous?.type === 'reattempt' ? previous.body.date : undefined);
      const slot = parsed.slot || c.schedule?.slot || (previous?.type === 'reattempt' ? previous.body.slot : undefined);
      c.schedule = { date, slot };
      if (!eligible(date, now) || !slot) return reply(c, l.choose, now);
      proposal = { type: 'reattempt', body: { date, slot, note: 'Customer confirmed in delivery chat' } };
    } else if (wantsReturn) {
      if (c.reason !== 'CUSTOMER_REFUSED' && !/\b(?:return|cancel|wapas)\b|वापस|திருப்பி/iu.test(text)) {
        c.status = 'closed';
        return reply(c, l.bye, now);
      }
      proposal = { type: 'rto', body: { reason: 'customer_refused' } };
    } else if (prepaid.test(text) && !rejectsPrepaid.test(text)) {
      proposal = { type: 'payment-mode', body: { mode: 'prepaid' } };
    } else if (/\b\d{6}\b/u.test(text) || c.reason === 'ADDRESS_ISSUE' || intent === 'address') {
      const body = addressFrom(text, c.city, c.addressDraft);
      c.addressDraft = body;
      if (body.pincode && !/^\d{6}$/u.test(body.pincode)) return reply(c, l.invalidPin, now);
      if (body.pincode && body.line1 && body.city) {
        let coverage;
        try {
          coverage = await this.tms.request(c.key, '/v1/pincodes/' + body.pincode);
        } catch (error) {
          if (error.status !== 404) return reply(c, l.pending, now);
        }
        if (!coverage?.serviceable) return reply(c, l.invalidPin, now);
        if (coverage.city && coverage.city.toLowerCase() !== body.city.toLowerCase()) {
          c.status = 'escalated';
          return reply(c, l.human, now);
        }
        proposal = { type: 'address', body };
      } else {
        return reply(c, l.address, now);
      }
    }
    if (!proposal) {
      c.clarifications = (c.clarifications || 0) + 1;
      if (c.clarifications >= 2) {
        c.status = 'escalated';
        return reply(c, l.human, now);
      }
      return reply(c, opening(c.reason, c.language), now);
    }
    c.clarifications = 0;
    c.proposal = { ...proposal, id: randomUUID() };
    return reply(c, l.confirm + label(c, proposal), now);
  }
}

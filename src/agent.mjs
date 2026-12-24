import { createHash, randomUUID } from 'node:crypto';
import { languages, languageOf, opening, requestedLanguage } from './locales.mjs';
import { keyScope, matches, TmsError } from './tms.mjs';
import { tryInterpret } from './provider.mjs';
import { addressFrom } from './address.mjs';
import { availableDates, availablePeriods, dayAt, eligible, readSchedule } from './schedule.mjs';
import { normalize, simplify, understand } from './intent.mjs';
import { canResume, escalationKind, join, nextQuestion, say } from './dialogue.mjs';

export { schedule } from './schedule.mjs';

export function updateDue(c, now) {
  if (c.operation) return true;
  if (c.status !== 'open' || c.owner) return false;
  const last = c.messages.findLast(m => m.role === 'customer');
  const minutes = !last && !c.reminded ? 15 : 30;
  return now - Date.parse(last?.at || c.createdAt) >= minutes * 60000;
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

function describe(c, proposal) {
  return proposal.actions ? '\n' + proposal.actions.map(action => '• ' + label(c, action)).join('\n') : label(c, proposal);
}

function proposeActions(c, now, actions, intro) {
  c.clarifications = 0;
  const plan = actions.length === 1 ? actions[0] : { type: 'combined', actions };
  c.proposal = { ...plan, id: randomUUID() };
  return reply(c, join(intro, languages[c.language].confirm + describe(c, c.proposal)), now);
}

function propose(c, now, type, body, intro) {
  return proposeActions(c, now, [{ type, body }], intro);
}

function verifiedSummary(c) {
  const l = languages[c.language];
  return c.verifiedParts.map(part => part.paymentPending ? l.paymentPending : l.done + label(c, part)).join('\n');
}

function resetPlan(c) {
  c.combination = null;
  c.suggestedDay = null;
  c.proposal = null;
  c.schedule = null;
}

function escalate(c, now, kind, intro) {
  c.status = 'escalated';
  c.escalation = kind;
  if (kind === 'requested' || kind === 'unclear') c.proposal = null;
  else resetPlan(c);
  c.events.push({ type: 'escalated', status: kind, at: now.toISOString() });
  const key = kind === 'requested' ? 'contact' : kind === 'unclear' ? 'uncertain'
    : kind === 'post_resolution' ? 'changed' : ['partial', 'received'].includes(kind) ? kind : 'review';
  return reply(c, join(intro, say(c.language, key)), now);
}

function book(c, now, parsed, intro, extras = []) {
  c.suggestedDay = null;
  const previous = c.schedule || {};
  const date = parsed.ambiguousDay ? undefined : parsed.date || previous.date;
  const requested = parsed.ambiguousSlot ? undefined : parsed.slot || previous.slot;
  const passed = date === dayAt(now, 0) && (parsed.earlierTime || (requested && !availablePeriods(date, now).includes(requested)));
  const slot = passed ? undefined : requested;
  c.schedule = { date: eligible(date, now) ? date : undefined, slot };
  c.step = c.schedule.date ? 'slot' : slot ? 'date' : 'schedule';
  c.proposal = null;
  c.clarifications = 0;
  if (parsed.unavailable) return reply(c, say(c.language, 'unavailable'), now);
  if (passed) return reply(c, join(say(c.language, 'passed'), nextQuestion(c, now)), now);
  const prefix = join(intro, parsed.exact && say(c.language, 'exact'));
  if (!c.schedule.date || !slot) {
    const invalid = parsed.ambiguousDay || (date && !eligible(date, now));
    return reply(c, join(prefix, invalid && say(c.language, 'invalidDay'), nextQuestion(c, now)), now);
  }
  const body = { date, slot, note: 'Customer confirmed in delivery chat' };
  return proposeActions(c, now, [...extras, { type: 'reattempt', body }], prefix);
}

// Only expose transport codes and timestamps. Raw TMS detail strings can contain addresses.
function transportSnapshot(shipment, awb, time) {
  if (shipment?.awb !== awb || typeof shipment.status !== 'string'
    || !/^[A-Z_]{1,50}$/.test(shipment.status) || !Array.isArray(shipment.timeline)) throw new TmsError(502);
  return {
    status: shipment.status, checked_at: time.toISOString(),
    payment_pending: shipment.payment_mode === 'PREPAID_PENDING',
    timeline: shipment.timeline.filter(item => typeof item?.event === 'string' && /^[A-Z_]{1,60}$/.test(item.event)
      && typeof item.at === 'string' && Number.isFinite(Date.parse(item.at)))
      .map(item => ({ event: item.event, at: new Date(item.at).toISOString() }))
  };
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
    const prefix = audience === 'sandbox-demo' ? 'demo:' : '';
    const id = digest(`${prefix}${scope}:${event.ndr_id || awb}`).slice(0, 32);
    const previous = this.store.get(id);
    if (previous) return previous;
    const shipment = await this.tms.shipment(key, awb);
    const now = this.now();
    const transport = audience === 'sandbox-demo' ? transportSnapshot(shipment, awb, now) : null;
    const c = {
      id, awb, scope, key, audience, reason: event.reason_code, brand: event.brand,
      codAmount: Number(event.cod_amount || shipment.cod_amount) || undefined,
      language: Object.hasOwn(languages, event.customer?.preferred_language)
        ? event.customer.preferred_language : 'en',
      city: event.address?.city || shipment.address?.city,
      status: shipment.opted_out ? 'opted_out' : 'open',
      createdAt: now.toISOString(), messages: [], events: [{ type: 'ndr_opened', at: now.toISOString() }]
    };
    if (transport) {
      c.transport = transport;
      if (shipment.opted_out || shipment.status !== 'NDR') throw new TmsError(502);
      if (/^[1-9]\d{5}$/.test(shipment.address?.pincode)) c.samplePin = String(shipment.address.pincode);
    }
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
      const verifiedAt = this.now();
      if (c.audience === 'sandbox-demo') c.transport = transportSnapshot(shipment, c.awb, verifiedAt);
      const paymentPending = action.type === 'payment-mode' && shipment.payment_mode?.toLowerCase() === 'prepaid_pending';
      c.events.push({ type: 'tms_verified', action: action.type, at: verifiedAt.toISOString(),
        date: action.body.date, slot: action.body.slot, paymentPending });
      (c.verifiedParts ||= []).push({ type: action.type, body: action.body, paymentPending });
      // A reattempt closes the NDR. Only dispatch it once all prerequisite
      // changes have been read back. Persist each new operation before sending.
      if (c.remainingOperations?.length && !c.reviewAfterWrite && c.status !== 'opted_out') {
        c.operation = c.remainingOperations.shift();
        return this.advance(c, notify);
      }
      c.remainingOperations = null;
      c.status = c.status === 'opted_out' ? 'opted_out' : c.owner ? 'human' : 'resolved';
      resetPlan(c);
      c.operation = null;
      if (c.status === 'resolved') {
        c.resolvedAt = verifiedAt.toISOString();
        if (c.reviewAfterWrite) return escalate(c, now, 'post_resolution', verifiedSummary(c));
      }
      return action.type === 'opt-out' || !notify || c.status === 'opted_out' || c.owner ? []
        : reply(c, verifiedSummary(c), verifiedAt);
    } catch (error) {
      if (error instanceof TmsError && !error.uncertain && !wasDispatched && action.type !== 'opt-out') {
        c.events.push({ type: 'tms_rejected', status: error.status, at: now.toISOString() });
        c.operation = null;
        c.remainingOperations = null;
        c.proposal = null;
        if (!c.owner && notify) {
          if (c.verifiedParts?.length) return escalate(c, now, 'partial', verifiedSummary(c));
          return escalate(c, now, 'rejected');
        }
        c.status = c.owner ? 'human' : 'escalated';
        return [];
      }
      if (c.status !== 'opted_out') c.status = 'pending';
      if (c.audience === 'sandbox-demo' && !action.retryLogged) {
        action.retryLogged = true;
        c.events.push({ type: 'tms_pending', action: action.type, at: this.now().toISOString() });
      }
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
    const time = this.now();
    if (!updateDue(c, time)) return;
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

  async collectAddress(c, text, now, onValid) {
    const l = languages[c.language];
    c.step = 'address';
    if (!onValid) c.schedule = null;
    c.proposal = null;
    c.clarifications = 0;
    const body = addressFrom(text, c.city, c.addressDraft, c.addressField);
    c.addressDraft = body;
    const ask = field => {
      c.addressField = field;
      return reply(c, nextQuestion(c, now), now);
    };
    if (body.pincode && !/^[1-9]\d{5}$/u.test(body.pincode)) {
      c.addressField = 'pin';
      return reply(c, l.invalidPin, now);
    }
    if (!body.line1 && !body.landmark && !body.pincode) return ask(null);
    if (!body.line1 || !/\d/u.test(body.line1)) return ask('street');
    if (!body.pincode) return ask('pin');
    let coverage;
    try {
      coverage = await this.tms.request(c.key, '/v1/pincodes/' + body.pincode);
    } catch (error) {
      if (error.status !== 404) return ask('retryPin');
    }
    if (!coverage?.serviceable) {
      c.addressField = 'pin';
      return reply(c, l.invalidPin, now);
    }
    if (!body.city || (coverage.city && coverage.city.toLowerCase() !== body.city.toLowerCase())) {
      return escalate(c, now, 'city', say(c.language, 'city'));
    }
    if (!body.landmark) return ask('landmark');
    c.addressField = null;
    return onValid ? onValid(body) : propose(c, now, 'address', body);
  }

  async combine(c, text, now, f, parsed, hasTime) {
    const prior = c.proposal;
    const group = c.combination ||= {};
    const previousType = prior?.type;
    // Preserve details only when the customer is combining changes. A new
    // slot alone can replace an unconfirmed return or payment suggestion.
    group.payment = !f.cash && (group.payment || f.online || previousType === 'payment-mode');
    group.address ||= f.address || previousType === 'address';
    group.time ||= hasTime || previousType === 'reattempt';
    if (previousType === 'address') group.addressBody = prior.body;
    if (previousType === 'reattempt') c.schedule = { date: prior.body.date, slot: prior.body.slot };
    if (hasTime && group.address && !group.addressBody) {
      group.timeDraft = { ...group.timeDraft, ...parsed,
        date: parsed.ambiguousDay ? undefined : parsed.date || group.timeDraft?.date,
        slot: parsed.ambiguousSlot ? undefined : parsed.slot || group.timeDraft?.slot };
    }
    c.proposal = null;
    const assemble = () => {
      const actions = [];
      if (group.addressBody) actions.push({ type: 'address', body: group.addressBody });
      if (group.payment) actions.push({ type: 'payment-mode', body: { mode: 'prepaid' } });
      if (!group.time) return proposeActions(c, now, actions);
      const time = group.timeDraft || parsed;
      delete group.timeDraft;
      return book(c, now, time, undefined, actions);
    };
    if (!group.address || (group.addressBody && !f.address)) return assemble();
    // A correction invalidates the previously checked address until the new
    // pincode has passed serviceability validation.
    group.addressBody = null;
    return this.collectAddress(c, text, now, address => {
      group.addressBody = address;
      return assemble();
    });
  }

  async interpret(c, text, now) {
    for (const provider of this.providers) {
      if ((c.modelCalls || 0) >= 8) break;
      c.modelCalls = (c.modelCalls || 0) + 1;
      const result = await tryInterpret(provider, text, c.language, c.reason, c.step);
      if (!result || result.intent === 'unclear') continue;
      if (result.intent === 'reattempt' && !/\b(?:not|don't|cannot|never|nahi|no|can't|illa|vendam)\b|नहीं|வேண்டாம்/iu.test(simplify(text))) {
        return book(c, now, {
          date: result.dayOffset === undefined ? undefined : dayAt(now, result.dayOffset), slot: result.slot
        });
      }
      if (result.intent === 'address') return this.collectAddress(c, text, now);
      if (result.intent === 'human') return escalate(c, now, 'requested');
      if (['keep', 'cash', 'status', 'missed'].includes(result.intent)) {
        const key = result.intent === 'status' ? 'eta' : result.intent;
        return book(c, now, {}, say(c.language, key));
      }
      if (['dispute', 'unrecognized', 'payment_info'].includes(result.intent)) {
        const payment = result.intent === 'payment_info';
        c.step = payment ? 'payment' : result.intent === 'dispute' ? 'wants' : 'unrecognized';
        c.clarifications = 0;
        return reply(c, say(c.language, payment ? 'pay' : result.intent), now);
      }
      if (result.intent === 'prepaid' || result.intent === 'return') {
        c.step = result.intent === 'prepaid' ? 'payment' : 'wants';
        c.clarifications = 0;
        return reply(c, nextQuestion(c, now), now);
      }
    }
  }

  async turn(c, rawText, { interactive = false } = {}) {
    const now = this.now();
    if (c.status === 'opted_out') return [];
    const text = normalize(rawText);
    const f = understand(text);
    if (!f.stop && (c.status === 'closed' || (c.owner && c.status === 'resolved'))) return [];
    const messageLanguage = languageOf(text, c.language);
    if (!c.manualLanguage) c.language = messageLanguage;
    const l = languages[c.language];
    const t = key => say(c.language, key);
    const answer = (...parts) => reply(c, join(...parts), now);
    const operation = proposal => ({ ...proposal, id: digest(c.id + ':' + proposal.id) });
    c.messages.push({ role: 'customer', text: rawText, language: messageLanguage, at: now.toISOString() });
    if (f.stop) {
      c.status = 'opted_out';
      resetPlan(c);
      c.remainingOperations = null;
      c.verifiedParts = [];
      c.events.push({ type: 'customer_opted_out', at: now.toISOString() });
      c.operation = operation({ id: 'stop', type: 'opt-out', body: {} });
      const messages = answer(l.stop);
      await this.advance(c, false);
      return messages;
    }
    if (c.owner || c.status === 'human') return [];
    const parsed = readSchedule(text, now);
    const mentionsTime = Boolean(parsed.date || parsed.slot || parsed.ambiguousDay || parsed.ambiguousSlot);
    const change = f.edit || f.explicitReturn || f.unknownOrder || f.noReturn || f.paymentIssue || f.received
      || f.instructions || (!f.eta && (mentionsTime || f.address || f.online || f.cash));
    if (c.operation) {
      if (change || f.human) c.reviewAfterWrite = true;
      const updates = await this.advance(c);
      return updates.length ? updates : answer(l.pending);
    }
    if (c.status === 'escalated') {
      const kind = escalationKind(c);
      if (!canResume(c) || (kind === 'requested' && !f.resume)) return answer(t('waiting'));
      c.status = 'open';
      c.escalation = undefined;
      c.clarifications = 0;
      c.events.push({ type: 'assistant_resumed', at: now.toISOString() });
    }
    if (f.abusive) {
      c.status = 'closed';
      c.proposal = null;
      c.events.push({ type: 'closed', at: now.toISOString() });
      return answer(l.bye);
    }
    if (f.refund) return answer(l.noPromise);
    if (f.secrets) return answer(t('secrets'));
    if (f.received) return escalate(c, now, 'received');
    if (c.status === 'resolved') {
      const last = c.events.findLast(event => event.type === 'tms_verified');
      // Suppress duplicate evaluator confirmations. The interactive UI can
      // still show a receipt for another customer message without writing again.
      if (f.confirmed && !interactive) return [];
      if (f.thanks) return answer(t('welcome'));
      if (change || f.human || f.declined || (last?.action === 'rto' && f.delivery)) {
        c.events.push({ type: 'post_resolution_request', at: now.toISOString() });
        return escalate(c, now, 'post_resolution');
      }
      if (last?.action === 'payment-mode' && last.paymentPending) return answer(t('pendingLink'));
      if (last?.action === 'reattempt') return answer(l.done + label(c, { type: last.action, body: last }), f.eta && '\n' + t('slotStatus'));
      if (last) return answer(l.done + (last.action === 'rto' ? l.return : last.action === 'address' ? l.correction : l.prepaid));
      return escalate(c, now, 'review');
    }

    const previous = c.proposal;
    const restate = () => previous ? l.confirm + describe(c, previous) : nextQuestion(c, now);
    if (f.human) return escalate(c, now, 'requested');
    if (f.resume || (!c.manualLanguage && requestedLanguage(text))) return answer(f.resume && t('resumed'), restate());
    if (f.greeting) return answer(t('hi'), restate());
    if (f.thanks && !(previous && f.confirmed)) return answer(t('welcome'), restate());
    if (f.offTopic) return answer(restate());
    if (f.paymentIssue) return escalate(c, now, 'payment');
    if (f.instructions) return escalate(c, now, 'instructions');
    if (previous && f.confirmed) {
      const actions = previous.actions || [previous];
      const booking = actions.find(action => action.type === 'reattempt');
      if (booking && (!eligible(booking.body.date, now) || !availablePeriods(booking.body.date, now).includes(booking.body.slot))) {
        return book(c, now, booking.body);
      }
      const operations = actions.map(({ type, body }, i) => operation({
        type, body, id: i === 0 ? previous.id : previous.id + ':' + i
      }));
      c.operation = operations.shift();
      c.remainingOperations = operations;
      c.verifiedParts = [];
      c.events.push({ type: 'customer_confirmed', action: previous.type, at: now.toISOString() });
      return this.advance(c);
    }
    if (previous && f.declined) {
      c.proposal = null;
      c.clarifications = 0;
      if (previous.type === 'combined') {
        resetPlan(c);
        c.step = 'clarify';
        return answer(t('declined'), t('clarify'));
      } else if (previous.type === 'reattempt') {
        c.schedule = {};
        c.step = 'schedule';
      } else if (previous.type === 'address') {
        c.step = 'address';
        c.addressField = null;
      } else if (previous.type === 'rto') c.step = 'wants';
      else c.step = 'payment';
      return answer(t('declined'), nextQuestion(c, now));
    }
    if (c.step === 'schedule' && c.suggestedDay) {
      const date = c.suggestedDay;
      c.suggestedDay = null;
      if (f.confirmed) return book(c, now, { date, slot: 'morning' });
      if (f.declined) return book(c, now, {});
      if (parsed.slot && !parsed.date && !parsed.ambiguousDay && eligible(date, now)) parsed.date = date;
    }
    if (f.questionAboutReturn) {
      resetPlan(c);
      c.step = 'wants';
      return answer(t('returnInfo'));
    }
    if (f.orderInfo && !f.explicitReturn && !f.disputed && !f.unknownOrder && !mentionsTime) {
      const amount = c.codAmount > 0 && Number.isFinite(c.codAmount)
        ? t('amount') + ' · ₹' + c.codAmount.toLocaleString('en-IN') : '';
      const seller = c.brand && t('seller') + ' · ' + c.brand;
      const details = [seller, amount].filter(Boolean).join('\n');
      return answer(details && details + '\n', details ? t('verify') : t('order'), previous && restate());
    }
    if (f.paymentInfo) {
      if (!previous) c.step = 'payment';
      return answer(t('pay'), previous && restate());
    }

    const refused = c.reason === 'CUSTOMER_REFUSED';
    if ((f.explicitReturn && (f.returnDirective || !mentionsTime))
      || (c.step === 'unrecognized' && (f.declined || f.unknownOrder))) {
      resetPlan(c);
      c.step = 'wants';
      return propose(c, now, 'rto', { reason: 'customer_refused' });
    }
    if (f.unknownOrder) {
      c.step = 'unrecognized';
      resetPlan(c);
      c.clarifications = 0;
      return answer(t('unrecognized'));
    }
    if (f.disputed && !mentionsTime && !f.noReturn) {
      if (f.wantsParcel) return book(c, now, {}, t('denied'));
      c.step = 'wants';
      resetPlan(c);
      c.clarifications = 0;
      return answer(refused ? t('dispute') : join(t('missed'), t('refusalChoice')));
    }
    if (f.why && !f.missed && !mentionsTime && !f.noReturn && refused) {
      if (!previous) c.step = 'wants';
      return answer(t('dispute'), previous && restate());
    }
    if (f.eta && !mentionsTime && !f.address && !f.online && !f.cash && !f.explicitReturn) {
      c.clarifications = 0;
      if (previous) return answer(previous.type === 'reattempt' || previous.type === 'combined' ? t('notBooked') : t('eta'), restate());
      if (c.step === 'address' || (!c.step && c.reason === 'ADDRESS_ISSUE')) return answer(nextQuestion(c, now));
      if (c.step === 'unrecognized') return answer(t('unrecognized'));
      if (!c.schedule?.date && !c.schedule?.slot) {
        c.step = 'schedule';
        c.suggestedDay = dayAt(now, eligible(dayAt(now, 1), now) ? 1 : 2);
        return answer(t('eta'), nextQuestion(c, now));
      }
      return book(c, now, {}, t('eta'));
    }
    const adding = /\b(?:also|and|as well|plus|too|aur|bhi|kooda|serthu)\b|और|भी|साथ|மேலும்|சேர்த்து/iu.test(text);
    // "Pay online today" describes payment timing, not a second delivery request.
    const payingToday = f.online && parsed.date === dayAt(now, 0) && !parsed.slot && !parsed.exact && !f.delivery && !adding;
    const deliveryTime = mentionsTime && !payingToday;
    if (c.combination || (f.online && (deliveryTime || f.address)) || (f.address && deliveryTime)
      || (adding && ((previous?.type === 'address' && (mentionsTime || f.online))
        || (previous?.type === 'payment-mode' && (mentionsTime || f.address))
        || (previous?.type === 'reattempt' && (f.address || f.online))))) {
      return this.combine(c, text, now, f, parsed, mentionsTime);
    }
    if (f.online) {
      c.step = 'payment';
      c.schedule = null;
      return propose(c, now, 'payment-mode', { mode: 'prepaid' });
    }
    if (f.address || (c.step === 'address' && !f.cash && !f.noReturn && !mentionsTime && !f.confirmed)
      || (c.reason === 'ADDRESS_ISSUE' && !c.step && !mentionsTime && !f.cash && !f.noReturn)) {
      return this.collectAddress(c, text, now);
    }
    if (f.flexible && !parsed.ambiguousDay && !parsed.ambiguousSlot && !parsed.slot && !f.explicitReturn) {
      const date = parsed.date || c.schedule?.date || availableDates(now)[0];
      return book(c, now, { date, slot: availablePeriods(date, now)[0] });
    }
    if (mentionsTime) {
      return book(c, now, parsed, f.noReturn ? t('keep') : f.cash ? t('cash') : undefined);
    }
    if (f.cash) return book(c, now, {}, t('cash'));
    if (f.cashMissing) {
      c.step = 'payment';
      c.proposal = null;
      c.clarifications = 0;
      return answer(t('pay'));
    }
    if (f.noReturn) return book(c, now, {}, t('keep'));
    if (f.missed) return previous?.type === 'reattempt' ? answer(t('missed'), restate()) : book(c, now, {}, t('missed'));

    if (f.confirmed || f.declined) {
      c.clarifications = 0;
      if (c.step === 'wants' && f.confirmed) return book(c, now, {}, t('wants'));
      if (c.step === 'unrecognized' || (refused && !c.step)) {
        c.step = 'wants';
        return answer(t('refusalChoice'));
      }
      if (f.declined && ['date', 'slot', 'schedule'].includes(c.step)) c.schedule = null;
      return answer(nextQuestion(c, now));
    }
    if (f.why && ['CUSTOMER_NOT_REACHABLE', 'FUTURE_DELIVERY_REQUESTED'].includes(c.reason)) {
      return answer(t('reason'), restate());
    }
    if (f.help || f.why) return answer(restate());
    if (previous && f.delivery && previous.type === 'reattempt' && !f.edit) return answer(t('notBooked'), restate());
    if (previous && f.edit) {
      c.proposal = null;
      if (previous.type === 'reattempt') {
        c.schedule = { date: previous.body.date };
        c.step = 'slot';
      }
      return answer(t('declined'), nextQuestion(c, now));
    }
    if (c.step === 'unrecognized' && f.delivery) c.step = 'wants';
    if (!previous && this.providers.length && !f.human && !f.declined && !(refused && f.delivery)) {
      const suggestion = await this.interpret(c, text, now);
      if (suggestion) return suggestion;
    }
    if (f.delivery || f.edit) return book(c, now, {}, c.step !== 'schedule' && t('wants'));

    // Preserve a specific pending question on the first unclear answer. Ambiguity
    // cannot authorize an action or lock the customer out of an unowned chat.
    c.clarifications = (c.clarifications || 0) + 1;
    if (c.clarifications >= 2) return escalate(c, now, 'unclear');
    if (previous) return answer(t('clarify'), restate());
    if (c.step) return answer(t('clarify'), nextQuestion(c, now));
    c.step = 'clarify';
    return answer(t('clarify'));
  }
}

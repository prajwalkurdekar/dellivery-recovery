import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { normalize, refund } from './intent.mjs';
import { keyScope } from './tms.mjs';
import { languageOf, languages } from './locales.mjs';
import { replyPhrases, translate } from './translation.mjs';
import { demoActive, guestCase } from './pairing.mjs';

const roles = new Set(['agent', 'lead', 'admin']);
const done = new Set(['resolved', 'closed', 'opted_out']);
const benefits = new Set(['reattempt', 'address', 'payment-mode']);
const priority = c => c.operation ? 0 : c.status === 'escalated' ? 1 : c.owner ? 2 : done.has(c.status) ? 4 : 3;

function localAccounts() {
  try {
    const list = JSON.parse(process.env.OPS_ACCOUNTS || '[]');
    return Array.isArray(list) ? list.filter(account => roles.has(account.role)
      && typeof account.email === 'string' && /^[0-9a-f]{32}:[0-9a-f]{128}$/i.test(account.passwordHash) && Array.isArray(account.brands)) : [];
  } catch { return []; }
}

function summarize(c) {
  return {
    id: c.id, awb: c.audience === 'practice' ? c.displayAwb || 'Sample shipment' : c.awb,
    brand: c.brand || 'Dellivery', reason: c.reason, language: c.language,
    status: c.status, owner: c.owner?.name, createdAt: c.createdAt,
    updatedAt: c.messages.at(-1)?.at || c.createdAt, priority: priority(c)
  };
}

function detail(c) {
  const messages = c.messages.map(({ role, text, at, language, author }, index) =>
    ({ index, role, text, at, language, author }));
  const events = c.events.map(({ type, action, at, actor, status, date, slot }) =>
    ({ type, action, at, actor, status, date, slot }));
  const conversationEvents = messages.map(({ at, role, author }) =>
    ({ at, type: 'message_' + role, actor: author }));
  return {
    ...summarize(c), messages, timeline: [...events, ...conversationEvents].sort((a, b) => a.at.localeCompare(b.at)),
    pending: Boolean(c.operation), practice: c.audience === 'practice', transport: c.transport
  };
}

function metrics(cases) {
  const contacted = cases.filter(c => c.messages.some(m => m.role === 'agent' || m.role === 'staff')).length;
  const resolved = cases.filter(c => c.status === 'resolved');
  const rescued = resolved.filter(c => c.events.some(event => event.type === 'tms_verified' && benefits.has(event.action))).length;
  const times = resolved.filter(c => c.resolvedAt).map(c => Date.parse(c.resolvedAt) - Date.parse(c.createdAt)).sort((a,b) => a-b);
  return {
    contacted, resolved: resolved.length, rescued,
    rescueRate: contacted ? Math.round(100 * rescued / contacted) : 0,
    medianMinutes: times.length ? Math.max(0, Math.round((times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 120000)) : null
  };
}

export function createOps({ store, practice, locked, providers, now, accounts = localAccounts(), operationalKey }) {
  const sessions = new Map();
  const attempts = new Map();
  const authToken = request => request.headers.authorization?.match(/^Bearer ([a-f0-9]{48})$/u)?.[1];
  const operationalScope = operationalKey ? keyScope(operationalKey) : null;
  const access = (session, c) => Boolean(c && (session.guest
    ? guestCase(c) && c.opsScope === session.token && (!c.demo || demoActive(c, +now()))
    : c.audience === 'production' && c.scope === operationalScope
      && (session.role === 'admin' || session.brands.includes(c.brand))));

  async function seed(scope) {
    const samples = [
      ['reschedule', 'ta', 'DLV-24081', 'Studio Field'],
      ['address', 'hi', 'DLV-24077', 'Mango House'],
      ['cash', 'hinglish', 'DLV-24063', 'Sunday Supply'],
      ['refused', 'en', 'DLV-24052', 'Studio Field']
    ];
    let link;
    for (const [scenario, language, label, brand] of samples) {
      const id = randomBytes(16).toString('hex');
      const c = await practice.start(id, `practice:${scenario}:${language}:${id}`);
      c.audience = 'practice';
      c.opsScope = scope;
      c.displayAwb = label;
      c.brand = brand;
      c.customerToken = randomBytes(24).toString('hex');
      if (!link) {
        await practice.turn(c, 'மனிதரிடம் பேச வேண்டும்');
        link = '/chat#' + c.customerToken;
      }
      store.save(c);
    }
    return link;
  }

  return async function ops(request, response, url, { send, bodyOf }) {
    const path = url.pathname;
    const token = authToken(request);
    if (request.method === 'POST' && path === '/api/ops/guest') {
      const scope = randomBytes(24).toString('hex');
      const customerPath = await seed(scope);
      return send(response, 201, { token: scope, guest: true, customerPath });
    }
    if (request.method === 'POST' && path === '/api/ops/login') {
      const { email, password } = await bodyOf(request);
      if (typeof email !== 'string' || typeof password !== 'string' || email.length > 254 || password.length > 256) {
        return send(response, 400, { error: 'Enter your work email and password.' });
      }
      const client = request.socket.remoteAddress;
      const rate = attempts.get(client);
      const time = Date.now();
      if (rate && rate.until > time && rate.count >= 8) return send(response, 429, { error: 'Try again in one minute.' });
      attempts.set(client, rate && rate.until > time ? { ...rate, count: rate.count + 1 } : { count: 1, until: time + 60000 });
      const account = accounts.find(a => a.email.toLowerCase() === email.trim().toLowerCase());
      const [salt, hash] = (account?.passwordHash || ('a'.repeat(32) + ':' + 'a'.repeat(128))).split(':');
      const isValid = timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(hash, 'hex'));
      if (!account || !isValid) return send(response, 401, { error: 'Email or password is incorrect.' });
      const staffToken = randomBytes(24).toString('hex');
      sessions.set(staffToken, { id: account.email, role: account.role, brands: account.brands,
        name: account.name || 'Delivery team', expiresAt: time + 8 * 3600000 });
      attempts.delete(client);
      return send(response, 200, { token: staffToken, guest: false });
    }
    let session = token && sessions.get(token);
    if (session && session.expiresAt < Date.now()) {
      sessions.delete(token);
      session = null;
    }
    if (!session && token && store.all().some(c => guestCase(c) && c.opsScope === token)) {
      session = { id: token, token, name: 'Demo operator', guest: true, role: 'agent' };
    }
    if (!session) return send(response, 401, { error: 'Open a guest workspace or sign in.' });
    if (request.method === 'POST' && path === '/api/ops/logout') {
      sessions.delete(token);
      return send(response, 200, { ok: true });
    }
    if (request.method === 'GET' && path === '/api/ops/queue') {
      const status = url.searchParams.get('status') || 'active';
      const language = url.searchParams.get('language');
      const query = (url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 120);
      const requestedPage = Number(url.searchParams.get('page'));
      const all = store.all().filter(c => access(session, c));
      const cases = all.filter(c => status === 'all' || (status === 'active' && !done.has(c.status)) || c.status === status)
        .filter(c => !language || c.language === language)
        .filter(c => !query || [summarize(c).awb, c.brand, c.reason].some(value => value?.toLowerCase().includes(query)))
        .sort((a,b) => priority(a) - priority(b) || b.createdAt.localeCompare(a.createdAt));
      const pageCount = Math.max(1, Math.ceil(cases.length / 40));
      const page = Number.isSafeInteger(requestedPage) ? Math.max(1, Math.min(requestedPage, pageCount)) : 1;
      return send(response, 200, { cases: cases.slice((page - 1) * 40, page * 40).map(summarize), count: cases.length, page, pageCount,
        metrics: metrics(all), guest: Boolean(session.guest), sandbox: all.some(c => c.audience === 'sandbox-demo'),
        role: session.role, phrases: replyPhrases });
    }
    const match = path.match(/^\/api\/ops\/cases\/([0-9a-f]{32})(?:\/(takeover|reply|translate|resolve))?$/u);
    if (!match) return send(response, 404, { error: 'Not found.' });
    const [, id, action] = match;
    const c = store.get(id);
    if (!access(session, c)) return send(response, 404, { error: 'Shipment not found.' });
    if (!action && request.method === 'GET') {
      return send(response, 200, { ...detail(c), mine: c.owner?.id === session.id,
        customerPath: session.guest && c.customerToken ? '/chat#' + c.customerToken : undefined });
    }
    if (request.method !== 'POST') return send(response, 405, { error: 'Method not allowed.' });
    const body = await bodyOf(request);
    if (action === 'translate') {
      const sourceMessage = Number.isInteger(body.message_index) ? c.messages[body.message_index] : undefined;
      const source = sourceMessage?.role === 'customer' ? sourceMessage.text
        : body.message_index === undefined ? body.text : undefined;
      if (typeof source !== 'string' || !source.trim() || source.length > 3000) {
        return send(response, 400, { error: 'Select a customer message or enter a reply.' });
      }
      if (!sourceMessage && c.owner?.id !== session.id) return send(response, 409, { error: 'Take over the shipment to draft a reply.' });
      if (!sourceMessage && refund.test(normalize(source))) return send(response, 422, { error: 'Remove refund or discount wording before translating.' });
      const from = sourceMessage ? sourceMessage.language || languageOf(source, c.language) : 'en';
      const to = sourceMessage ? 'en' : c.language;
      const translated = await translate(source, from, to, providers);
      return translated ? send(response, 200, { ...translated, target: to })
        : send(response, 422, { error: 'Translation unavailable for this wording. Keep the original or enter a manual translation.' });
    }
    return locked(id, async () => {
      const live = store.get(id);
      if (!access(session, live)) return send(response, 404, { error: 'Shipment not found.' });
      const time = now().toISOString();
      if (done.has(live.status)) return send(response, 409, { error: 'This shipment conversation is read-only.' });
      if (action === 'takeover') {
        if (live.owner && live.owner.id !== session.id) return send(response, 409, { error: 'Another operator owns this conversation.' });
        if (!live.owner) {
          live.owner = { id: session.id, name: session.name };
          live.proposal = null;
          if (!live.operation) live.status = 'human';
          live.events.push({ type: 'human_takeover', actor: session.name, at: time });
        }
      } else {
        if (live.owner?.id !== session.id) return send(response, 409, { error: 'Take over the conversation first.' });
        if (action === 'resolve') {
          if (live.operation) return send(response, 409, { error: 'Wait until the pending TMS update is verified.' });
          live.status = 'resolved';
          live.resolvedAt = time;
          live.events.push({ type: 'human_resolved', actor: session.name, at: time });
        } else if (action === 'reply') {
          if (typeof body.text !== 'string' || !body.text.trim() || body.text.length > 3000
            || typeof body.message_id !== 'string' || !/^[a-f0-9-]{36}$/u.test(body.message_id)) {
            return send(response, 400, { error: 'Enter a valid reply.' });
          }
          if (refund.test(normalize(body.text))) return send(response, 422, { error: 'Remove refund or discount wording before sending.' });
          if (body.target && body.target !== live.language) return send(response, 409, { error: 'Customer language changed. Review the reply again.' });
          const ids = live.staffMessageIds ||= [];
          if (!ids.includes(body.message_id)) {
            ids.push(body.message_id);
            live.messages.push({ role: 'staff', author: session.name, language: live.language, text: body.text.trim(), at: time });
          }
        } else {
          return send(response, 404, { error: 'Unknown action.' });
        }
      }
      store.save(live);
      return send(response, 200, { ...detail(live), mine: live.owner?.id === session.id });
    });
  };
}

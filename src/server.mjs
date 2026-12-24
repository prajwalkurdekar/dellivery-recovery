import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { Agent, updateDue } from './agent.mjs';
import { Store } from './store.mjs';
import { TmsClient, TmsError } from './tms.mjs';
import { languages, opening } from './locales.mjs';
import { suggestions } from './dialogue.mjs';
import { pathToFileURL } from 'node:url';
import { PracticeTms, scenarios } from './practice.mjs';
import { geminiTranslatorFromEnv, providerFromEnv } from './provider.mjs';
import { createOps } from './ops.mjs';
import { bearer, createPairing, demoActive, guestCase, pairStatus, pairView } from './pairing.mjs';
import { createDemo, demoClient } from './demo.mjs';

function send(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

async function bodyOf(request) {
  let data = '';
  for await (const chunk of request.setEncoding('utf8')) {
    data += chunk;
    if (data.length > 12000) throw new RangeError();
  }
  const body = JSON.parse(data);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new TypeError();
  return body;
}

function canInvite(request) {
  const secret = process.env.CUSTOMER_INVITE_SECRET;
  const supplied = request.headers.authorization || '';
  if (!secret || secret.length < 24 || supplied.length !== secret.length + 7) return false;
  const expected = Buffer.from('Bearer ' + secret);
  const actual = Buffer.from(supplied);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function customerView(c, { desktop = false, now = Date.now(), pairOrigin, liveDemo } = {}) {
  return {
    conversation_id: desktop ? c.id : c.displayAwb || c.awb, practice: c.audience === 'practice', language: c.language,
    manual_language: Boolean(c.manualLanguage),
    read_only: c.status === 'opted_out' || c.status === 'closed' || Boolean(c.owner && c.status === 'resolved'),
    status: c.status, messages: c.messages.map(({ role, text, at, author, language }) => ({ role, text, at, author, language })),
    proposal: c.proposal && !c.operation ? c.proposal.type : null,
    suggestions: suggestions(c, new Date(now)),
    last_message_id: c.customerMessageIds?.at(-1),
    reason: c.reason,
    paired_device: !desktop && Boolean(c.demo && pairStatus(c, now) === 'paired'),
    ...(c.demo ? {
      demo_mode: c.audience === 'sandbox-demo' ? 'sandbox' : 'simulation',
      shipment_label: c.displayAwb,
      transport: c.transport,
      verification_pending: Boolean(c.operation)
    } : {}),
    control: desktop && c.demo && pairStatus(c, now) === 'paired' ? 'phone' : 'device',
    ...(desktop && c.demo ? {
      sandbox_available: liveDemo,
      pairing: { ...pairView(c, now), origin: pairOrigin },
      ops_path: `/ops?case=${c.id}#${c.opsScope}`,
      timeline: c.events.map(({ type, at, action, date, slot, paymentPending }) => ({ type, at, action, date, slot, paymentPending }))
    } : {})
  };
}

const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const dist = resolve('dist');
async function servePage(path, response) {
  const staticAsset = path.startsWith('/assets/') || path === '/demo-hero.webp';
  const file = resolve(dist, staticAsset ? '.' + path : 'index.html');
  if (!file.startsWith(dist + sep) || !types[extname(file)]) return send(response, 404, { error: 'Not found' });
  try {
    const content = await readFile(file);
    response.writeHead(200, {
      'Content-Type': types[extname(file)], 'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-store',
      'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff'
    });
    return response.end(content);
  } catch {
    return send(response, 404, { error: 'Web app has not been built. Run npm run build.' });
  }
}

export function makeServer({ store = new Store(process.env.LOCAL_DATA_DIR || '.local'), tms = new TmsClient(), now, providers =
  [providerFromEnv('AI_PRIMARY'), providerFromEnv('AI_BACKUP')].filter(Boolean),
  translationProviders = [geminiTranslatorFromEnv(), ...providers].filter(Boolean),
  evalEnabled = process.env.ENABLE_EVAL_HOOKS === 'true', accounts,
  pollKey = process.env.TMS_SANDBOX_KEY, pollInterval = 60000, pairOrigin = process.env.DEMO_PAIR_ORIGIN,
  demoKey = process.env.DEMO_TMS_KEY?.trim(), demoTms = demoClient(store),
  demoOnly = process.env.DEMO_ONLY === 'true' } = {}) {
  if (!demoOnly && demoKey && demoKey === pollKey) throw new Error('Use a separate TMS tenant for the public demo.');
  const agent = new Agent({ store, tms, now, providers });
  const sandbox = new Agent({ store, tms: demoTms, now, providers });
  const practice = new Agent({ store, tms: new PracticeTms(), now, providers: demoOnly ? [] : providers });
  const agentFor = c => c.audience === 'sandbox-demo' ? sandbox : c.audience === 'practice' ? practice : agent;
  const locks = new Map();
  const locked = async (id, execute) => {
    const previous = locks.get(id) || Promise.resolve();
    const current = previous.catch(() => {}).then(execute);
    locks.set(id, current);
    try {
      return await current;
    } finally {
      if (locks.get(id) === current) locks.delete(id);
    }
  };
  const startDemo = createDemo({ store, sandbox, practice, locked, key: demoOnly ? null : demoKey });
  const ops = createOps({
    store, practice, locked, providers: demoOnly ? [] : translationProviders,
    accounts: demoOnly ? [] : accounts, now: agent.now, operationalKey: demoOnly ? null : pollKey
  });
  const pairing = createPairing({ store, locked, now: agent.now, origin: pairOrigin });
  const view = (c, token) => customerView(c, {
    desktop: token === c.id, now: +agent.now(), pairOrigin, liveDemo: Boolean(demoKey && !demoOnly)
  });
  let pollPage = 1;
  let polling = false;
  const poll = async () => {
    if (polling || !pollKey) return;
    polling = true;
    try {
      const result = await tms.request(pollKey, '/v1/ndr?' + new URLSearchParams({
        status: 'open', page: String(pollPage), per_page: '8'
      }));
      for (const event of result.data) {
        // A failed per-shipment read leaves this page for the next run.
        await agent.openEvent(event, pollKey, { audience: 'production' });
      }
      pollPage = result.next_page ?? 1;
    } catch {
      console.error('Scheduled TMS sync will retry');
    } finally {
      polling = false;
    }
  };
  const pollTimer = pollKey && !demoOnly ? setInterval(() => { void poll(); }, pollInterval).unref() : null;
  const initialPoll = pollKey && !demoOnly ? setTimeout(() => { void poll(); }, 1000).unref() : null;
  const timer = setInterval(() => {
    const time = agent.now();
    for (const row of store.all()) {
      const { id } = row;
      if (demoOnly && row.audience !== 'practice') continue;
      if (locks.has(id) || !updateDue(row, time)) continue;
      void locked(id, async () => {
        const c = store.get(id);
        await agentFor(c).tick(c);
        store.save(c);
      }).catch(() => { console.error('Background conversation update failed'); });
    }
  }, 30000).unref();
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const path = url.pathname;
    if (request.method === 'GET' && path === '/health') return send(response, 200, { ok: true });
    if (request.method === 'GET' && !path.startsWith('/api/')) return servePage(path, response);
    try {
      if (path.startsWith('/api/ops/')) return await ops(request, response, url, { send, bodyOf });
      if (path === '/api/demo/pair' || path.startsWith('/api/pair/')) return await pairing.route(request, response, path, { send, bodyOf });
      if (request.method === 'POST' && path === '/api/demo/conversations') {
        const { scenario, language, start_id, fallback } = await bodyOf(request);
        if (typeof scenario !== 'string' || typeof language !== 'string'
          || !Object.hasOwn(scenarios, scenario) || !Object.hasOwn(languages, language)
          || (start_id !== undefined && (typeof start_id !== 'string' || !/^[a-f0-9-]{36}$/.test(start_id)))
          || (fallback !== undefined && typeof fallback !== 'boolean')) {
          return send(response, 400, { error: 'Unknown scenario or language' });
        }
        try {
          const c = await startDemo({ scenario, language, start_id, fallback });
          return send(response, 200, view(c, c.id));
        } catch (error) {
          if (!(error instanceof TmsError)) throw error;
          if (error.status === 410) return send(response, 410, { error: 'Demo expired. Start a new shipment.' });
          return send(response, 503, { error: error.status === 429
            ? 'The TMS sandbox is busy. Retry shortly or use a simulated shipment.'
            : 'Couldn’t verify a new sandbox shipment. Retry or use a simulated shipment.' });
        }
      }
      if (request.method === 'POST' && path === '/api/customer/invitations') {
        if (demoOnly || !canInvite(request)) return send(response, 404, { error: 'Not found' });
        const { awb } = await bodyOf(request);
        const key = process.env.TMS_SANDBOX_KEY;
        if (typeof awb !== 'string' || !/^[a-z0-9_-]{1,160}$/i.test(awb) || !key) {
          return send(response, 400, { error: 'A shipment and configured TMS tenant are required' });
        }
        const c = await agent.start(awb, key);
        return locked(c.id, async () => {
          const current = store.get(c.id);
          current.customerToken ||= randomBytes(24).toString('hex');
          current.audience = 'production';
          store.save(current);
          return send(response, 200, { path: '/chat#' + current.customerToken });
        });
      }
      if (path === '/api/customer/conversation') {
        const token = bearer(request);
        const c = token?.length === 32 ? store.get(token) : token ? pairing.customer(token) || store.findByCustomerToken(token) : null;
        if (!c || (token.length === 32 && !guestCase(c))) return send(response, 404, { error: 'Chat not found' });
        if (demoOnly && c.audience !== 'practice') return send(response, 404, { error: 'Chat not found' });
        if (c.demo && !demoActive(c, +agent.now())) return send(response, 404, { error: 'Demo expired' });
        if (request.method === 'GET') return send(response, 200, view(c, token));
        if (request.method !== 'POST') return send(response, 405, { error: 'Method not allowed' });
        const { text, language, message_id: messageId } = await bodyOf(request);
        if (typeof text !== 'string' && language !== 'auto' && !Object.hasOwn(languages, language)) {
          return send(response, 400, { error: 'Enter a message or choose a language' });
        }
        if (typeof text === 'string' && (!text.trim() || text.length > 3000)) {
          return send(response, 400, { error: 'Invalid message' });
        }
        const result = await locked(c.id, async () => {
          const latest = store.get(c.id);
          if (latest.demo) {
            const state = pairStatus(latest, +agent.now());
            if (!demoActive(latest, +agent.now()) || (token !== latest.id && (state !== 'paired' || latest.pair.phone !== token))) {
              return { status: 404, error: 'This pairing ended.' };
            }
            if (token === latest.id && state === 'paired') {
              return { status: 409, error: 'The phone controls customer messages while it is paired.' };
            }
            latest.demoActivity = agent.now().toISOString();
          }
          if (language === 'auto') {
            latest.manualLanguage = false;
            const lastLanguage = latest.messages.findLast(message => message.role === 'customer')?.language;
            if (lastLanguage && Object.hasOwn(languages, lastLanguage)) latest.language = lastLanguage;
          }
          else if (Object.hasOwn(languages, language)) {
            latest.language = language;
            latest.manualLanguage = true;
            if (guestCase(latest) && latest.status === 'open' && latest.messages.length === 1
              && latest.messages[0].role === 'agent') {
              latest.messages[0].text = opening(latest.reason, language);
              latest.messages[0].language = language;
            }
          }
          if (typeof text === 'string') {
            if (typeof messageId !== 'string' || !/^[a-f0-9-]{36}$/.test(messageId)) throw new TypeError();
            const ids = latest.customerMessageIds ||= [];
            if (!ids.includes(messageId)) {
              ids.push(messageId);
              await agentFor(latest).turn(latest, text, { interactive: true });
            }
          }
          store.save(latest);
          return view(latest, token);
        });
        if (result.error) return send(response, result.status, { error: result.error });
        return send(response, 200, result);
      }
      if (demoOnly || !evalEnabled || request.method !== 'POST') return send(response, 404, { error: 'Not found' });
      if (path === '/api/eval/conversations') {
        const { awb, tms_api_key: key } = await bodyOf(request);
        if (typeof awb !== 'string' || !/^[a-z0-9_-]{1,160}$/i.test(awb)
          || typeof key !== 'string' || !/^[!-~]{1,300}$/.test(key)) {
          return send(response, 400, { error: 'Invalid AWB or API key' });
        }
        const c = await agent.start(awb, key);
        return send(response, 200, {
          conversation_id: c.id, messages: c.messages.filter(m => m.role === 'agent').map(({ text }) => ({ text }))
        });
      }
      const match = path.match(/^\/api\/eval\/conversations\/([a-f0-9]{32})\/messages$/);
      if (!match) return send(response, 404, { error: 'Not found' });
      const { text } = await bodyOf(request);
      if (typeof text !== 'string' || !text.trim() || text.length > 3000) return send(response, 400, { error: 'Invalid message' });
      const messages = await locked(match[1], async () => {
        const c = store.get(match[1]);
        if (!c || guestCase(c)) return null;
        const replies = await agent.turn(c, text);
        store.save(c);
        return replies;
      });
      if (!messages) return send(response, 404, { error: 'Conversation not found' });
      return send(response, 200, { messages });
    } catch (error) {
      if (error instanceof TmsError) return send(response, error.uncertain ? 503 : error.status, { error: 'TMS request failed' });
      if (error instanceof SyntaxError || error instanceof RangeError || error instanceof TypeError) {
        return send(response, 400, { error: 'Invalid request' });
      }
      return send(response, 500, { error: 'Request failed' });
    }
  });
  server.on('close', () => {
    clearInterval(timer);
    clearInterval(pollTimer);
    clearTimeout(initialPoll);
  });
  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  makeServer().listen(port, host, () => console.log(`Dellivery API listening on ${host}:${port}`));
}

import { createServer } from 'node:http';
import { Agent } from './agent.mjs';
import { Store } from './store.mjs';
import { TmsClient, TmsError } from './tms.mjs';
import { languages } from './locales.mjs';
import { pathToFileURL } from 'node:url';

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

export function makeServer({ store = new Store(), tms = new TmsClient(), now,
  evalEnabled = process.env.ENABLE_EVAL_HOOKS === 'true' } = {}) {
  const agent = new Agent({ store, tms, now });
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
  const timer = setInterval(() => {
    for (const { id, status, operation } of store.all()) {
      if (locks.has(id) || (!operation && status !== 'open')) continue;
      void locked(id, async () => {
        const c = store.get(id);
        if (c.operation) {
          await agent.advance(c);
          store.save(c);
          return;
        }
        if (c.status !== 'open') return;
        const time = agent.now();
        const lastCustomer = c.messages.findLast(message => message.role === 'customer');
        const elapsed = time - Date.parse(lastCustomer?.at || c.createdAt);
        if (!lastCustomer && !c.reminded && elapsed >= 15 * 60000) {
          c.reminded = true;
          c.messages.push({ role: 'agent', text: languages[c.language].remind, at: time.toISOString() });
          c.events.push({ type: 'reminder', at: time.toISOString() });
        }
        if (elapsed >= 30 * 60000) {
          c.status = 'escalated';
          c.escalation = 'silent';
          c.events.push({ type: 'escalated', at: time.toISOString() });
        }
        store.save(c);
      }).catch(() => { console.error('Background conversation update failed'); });
    }
  }, 30000).unref();
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    if (request.method === 'GET' && path === '/health') return send(response, 200, { ok: true });
    if (!evalEnabled || request.method !== 'POST') return send(response, 404, { error: 'Not found' });
    try {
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
        if (!c) return null;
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
  server.on('close', () => clearInterval(timer));
  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.env.PORT || 3000);
  makeServer().listen(port, '127.0.0.1', () => console.log(`Dellivery API listening on port ${port}`));
}

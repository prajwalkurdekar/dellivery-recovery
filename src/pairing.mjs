import { randomBytes, randomInt } from 'node:crypto';

const fiveMinutes = 5 * 60 * 1000;
const oneDay = 24 * 60 * 60 * 1000;
const hex = /^[a-f0-9]{48}$/u;
export const bearer = request => request.headers.authorization?.match(/^Bearer ([a-f0-9]{32}|[a-f0-9]{48})$/u)?.[1];

export function guestCase(c) {
  return c?.audience === 'practice' || c?.audience === 'sandbox-demo';
}

export function demoActive(c, time) {
  return guestCase(c) && c.demo
    && time - Date.parse(c.demoActivity || c.createdAt) < oneDay;
}

export function pairStatus(c, time) {
  const pair = c?.pair;
  if (!pair || pair.expiresAt <= time) return 'idle';
  return pair.state;
}

export function pairView(c, time) {
  const state = pairStatus(c, time);
  return {
    state,
    ...(state === 'offered' ? { path: '/pair#' + c.pair.invite, expires_at: c.pair.expiresAt } : {}),
    ...(state === 'requested' ? { code: c.pair.code, expires_at: c.pair.expiresAt } : {})
  };
}

export function createPairing({ store, locked, now, origin }) {
  const at = () => +now();
  function customer(token) {
    if (!hex.test(token || '')) return undefined;
    const c = store.findByPairToken(token);
    return demoActive(c, at()) && pairStatus(c, at()) === 'paired' && c.pair.phone === token ? c : undefined;
  }

  async function route(request, response, path, { send, bodyOf }) {
    const token = bearer(request);
    if (request.method === 'POST' && path === '/api/pair/request') {
      const { invite } = await bodyOf(request);
      if (typeof invite !== 'string' || !hex.test(invite)) return send(response, 404, { error: 'This invitation is unavailable.' });
      const found = store.findByPairToken(invite);
      if (!demoActive(found, at()) || found.pair?.invite !== invite) return send(response, 404, { error: 'This invitation is unavailable.' });
      return locked(found.id, () => {
        const c = store.get(found.id);
        if (pairStatus(c, at()) !== 'offered' || c.pair.invite !== invite) {
          return send(response, 410, { error: 'This invitation expired or has already been used.' });
        }
        c.pair = {
          state: 'requested', phone: randomBytes(24).toString('hex'),
          code: String(randomInt(1000, 10000)), expiresAt: c.pair.expiresAt
        };
        store.save(c);
        return send(response, 200, { phone_token: c.pair.phone, code: c.pair.code });
      });
    }
    if (request.method === 'GET' && path === '/api/pair/status') {
      const found = hex.test(token || '') && store.findByPairToken(token);
      const state = demoActive(found, at()) && found.pair?.phone === token ? pairStatus(found, at()) : 'idle';
      if (state === 'idle') return send(response, 404, { error: 'The phone pairing has ended. Scan a new code to reconnect.' });
      return send(response, 200, {
        state,
        ...(state === 'requested' ? { code: found.pair.code } : {}),
        ...(state === 'paired' ? { path: '/chat#' + token } : {})
      });
    }
    if (request.method === 'POST' && path === '/api/pair/end') {
      const found = customer(token);
      if (!found) return send(response, 404, { error: 'This pairing has ended.' });
      return locked(found.id, () => {
        const c = store.get(found.id);
        if (pairStatus(c, at()) !== 'paired' || c.pair.phone !== token) {
          return send(response, 404, { error: 'This pairing has ended.' });
        }
        c.pair = null;
        c.demoActivity = now().toISOString();
        store.save(c);
        return send(response, 200, { state: 'idle' });
      });
    }
    if (path !== '/api/demo/pair' || request.method !== 'POST' || token?.length !== 32) {
      return send(response, 404, { error: 'Not found.' });
    }
    const { action, code } = await bodyOf(request);
    return locked(token, () => {
      const c = store.get(token);
      if (!demoActive(c, at())) return send(response, 404, { error: 'Demo unavailable.' });
      const state = pairStatus(c, at());
      if (action === 'start' && state === 'idle') {
        c.pair = { state: 'offered', invite: randomBytes(24).toString('hex'), expiresAt: at() + fiveMinutes };
      } else if (action === 'approve' && state === 'requested' && code === c.pair.code) {
        c.pair = { state: 'paired', phone: c.pair.phone, expiresAt: at() + oneDay };
      } else if (action === 'end') {
        c.pair = null;
      } else if (action !== 'start' || state !== 'offered') {
        return send(response, 409, { error: 'Pairing changed. Reopen the QR controls and try again.' });
      }
      c.demoActivity = now().toISOString();
      store.save(c);
      return send(response, 200, { ...pairView(c, at()), origin });
    });
  }
  return { customer, route };
}

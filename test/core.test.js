import assert from 'node:assert/strict';
import { test } from 'node:test';
import { claimsOf, createKeycloakSession } from '../src/core.js';

const idToken = (claims) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;

function setup({ stored = {}, legacyKeys, refreshFails = false } = {}) {
  let clock = 1_000_000;
  const calls = { login: 0, refresh: 0, logout: [], fetch: [] };
  const store = new Map(Object.entries(stored));
  const tokens = (n) => ({ accessToken: `at-${n}`, refreshToken: `rt-${n}`, idToken: idToken({ sub: 'kc-alice', name: 'Alice Ä' }), expiresAt: clock + 300_000 });

  const session = createKeycloakSession({
    adapter: {
      login: async () => { calls.login++; return tokens('login'); },
      refresh: async (rt) => {
        calls.refresh++;
        await new Promise((r) => setTimeout(r, 5));
        if (refreshFails) throw new Error('invalid_grant');
        return tokens(`refresh${calls.refresh}-from-${rt}`);
      },
      logout: async (t) => { calls.logout.push(t); },
    },
    storage: {
      get: async (k) => store.get(k) ?? null,
      set: async (k, v) => { store.set(k, v); },
      remove: async (k) => { store.delete(k); },
    },
    legacyKeys,
    now: () => clock,
    fetch: async (url, init) => {
      calls.fetch.push(init.headers.Authorization);
      return { status: calls.fetch.length === 1 && url === '/expired-once' ? 401 : 200 };
    },
  });
  return { session, calls, store, tick: (ms) => { clock += ms; } };
}

test('login keeps the refresh token in secure storage and exposes the user', async () => {
  const { session, store } = setup();

  const state = await session.login();

  assert.deepEqual(state, { signedIn: true, user: { sub: 'kc-alice', name: 'Alice Ä' } });
  assert.equal(store.get('deron.keycloak.refreshToken'), 'rt-login');
});

test('restore removes the old login and resumes the Keycloak session', async () => {
  const { session, store, calls } = setup({ stored: { 'deron.keycloak.refreshToken': 'rt-old', auth_token: 'sanctum|abc' }, legacyKeys: ['auth_token'] });

  const state = await session.restore();

  assert.equal(store.has('auth_token'), false);
  assert.equal(calls.refresh, 1);
  assert.equal(state.signedIn, true);
  assert.equal(await session.getAccessToken(), 'at-refresh1-from-rt-old');
});

test('restore with an expired Keycloak session ends signed out', async () => {
  const { session, store } = setup({ stored: { 'deron.keycloak.refreshToken': 'rt-old' }, refreshFails: true });

  assert.deepEqual(await session.restore(), { signedIn: false, user: null });
  assert.equal(store.has('deron.keycloak.refreshToken'), false);
});

test('the access token is refreshed shortly before it expires, once for concurrent callers', async () => {
  const { session, calls, tick } = setup();
  await session.login();

  assert.equal(await session.getAccessToken(), 'at-login');
  tick(280_000); // 20 s left
  const [a, b] = await Promise.all([session.getAccessToken(), session.getAccessToken()]);

  assert.equal(calls.refresh, 1);
  assert.equal(a, b);
});

test('authFetch sends the token and retries once after a 401', async () => {
  const { session, calls } = setup();
  const { authFetch } = (await session.login(), session); // works when destructured, as from useKeycloak()

  const res = await authFetch('/expired-once');

  assert.equal(res.status, 200);
  assert.deepEqual(calls.fetch, ['Bearer at-login', 'Bearer at-refresh1-from-rt-login']);
});

test('logout clears storage and ends the Keycloak session with the id_token', async () => {
  const { session, store, calls } = setup();
  await session.login();
  const seen = [];
  session.subscribe((s) => seen.push(s.signedIn));

  await session.logout();

  assert.equal(store.size, 0);
  assert.equal(calls.logout.length, 1);
  assert.deepEqual(seen, [false]);
  await assert.rejects(session.getAccessToken(), /Not signed in/);
});

test('claimsOf decodes UTF-8 claims', () => {
  assert.deepEqual(claimsOf(idToken({ name: 'Zoë' })), { name: 'Zoë' });
  assert.equal(claimsOf(null), null);
});

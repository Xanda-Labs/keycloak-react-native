/**
 * The token lifecycle of a mobile app signed in through Keycloak, independent of the
 * platform: the adapter talks to Keycloak (expo-auth-session or react-native-app-auth),
 * the storage keeps the refresh token (SecureStore or Keychain).
 *
 * adapter: { login(): Promise<Tokens>, refresh(refreshToken): Promise<Tokens>, logout(idToken): Promise<void> }
 * storage: { get(key): Promise<string|null>, set(key, value): Promise<void>, remove(key): Promise<void> }
 * Tokens:  { accessToken, refreshToken, idToken, expiresAt (ms) }
 *
 * @param {object} options
 * @param {object} options.adapter
 * @param {object} options.storage
 * @param {string[]} [options.legacyKeys]  storage keys of the app's old login (e.g. a Sanctum token):
 *   removed on first start, so people sign in once through Keycloak and the old token can't be used again
 * @param {() => number} [options.now]
 * @param {typeof fetch} [options.fetch]
 */
export function createKeycloakSession({ adapter, storage, legacyKeys = [], now = Date.now, fetch: http = fetch }) {
  const KEY = 'deron.keycloak.refreshToken';
  let tokens = null;
  let refreshing = null;
  const listeners = new Set();

  const snapshot = () => ({ signedIn: tokens !== null, user: tokens ? claimsOf(tokens.idToken) : null });
  const emit = () => listeners.forEach((listener) => listener(snapshot()));

  async function keep(next) {
    tokens = next;
    if (next?.refreshToken) await storage.set(KEY, next.refreshToken);
    emit();
    return next;
  }

  async function clear() {
    tokens = null;
    await storage.remove(KEY);
    emit();
  }

  /** One refresh at a time, however many requests need a fresh token. */
  function refresh() {
    refreshing ??= (async () => {
      try {
        return await keep(await adapter.refresh(tokens.refreshToken));
      } catch (err) {
        await clear(); // the Keycloak session is gone: sign in again
        throw err;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  /** A valid access token, refreshed 30 seconds before it expires. */
  async function getAccessToken() {
    if (!tokens) throw new Error('Not signed in');
    if (tokens.expiresAt - 30_000 <= now()) await refresh();
    return tokens.accessToken;
  }

  return {
    /** At app start: drop the old login, then resume the Keycloak session if there is one. */
    async restore() {
      await Promise.all(legacyKeys.map((key) => storage.remove(key)));
      const refreshToken = await storage.get(KEY);
      if (!refreshToken) return snapshot();
      tokens = { refreshToken, accessToken: null, idToken: null, expiresAt: 0 };
      await refresh().catch(() => {});
      return snapshot();
    },

    async login() {
      await keep(await adapter.login());
      return snapshot();
    },

    async logout() {
      const idToken = tokens?.idToken;
      await clear();
      if (idToken) await adapter.logout(idToken);
    },

    getAccessToken,

    /** fetch with the access token; on 401, refreshes once and retries. */
    async authFetch(url, init = {}) {
      const call = async () => http(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${await getAccessToken()}` } });
      const res = await call();
      if (res.status !== 401) return res;
      await refresh();
      return call();
    },

    snapshot,

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The id_token's claims, for display. The token came straight from Keycloak over TLS. */
export function claimsOf(idToken) {
  if (!idToken) return null;
  const payload = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const json = decodeURIComponent([...atob(payload)].map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''));
  return JSON.parse(json);
}

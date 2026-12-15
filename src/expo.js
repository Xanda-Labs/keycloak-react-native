import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { createKeycloakSession } from './core.js';

WebBrowser.maybeCompleteAuthSession();

/**
 * Keycloak for an Expo app: login in the system browser (PKCE, public client),
 * refresh token in SecureStore.
 *
 *   export const keycloak = createExpoKeycloak({
 *     issuer: 'http://localhost:8080/realms/demo', clientId: 'mobile-app', scheme: 'deron-demo',
 *     legacyKeys: ['auth_token'],   // the old login's stored token, removed at first start
 *   });
 *
 * @param {object} options
 * @param {string} options.issuer
 * @param {string} options.clientId   a public client with PKCE (keycloak/add-client.sh <id> mobile <scheme>)
 * @param {string} options.scheme     the app's URL scheme (app.json "scheme")
 * @param {string[]} [options.legacyKeys]
 */
export function createExpoKeycloak({ issuer, clientId, scheme, legacyKeys }) {
  const redirectUri = AuthSession.makeRedirectUri({ scheme, path: 'auth/callback' });
  const scopes = ['openid', 'profile', 'email'];
  let discovery;
  const discover = async () => (discovery ??= await AuthSession.fetchDiscoveryAsync(issuer));

  const toTokens = (r, previousRefreshToken) => ({
    accessToken: r.accessToken,
    refreshToken: r.refreshToken ?? previousRefreshToken,
    idToken: r.idToken,
    expiresAt: ((r.issuedAt ?? Math.floor(Date.now() / 1000)) + (r.expiresIn ?? 60)) * 1000,
  });

  const adapter = {
    async login() {
      const request = new AuthSession.AuthRequest({ clientId, redirectUri, scopes, usePKCE: true });
      const result = await request.promptAsync(await discover());
      if (result.type !== 'success') throw new Error(`Login ${result.type}`);
      return toTokens(await AuthSession.exchangeCodeAsync({
        clientId, redirectUri, code: result.params.code, extraParams: { code_verifier: request.codeVerifier },
      }, await discover()));
    },
    async refresh(refreshToken) {
      return toTokens(await AuthSession.refreshAsync({ clientId, refreshToken }, await discover()), refreshToken);
    },
    async logout(idToken) {
      const { endSessionEndpoint } = await discover();
      const query = new URLSearchParams({ client_id: clientId, id_token_hint: idToken, post_logout_redirect_uri: redirectUri });
      await WebBrowser.openAuthSessionAsync(`${endSessionEndpoint}?${query}`, redirectUri);
    },
  };

  const storage = {
    get: (key) => SecureStore.getItemAsync(key),
    set: (key, value) => SecureStore.setItemAsync(key, value),
    remove: (key) => SecureStore.deleteItemAsync(key),
  };

  return createKeycloakSession({ adapter, storage, legacyKeys });
}

export { KeycloakProvider, useKeycloak } from './react.js';

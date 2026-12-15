import { authorize, logout, refresh } from 'react-native-app-auth';
import * as Keychain from 'react-native-keychain';
import { createKeycloakSession } from './core.js';

/**
 * Keycloak for a React Native app without Expo: login with react-native-app-auth
 * (AppAuth-iOS / AppAuth-Android, PKCE, public client), refresh token in the Keychain/Keystore.
 *
 *   export const keycloak = createBareKeycloak({
 *     issuer: 'https://sso.example.com/realms/demo', clientId: 'mobile-app',
 *     redirectUrl: 'deron-demo://auth/callback', legacyKeys: ['auth_token'],
 *   });
 *
 * @param {object} options
 * @param {string} options.issuer
 * @param {string} options.clientId
 * @param {string} options.redirectUrl   <scheme>://..., registered for the app (Info.plist / build.gradle)
 * @param {string[]} [options.legacyKeys] Keychain services of the old login, removed at first start
 */
export function createBareKeycloak({ issuer, clientId, redirectUrl, legacyKeys }) {
  const config = { issuer, clientId, redirectUrl, scopes: ['openid', 'profile', 'email'], usePKCE: true };

  const toTokens = (r, previousRefreshToken) => ({
    accessToken: r.accessToken,
    refreshToken: r.refreshToken ?? previousRefreshToken,
    idToken: r.idToken,
    expiresAt: new Date(r.accessTokenExpirationDate).getTime(),
  });

  const adapter = {
    login: async () => toTokens(await authorize(config)),
    refresh: async (refreshToken) => toTokens(await refresh(config, { refreshToken }), refreshToken),
    logout: (idToken) => logout(config, { idToken, postLogoutRedirectUrl: redirectUrl }),
  };

  const storage = {
    get: async (service) => (await Keychain.getGenericPassword({ service }))?.password ?? null,
    set: (service, value) => Keychain.setGenericPassword('keycloak', value, { service }),
    remove: (service) => Keychain.resetGenericPassword({ service }),
  };

  return createKeycloakSession({ adapter, storage, legacyKeys });
}

export { KeycloakProvider, useKeycloak } from './react.js';

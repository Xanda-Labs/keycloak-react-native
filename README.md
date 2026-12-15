# @deron/keycloak-react-native

This package moves an Expo or React Native app's logins to Keycloak. The user signs in in the system browser with PKCE, as a public client with no secret in the app. The refresh token is kept in secure storage. Tokens are refreshed before they expire, `authFetch` retries once after a 401, and logout ends the Keycloak session.

The app's API accepts the access token through its server package's bearer check (`keycloak.bearer`, `keycloakBearer`, `bearerUser()`, `requireBearer()`). That check links the token to the same local user as the web login.

## Client

```sh
keycloak/add-client.sh my-mobile mobile my-scheme
```

This creates a public client with PKCE, the `my-scheme://*` and `exp://*` redirects, and the `deron-api` audience. The demo's client is `mobile-app` with the scheme `deron-demo`.

## Expo

```sh
npx expo install expo-auth-session expo-web-browser expo-secure-store expo-crypto
```

```jsx
import { createExpoKeycloak, KeycloakProvider, useKeycloak } from '@deron/keycloak-react-native/expo';

const keycloak = createExpoKeycloak({
  issuer: 'https://sso.example.com/realms/demo',
  clientId: 'mobile-app',
  scheme: 'deron-demo',        // app.json "scheme"
  legacyKeys: ['auth_token'],  // the old login's SecureStore keys, removed at first start
});

export default () => <KeycloakProvider session={keycloak}><Home /></KeycloakProvider>;

function Home() {
  const { ready, signedIn, user, login, logout, authFetch } = useKeycloak();
  // login() opens Keycloak; authFetch('https://api.example.com/api/me') sends the token
}
```

## React Native without Expo

```sh
npm install react-native-app-auth react-native-keychain
```

Register the redirect scheme as [react-native-app-auth](https://github.com/FormidableLabs/react-native-app-auth) describes (Info.plist, `build.gradle`).

```js
import { createBareKeycloak } from '@deron/keycloak-react-native/bare';
const keycloak = createBareKeycloak({ issuer, clientId: 'mobile-app', redirectUrl: 'deron-demo://auth/callback', legacyKeys: ['auth_token'] });
```

The same `KeycloakProvider` and `useKeycloak` work, imported from `/bare`.

## Moving users from the app's old login

- **Passwords:** import the backend's users with its package's `import-users`. People sign in once through Keycloak with the password they already had.
- **Old tokens:** `legacyKeys` deletes the old token on the device. To stop old tokens on the server too, remove the old token routes, or revoke the tokens (for example, truncate Sanctum's `personal_access_tokens`).

## Example and tests

```sh
npm test                                   # the token lifecycle (core), with fake adapters
cd example-expo && npm install
EXPO_PUBLIC_KC_PORT=8080 npx expo start --ios   # needs the Node example running for "Call the API"
```

The iOS simulator reaches Keycloak at `localhost`. An Android emulator or a phone uses a different address (`10.0.2.2` or the LAN IP), and then the token issuer no longer matches. Run Keycloak with `KC_HOSTNAME` set to that address, and set `EXPO_PUBLIC_HOST` to match.

There's no example app for React Native without Expo; `/bare` is a thin adapter over the same tested core.

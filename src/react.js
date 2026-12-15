import { createContext, createElement, useContext, useEffect, useState } from 'react';

const KeycloakContext = createContext(null);

/**
 * <KeycloakProvider session={keycloak}> around the app. Restores the Keycloak session at
 * start (and removes the old login's stored token, see legacyKeys).
 */
export function KeycloakProvider({ session, children }) {
  const [state, setState] = useState({ ...session.snapshot(), ready: false });

  useEffect(() => {
    const unsubscribe = session.subscribe((snapshot) => setState({ ...snapshot, ready: true }));
    session.restore().then((snapshot) => setState({ ...snapshot, ready: true }));
    return unsubscribe;
  }, [session]);

  return createElement(KeycloakContext.Provider, { value: { ...state, session } }, children);
}

/**
 * { ready, signedIn, user, login, logout, authFetch, getAccessToken }
 * user holds the id_token claims (sub, name, email, ...).
 */
export function useKeycloak() {
  const value = useContext(KeycloakContext);
  if (!value) throw new Error('useKeycloak() needs a <KeycloakProvider> above it');
  const { session, ...state } = value;
  return {
    ...state,
    login: session.login,
    logout: session.logout,
    authFetch: session.authFetch,
    getAccessToken: session.getAccessToken,
  };
}

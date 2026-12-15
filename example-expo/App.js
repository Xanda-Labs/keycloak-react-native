import { createExpoKeycloak, KeycloakProvider, useKeycloak } from '@deron/keycloak-react-native/expo';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Button, ScrollView, StyleSheet, Text, View } from 'react-native';

// The iOS simulator and the web reach this machine as localhost; an Android emulator or a
// phone needs EXPO_PUBLIC_HOST (10.0.2.2 or the LAN IP, and Keycloak's KC_HOSTNAME to match).
const HOST = process.env.EXPO_PUBLIC_HOST ?? 'localhost';
const KC_PORT = process.env.EXPO_PUBLIC_KC_PORT ?? '8080';
const API = process.env.EXPO_PUBLIC_API ?? `http://${HOST}:8003/api/me`; // the Node example

const keycloak = createExpoKeycloak({
  issuer: `http://${HOST}:${KC_PORT}/realms/demo`,
  clientId: 'mobile-app',
  scheme: 'deron-demo',
  legacyKeys: ['auth_token'], // what the app's old login stored; removed at first start
});

export default function App() {
  return (
    <KeycloakProvider session={keycloak}>
      <Home />
      <StatusBar style="auto" />
    </KeycloakProvider>
  );
}

function Home() {
  const { ready, signedIn, user, login, logout, authFetch } = useKeycloak();
  const [me, setMe] = useState(null);
  const [error, setError] = useState(null);
  const run = (action) => async () => {
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e.message);
    }
  };

  if (!ready) return <View style={styles.container}><Text>Loading…</Text></View>;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Keycloak Expo example</Text>
      {signedIn ? (
        <>
          <Text>Signed in as {user?.name} ({user?.email})</Text>
          <Button title="Call the API (/api/me)" onPress={run(async () => setMe(await (await authFetch(API)).json()))} />
          {me && <Text selectable style={styles.json}>{JSON.stringify(me, null, 2)}</Text>}
          <Button title="Log out" onPress={run(async () => { setMe(null); await logout(); })} />
        </>
      ) : (
        <Button title="Sign in with Keycloak" onPress={run(login)} />
      )}
      {error && <Text style={styles.error}>{error}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: '#fff' },
  title: { fontSize: 20, fontWeight: '600' },
  json: { fontFamily: 'Courier', fontSize: 12 },
  error: { color: '#b00020' },
});

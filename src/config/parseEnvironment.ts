export function parseEnvironment(values: Record<string, unknown>) {
  const name = values['VITE_APP_ENV'];
  if (name !== 'dev' && name !== 'qa' && name !== 'demo') {
    throw new Error('VITE_APP_ENV must be dev, qa, or demo.');
  }
  const emulatorFlag = values['VITE_FIREBASE_USE_EMULATORS'];
  if (emulatorFlag !== 'true' && emulatorFlag !== 'false') {
    throw new Error('VITE_FIREBASE_USE_EMULATORS must be true or false.');
  }
  const useEmulators = emulatorFlag === 'true';
  if ((name === 'demo') === useEmulators) {
    throw new Error('DEV/QA must use emulators; hosted DEMO must use cloud services.');
  }
  const required = (key: string): string => {
    const value = values[key];
    if (typeof value !== 'string' || !value.trim()) throw new Error(`Missing public configuration: ${key}.`);
    return value.trim();
  };
  const projectId = required('VITE_FIREBASE_PROJECT_ID');
  if (useEmulators !== projectId.startsWith('demo-')) {
    throw new Error('Emulators require a demo- project; hosted DEMO requires a real project.');
  }
  let emulators: { authUrl: string; firestoreHost: string; firestorePort: number } | null = null;
  if (useEmulators) {
    const authUrl = new URL(required('VITE_FIREBASE_AUTH_EMULATOR_URL'));
    const firestoreHost = required('VITE_FIRESTORE_EMULATOR_HOST');
    const firestorePort = Number(required('VITE_FIRESTORE_EMULATOR_PORT'));
    const loopback = (host: string) => host === '127.0.0.1' || host === 'localhost';
    if (authUrl.protocol !== 'http:' || !loopback(authUrl.hostname) || !authUrl.port
      || authUrl.username || authUrl.password || authUrl.pathname !== '/' || authUrl.search || authUrl.hash
      || !loopback(firestoreHost) || !Number.isInteger(firestorePort) || firestorePort < 1 || firestorePort > 65535) {
      throw new Error('Firebase emulators must use valid loopback endpoints.');
    }
    emulators = { authUrl: authUrl.origin, firestoreHost, firestorePort };
  }
  return Object.freeze({
    name, useEmulators, emulators,
    firebase: Object.freeze({ projectId, apiKey: required('VITE_FIREBASE_API_KEY'),
      authDomain: required('VITE_FIREBASE_AUTH_DOMAIN'), appId: required('VITE_FIREBASE_APP_ID') }),
  });
}

import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, initializeFirestore, memoryLocalCache } from 'firebase/firestore';
import { environment } from './environment';

if (!environment.useEmulators && location.protocol !== 'https:'
  && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  throw new Error('Hosted application access requires HTTPS.');
}

export const firebaseApp = initializeApp(environment.firebase, `ems-${environment.name}`);
export const auth = getAuth(firebaseApp);
// Employee documents are never persisted to disk in the browser.
export const db = initializeFirestore(firebaseApp, { localCache: memoryLocalCache() });

// Connect before any Auth or Firestore operation; no fallback to cloud services.
if (environment.emulators) {
  connectAuthEmulator(auth, environment.emulators.authUrl);
  connectFirestoreEmulator(db, environment.emulators.firestoreHost, environment.emulators.firestorePort);
}

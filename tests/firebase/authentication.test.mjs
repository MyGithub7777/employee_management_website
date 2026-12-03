import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInWithEmailAndPassword, signOut, createUserWithEmailAndPassword, inMemoryPersistence, setPersistence } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, getDocFromServer, terminate } from 'firebase/firestore';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { setDoc, serverTimestamp } from 'firebase/firestore';

test('Auth emulator signs in, rejects wrong passwords, and enforces separate Firestore administrator authorization', async () => {
  assert.ok(process.env.FIREBASE_AUTH_EMULATOR_HOST?.startsWith('127.0.0.1:'));
  const projectId = 'demo-ems-qa';
  const app = initializeApp({ projectId, apiKey: 'emulator-only-key' }, 'auth-integration-test');
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true });
  await setPersistence(auth, inMemoryPersistence);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  let env;
  try {
    const email = `fixture-${crypto.randomUUID()}@example.com`;
    const password = crypto.randomUUID();
    const { user } = await createUserWithEmailAndPassword(auth, email, password);
    await assert.rejects(getDocFromServer(doc(db, 'employees', 'EMP0001')));
    env = await initializeTestEnvironment({ projectId });
    await env.withSecurityRulesDisabled((context) => setDoc(doc(context.firestore(), 'users', user.uid), {
      uid: user.uid, email, displayName: 'Fictional Administrator', role: 'admin', isActive: true, createdAt: serverTimestamp(),
    }));
    await signOut(auth);
    await assert.rejects(signInWithEmailAndPassword(auth, email, 'incorrect-password'));
    await signInWithEmailAndPassword(auth, email, password);
    assert.equal(auth.currentUser.uid, user.uid);
    const profile = await getDocFromServer(doc(db, 'users', user.uid));
    assert.equal(profile.data().role, 'admin');
    await getDocFromServer(doc(db, 'employees', 'EMP0001'));
    await signOut(auth);
    assert.equal(auth.currentUser, null);
    await assert.rejects(getDocFromServer(doc(db, 'employees', 'EMP0001')));
  } finally { await env?.cleanup(); await terminate(db); await deleteApp(app); }
});

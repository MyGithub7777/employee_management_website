import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, collection, serverTimestamp, updateDoc } from 'firebase/firestore';
import { parseEnvironment } from '../../src/config/parseEnvironment.ts';
import { resetDemoData } from '../../src/services/demoReset.ts';
import { createEmployeeInDatabase } from '../../src/services/employeeRegistration.ts';

let env, client, user, target;
const fixture = JSON.parse(readFileSync('data/employees.json', 'utf8'));
before(async () => {
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
  if (!authHost?.startsWith('127.0.0.1:') || !firestoreHost?.startsWith('127.0.0.1:')) throw Error('QA emulators required.');
  target = parseEnvironment({ VITE_APP_ENV: 'qa', VITE_FIREBASE_USE_EMULATORS: 'true', VITE_FIREBASE_PROJECT_ID: 'demo-ems-qa',
    VITE_FIREBASE_API_KEY: 'emulator-only-key', VITE_FIREBASE_AUTH_DOMAIN: 'demo-ems-qa.firebaseapp.com', VITE_FIREBASE_APP_ID: 'qa',
    VITE_FIREBASE_AUTH_EMULATOR_URL: `http://${authHost}`, VITE_FIRESTORE_EMULATOR_HOST: '127.0.0.1', VITE_FIRESTORE_EMULATOR_PORT: firestoreHost.split(':')[1] });
  env = await initializeTestEnvironment({ projectId: 'demo-ems-qa', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  const credentials = { email: `reset-${crypto.randomUUID()}@example.com`, password: crypto.randomUUID() };
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' };
  const created = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/projects/demo-ems-qa/accounts`, { method: 'POST', headers, body: JSON.stringify({ ...credentials, returnSecureToken: true }) });
  assert.equal(created.status, 200);
  const uid = (await created.json()).localId;
  const login = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=emulator-only-key`, { method: 'POST', headers, body: JSON.stringify({ ...credentials, returnSecureToken: true }) });
  assert.equal(login.status, 200); const { idToken } = await login.json();
  user = { uid, getIdToken: async () => idToken };
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), 'users', user.uid), { uid: user.uid, email: 'admin@example.com', displayName: 'Reset Admin', role: 'admin', isActive: true, createdAt: serverTimestamp() }));
  client = env.authenticatedContext(user.uid).firestore();
});
const count = async name => (await getDocs(collection(client, name))).size;
test('reset restores exact 50-record fixture and reservations, retains account, and next ID is EMP0051', async () => {
  const profile = (await getDoc(doc(client, 'users', user.uid))).data();
  const summary = await resetDemoData(target, user);
  assert.deepEqual(summary, { removed: 0, restored: 50, emailReservations: 50, lastEmployeeNumber: 50 });
  assert.equal(await count('employees'), 50); assert.equal(await count('employeeEmails'), 50);
  const first = (await getDoc(doc(client, 'employees', 'EMP0001'))).data();
  const { createdAt, updatedAt, ...business } = first;
  assert.deepEqual(business, fixture[0]); assert.ok(createdAt.isEqual(updatedAt));
  assert.deepEqual((await getDoc(doc(client, 'users', user.uid))).data(), profile);
  const { employeeId, profilePhotoPath, ...values } = fixture[0];
  assert.equal(await createEmployeeInDatabase(client, { ...values, salary: String(values.salary), email: 'next@example.com' }), 'EMP0051');
  // The same authentication token remains usable after reset.
  assert.equal((await resetDemoData(target, user)).removed, 51);
  assert.equal(await count('employees'), 50); assert.equal(await count('employeeEmails'), 50);
});
test('reset removes modified records, extras and orphan reservations without affecting unrelated documents', async () => {
  await resetDemoData(target, user);
  await updateDoc(doc(client, 'employees', 'EMP0001'), { salary: 70000, updatedAt: serverTimestamp() });
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'employeeEmails', 'orphan@example.com'), { employeeId: 'EMP9999' });
    await setDoc(doc(context.firestore(), 'unrelated', 'keep'), { value: 'preserved' });
    await setDoc(doc(context.firestore(), 'counters', 'unrelated'), { value: 'preserved' });
  });
  await resetDemoData(target, user);
  assert.equal((await getDoc(doc(client, 'employees', 'EMP0001'))).data().salary, fixture[0].salary);
  assert.equal(await count('employeeEmails'), 50);
  await env.withSecurityRulesDisabled(async context => assert.equal((await getDoc(doc(context.firestore(), 'unrelated', 'keep'))).data().value, 'preserved'));
  await env.withSecurityRulesDisabled(async context => assert.equal((await getDoc(doc(context.firestore(), 'counters', 'unrelated'))).data().value, 'preserved'));
});
test('inactive or mismatched users cannot reset existing data', async () => {
  await resetDemoData(target, user);
  await env.withSecurityRulesDisabled(context => updateDoc(doc(context.firestore(), 'users', user.uid), { isActive: false }));
  await assert.rejects(resetDemoData(target, user), /Access denied/);
  await assert.rejects(resetDemoData(target, { ...user, uid: 'someone-else' }), /Access denied/);
  await env.withSecurityRulesDisabled(async context => assert.equal((await getDocs(collection(context.firestore(), 'employees'))).size, 50));
});
test('failed commit preserves data and a later retry recovers', async () => {
  await resetDemoData(target, user);
  await updateDoc(doc(client, 'employees', 'EMP0001'), { salary: 70000, updatedAt: serverTimestamp() });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (url, options) => String(url).endsWith(':commit') ? Promise.resolve(new Response('{}', { status: 503 })) : originalFetch(url, options);
  try { await assert.rejects(resetDemoData(target, user), /could not be confirmed/); }
  finally { globalThis.fetch = originalFetch; }
  assert.equal((await getDoc(doc(client, 'employees', 'EMP0001'))).data().salary, 70000);
  await resetDemoData(target, user);
  assert.equal((await getDoc(doc(client, 'employees', 'EMP0001'))).data().salary, fixture[0].salary);
});

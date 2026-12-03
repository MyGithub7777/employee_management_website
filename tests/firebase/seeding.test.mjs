import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDocs, getDoc, updateDoc, setDoc, writeBatch, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore';
import { seedEmployees } from '../../scripts/seedEmployees.ts';

const projectId = 'demo-ems-qa';
let env;
let credentials;
let uid;
let client;
const fixture = JSON.parse(readFileSync('data/employees.json', 'utf8'));
before(async () => {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST?.startsWith('127.0.0.1:')) throw new Error('QA emulators are required.');
  env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  credentials = { email: `seed-${crypto.randomUUID()}@example.com`, password: crypto.randomUUID() };
  const result = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts`, {
    method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...credentials, returnSecureToken: true }),
  });
  assert.equal(result.status, 200);
  uid = (await result.json()).localId;
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled((context) => setDoc(doc(context.firestore(), 'users', uid), {
    uid, email: credentials.email, displayName: 'Seed Administrator', role: 'admin', isActive: true, createdAt: serverTimestamp(),
  }));
  client = env.authenticatedContext(uid).firestore();
});
const count = async (name) => (await getDocs(collection(client, name))).size;
test('unauthorized credentials and inactive administrators cannot seed; dry-run makes no writes', async () => {
  await assert.rejects(seedEmployees(projectId, { ...credentials, password: 'incorrect' }));
  await env.withSecurityRulesDisabled((context) => updateDoc(doc(context.firestore(), 'users', uid), { isActive: false }));
  await assert.rejects(seedEmployees(projectId, credentials), /active, authorized/);
  await env.withSecurityRulesDisabled((context) => updateDoc(doc(context.firestore(), 'users', uid), { isActive: true }));
  const result = await seedEmployees(projectId, credentials, true);
  assert.equal(result.wouldCreate, 50);
  assert.equal(await count('employees'), 0);
  assert.equal(await count('employeeEmails'), 0);
  assert.equal((await getDoc(doc(client, 'counters', 'employeeCounter'))).exists(), false);
});
test('initialization creates 50 employees, 50 reservations and counter 50; repeat is unchanged', async () => {
  assert.equal((await seedEmployees(projectId, credentials)).created, 50);
  const employees = await getDocs(collection(client, 'employees'));
  assert.equal(employees.size, 50);
  assert.equal(employees.docs.filter((d) => d.data().status === 'Active').length, 42);
  for (const record of employees.docs) {
    assert.equal(Object.keys(record.data()).length, 18);
    assert.ok(record.data().createdAt instanceof Timestamp);
    assert.ok(record.data().updatedAt instanceof Timestamp);
  }
  assert.equal(await count('employeeEmails'), 50);
  assert.equal((await getDoc(doc(client, 'counters', 'employeeCounter'))).data().lastEmployeeNumber, 50);
  const before = employees.docs.map((d) => d.data());
  assert.equal((await seedEmployees(projectId, credentials)).unchanged, 50);
  assert.deepEqual((await getDocs(collection(client, 'employees'))).docs.map((d) => d.data()), before);
});
test('modified employee data is never overwritten', async () => {
  await seedEmployees(projectId, credentials);
  await updateDoc(doc(client, 'employees', 'EMP0001'), { address: 'Modified fictional address', updatedAt: serverTimestamp() });
  await assert.rejects(seedEmployees(projectId, credentials), /No data was overwritten/);
  assert.equal((await getDoc(doc(client, 'employees', 'EMP0001'))).data().address, 'Modified fictional address');
});
test('deleted employee and reservation do not reappear on rerun', async () => {
  await seedEmployees(projectId, credentials);
  const batch = writeBatch(client);
  batch.delete(doc(client, 'employees', 'EMP0001'));
  batch.delete(doc(client, 'employeeEmails', fixture[0].email));
  await batch.commit();
  await assert.rejects(seedEmployees(projectId, credentials), /No data was overwritten/);
  assert.equal(await count('employees'), 49);
  assert.equal(await count('employeeEmails'), 49);
  assert.equal((await getDoc(doc(client, 'counters', 'employeeCounter'))).data().lastEmployeeNumber, 50);
});
test('next ordinary client transaction creates EMP0051 under deployed security rules', async () => {
  await seedEmployees(projectId, credentials);
  await runTransaction(client, async (transaction) => {
    const counter = doc(client, 'counters', 'employeeCounter');
    const email = 'next.fictional@example.com';
    const reservation = doc(client, 'employeeEmails', email);
    const existingCounter = await transaction.get(counter);
    await transaction.get(reservation);
    const number = existingCounter.data().lastEmployeeNumber + 1;
    const employeeId = `EMP${String(number).padStart(4, '0')}`;
    transaction.set(doc(client, 'employees', employeeId), { ...fixture[0], employeeId, email,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    transaction.set(reservation, { normalizedEmail: email, employeeId, createdAt: serverTimestamp() });
    transaction.update(counter, { lastEmployeeNumber: number, updatedAt: serverTimestamp() });
  });
  assert.equal((await getDoc(doc(client, 'employees', 'EMP0051'))).exists(), true);
  await assert.rejects(seedEmployees(projectId, credentials), /No data was overwritten/);
});
test('concurrent initializers cannot duplicate or partially overwrite the dataset', async () => {
  const results = await Promise.allSettled([seedEmployees(projectId, credentials), seedEmployees(projectId, credentials)]);
  assert.equal(results.filter((r) => r.status === 'fulfilled' && r.value.created === 50).length, 1);
  assert.equal(await count('employees'), 50);
  assert.equal(await count('employeeEmails'), 50);
  assert.equal((await getDoc(doc(client, 'counters', 'employeeCounter'))).data().lastEmployeeNumber, 50);
});

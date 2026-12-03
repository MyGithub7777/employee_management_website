import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, collection, updateDoc, deleteDoc, writeBatch, serverTimestamp, Timestamp, runTransaction } from 'firebase/firestore';

const projectId = 'demo-ems-qa';
let env;
let db;
const oldTime = Timestamp.fromMillis(1700000000000);
function employee(id = 'EMP0051', email = 'fictional.employee@example.com') {
  return { employeeId: id, firstName: 'Fictional', lastName: 'Employee', email, mobile: '0000000001',
    gender: 'Other', dateOfBirth: '1998-05-15', department: 'IT', designation: 'QA Engineer',
    joiningDate: '2023-06-01', employmentType: 'Full-time', salary: 45000, skills: ['Testing', 'TypeScript'],
    address: '', status: 'Active', profilePhotoPath: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
}
function createBatch(client, data = employee(), { reservation = true, counter = true } = {}) {
  const batch = writeBatch(client);
  batch.set(doc(client, 'employees', data.employeeId), data);
  if (reservation) batch.set(doc(client, 'employeeEmails', data.email.toLowerCase()), {
    employeeId: data.employeeId, normalizedEmail: data.email.toLowerCase(), createdAt: serverTimestamp() });
  if (counter) batch.update(doc(client, 'counters', 'employeeCounter'), { lastEmployeeNumber: 51, updatedAt: serverTimestamp() });
  return batch.commit();
}
before(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST?.startsWith('127.0.0.1:')) throw new Error('Tests require loopback emulators.');
  env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const seed = context.firestore();
    for (const [uid, role, isActive] of [['admin', 'admin', true], ['inactive', 'admin', false], ['viewer', 'viewer', true]]) {
      await setDoc(doc(seed, 'users', uid), { uid, email: `${uid}@example.com`, displayName: uid, role, isActive, createdAt: oldTime });
    }
    await setDoc(doc(seed, 'counters', 'employeeCounter'), { lastEmployeeNumber: 50, updatedAt: oldTime });
    const existing = { ...employee('EMP0001', 'existing@example.com'), createdAt: oldTime, updatedAt: oldTime };
    await setDoc(doc(seed, 'employees', 'EMP0001'), existing);
    await setDoc(doc(seed, 'employeeEmails', existing.email), { employeeId: 'EMP0001', normalizedEmail: existing.email, createdAt: oldTime });
  });
  db = env.authenticatedContext('admin').firestore();
});
test('anonymous reads/writes and all unauthorized employee access are denied', async () => {
  for (const client of [env.unauthenticatedContext().firestore(), env.authenticatedContext('viewer').firestore(),
    env.authenticatedContext('inactive').firestore(), env.authenticatedContext('unprovisioned').firestore()]) {
    await assertFails(getDoc(doc(client, 'employees', 'EMP0001')));
    await assertFails(getDocs(collection(client, 'employees')));
    await assertFails(createBatch(client));
    await assertFails(updateDoc(doc(client, 'employees', 'EMP0001'), { address: 'Changed', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(client, 'employees', 'EMP0001')));
  }
});
test('active admin can read employees and own authorization, but cannot list other users or self-promote', async () => {
  await assertSucceeds(getDocs(collection(db, 'employees')));
  await assertSucceeds(getDoc(doc(db, 'users', 'admin')));
  await assertFails(getDoc(doc(db, 'users', 'viewer')));
  await assertFails(getDocs(collection(db, 'users')));
  await assertFails(updateDoc(doc(db, 'users', 'admin'), { isActive: false }));
  await assertFails(updateDoc(doc(db, 'users', 'admin'), { role: 'owner' }));
  await assertFails(setDoc(doc(db, 'users', 'new-admin'), { role: 'admin', isActive: true }));
});
test('valid atomic employee creation permits all three documents', async () => {
  await assertSucceeds(createBatch(db));
  assert.equal((await getDoc(doc(db, 'counters', 'employeeCounter'))).data().lastEmployeeNumber, 51);
  assert.equal((await getDoc(doc(db, 'employeeEmails', 'fictional.employee@example.com'))).data().employeeId, 'EMP0051');
});
test('partial creation and arbitrary counter changes are denied atomically', async () => {
  await assertFails(createBatch(db, employee(), { counter: false }));
  await assertFails(createBatch(db, employee(), { reservation: false }));
  await assertFails(updateDoc(doc(db, 'counters', 'employeeCounter'), { lastEmployeeNumber: 51, updatedAt: serverTimestamp() }));
  await assertFails(deleteDoc(doc(db, 'counters', 'employeeCounter')));
  assert.equal((await getDoc(doc(db, 'employees', 'EMP0051'))).exists(), false);
});
test('duplicate case-insensitive emails, skipped IDs, and malformed schemas are denied', async () => {
  await assertFails(createBatch(db, employee('EMP0051', 'EXISTING@example.com')));
  await assertFails(createBatch(db, employee('EMP0099')));
  for (const change of [{ salary: '45000' }, { salary: 0 }, { salary: 1.234 }, { salary: 1000001 },
    { firstName: '<script>alert(1)</script>' }, { firstName: ' A' }, { mobile: '123' }, { email: 'invalid' },
    { joiningDate: '2023-02-30' }, { designation: 'HR Manager' }, { skills: [42] }, { status: 'Unknown' },
    { profilePhotoPath: 42 }, { password: 'forbidden' }, { updatedAt: oldTime }, { createdAt: oldTime }]) {
    await assertFails(createBatch(db, { ...employee(), ...change }));
  }
  const incomplete = employee(); delete incomplete.address;
  await assertFails(createBatch(db, incomplete));
});
test('employee ID and creation timestamp cannot change', async () => {
  await assertFails(updateDoc(doc(db, 'employees', 'EMP0001'), { employeeId: 'EMP0002', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'employees', 'EMP0001'), { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(db, 'employees', 'EMP0001'), { address: 'Fictional address', updatedAt: serverTimestamp() }));
});
test('email change requires old reservation deletion and new reservation creation', async () => {
  await assertFails(updateDoc(doc(db, 'employees', 'EMP0001'), { email: 'changed@example.com', updatedAt: serverTimestamp() }));
  const batch = writeBatch(db);
  batch.update(doc(db, 'employees', 'EMP0001'), { email: 'Changed@example.com', updatedAt: serverTimestamp() });
  batch.delete(doc(db, 'employeeEmails', 'existing@example.com'));
  batch.set(doc(db, 'employeeEmails', 'changed@example.com'), { employeeId: 'EMP0001', normalizedEmail: 'changed@example.com', createdAt: serverTimestamp() });
  await assertSucceeds(batch.commit());
  assert.equal((await getDoc(doc(db, 'employeeEmails', 'existing@example.com'))).exists(), false);
});
test('deletion requires removal of its reservation and cannot reset the counter', async () => {
  await assertFails(deleteDoc(doc(db, 'employees', 'EMP0001')));
  await assertFails(deleteDoc(doc(db, 'employeeEmails', 'existing@example.com')));
  await assertFails(setDoc(doc(db, 'employeeEmails', 'orphan@example.com'), { normalizedEmail: 'orphan@example.com', employeeId: 'EMP0001', createdAt: serverTimestamp() }));
  const batch = writeBatch(db);
  batch.delete(doc(db, 'employees', 'EMP0001'));
  batch.delete(doc(db, 'employeeEmails', 'existing@example.com'));
  await assertSucceeds(batch.commit());
  assert.equal((await getDoc(doc(db, 'counters', 'employeeCounter'))).data().lastEmployeeNumber, 50);
});
test('revoking an active administrator immediately denies subsequent data access', async () => {
  await assertSucceeds(getDoc(doc(db, 'employees', 'EMP0001')));
  await env.withSecurityRulesDisabled((context) => updateDoc(doc(context.firestore(), 'users', 'admin'), { isActive: false }));
  await assertFails(getDoc(doc(db, 'employees', 'EMP0001')));
});
test('concurrent transactions reserve an email exactly once', async () => {
  const create = () => runTransaction(db, async (transaction) => {
    const counterRef = doc(db, 'counters', 'employeeCounter');
    const reservationRef = doc(db, 'employeeEmails', 'race@example.com');
    const counter = await transaction.get(counterRef);
    const reservation = await transaction.get(reservationRef);
    if (reservation.exists()) throw new Error('Duplicate email');
    const number = counter.data().lastEmployeeNumber + 1;
    const id = `EMP${String(number).padStart(4, '0')}`;
    transaction.set(doc(db, 'employees', id), employee(id, 'race@example.com'));
    transaction.set(reservationRef, { normalizedEmail: 'race@example.com', employeeId: id, createdAt: serverTimestamp() });
    transaction.update(counterRef, { lastEmployeeNumber: number, updatedAt: serverTimestamp() });
  });
  const results = await Promise.allSettled([create(), create()]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
});

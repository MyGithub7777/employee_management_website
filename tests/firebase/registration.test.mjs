import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, collection, writeBatch, serverTimestamp } from 'firebase/firestore';
import { createEmployeeInDatabase } from '../../src/services/employeeRegistration.ts';

let env;
let client;
const valid = { firstName: ' Fictional ', lastName: ' Employee ', email: 'fictional@example.com', mobile: '0000000051',
  gender: 'Other', dateOfBirth: '1998-05-15', department: 'IT', designation: 'QA Engineer', joiningDate: '2023-06-01',
  employmentType: 'Full-time', salary: '45000.50', skills: ['Testing', 'TypeScript'], address: '', status: 'Active' };
before(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST?.startsWith('127.0.0.1:')) throw new Error('QA emulators required.');
  env = await initializeTestEnvironment({ projectId: 'demo-ems-qa', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users', 'admin'), { uid: 'admin', email: 'admin@example.com', displayName: 'Administrator', role: 'admin', isActive: true, createdAt: serverTimestamp() });
    await setDoc(doc(db, 'users', 'inactive'), { uid: 'inactive', email: 'inactive@example.com', displayName: 'Inactive', role: 'admin', isActive: false, createdAt: serverTimestamp() });
  });
  client = env.authenticatedContext('admin').firestore();
});
const count = async () => (await getDocs(collection(client, 'employees'))).size;
const initializeCounter = () => env.withSecurityRulesDisabled((context) => setDoc(doc(context.firestore(), 'counters', 'employeeCounter'), { lastEmployeeNumber: 50, updatedAt: serverTimestamp() }));
test('first registration atomically initializes EMP0001, normalized email and counter', async () => {
  const id = await createEmployeeInDatabase(client, { ...valid, email: ' FICTIONAL@example.com ' });
  assert.equal(id, 'EMP0001');
  const employee = (await getDoc(doc(client, 'employees', id))).data();
  assert.equal(employee.email, 'fictional@example.com'); assert.equal(employee.firstName, 'Fictional');
  assert.equal(employee.mobile, '0000000051'); assert.equal(employee.salary, 45000.5); assert.equal(employee.profilePhotoPath, null);
  assert.equal(Object.keys(employee).length, 18);
  assert.equal(typeof employee.createdAt.toMillis(), 'number');
  assert.equal(employee.createdAt.toMillis(), employee.updatedAt.toMillis());
  assert.equal((await getDoc(doc(client, 'employeeEmails', 'fictional@example.com'))).data().employeeId, id);
  assert.equal((await getDoc(doc(client, 'counters', 'employeeCounter'))).data().lastEmployeeNumber, 1);
});
test('seeded counter continues at EMP0051 and optional fields may be empty', async () => {
  await initializeCounter();
  assert.equal(await createEmployeeInDatabase(client, { ...valid, skills: [], address: '' }), 'EMP0051');
  const data = (await getDoc(doc(client, 'employees', 'EMP0051'))).data();
  assert.deepEqual(data.skills, []); assert.equal(data.address, '');
});
test('duplicate emails including concurrent case variations create exactly one record', async () => {
  await initializeCounter();
  const results = await Promise.allSettled([createEmployeeInDatabase(client, valid),
    createEmployeeInDatabase(client, { ...valid, email: 'FICTIONAL@EXAMPLE.COM' })]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  const failure = results.find((r) => r.status === 'rejected');
  assert.equal(failure.reason.code, 'duplicate-email');
  assert.equal(await count(), 1);
  assert.equal((await getDoc(doc(client, 'counters', 'employeeCounter'))).data().lastEmployeeNumber, 51);
});
test('concurrent different employees get distinct sequential IDs', async () => {
  await initializeCounter();
  const ids = await Promise.all([createEmployeeInDatabase(client, valid), createEmployeeInDatabase(client, { ...valid, email: 'another@example.com' })]);
  assert.deepEqual(ids.sort(), ['EMP0051', 'EMP0052']); assert.equal(await count(), 2);
});
test('invalid input and unauthorized users leave no employee/reservation/counter writes', async () => {
  await assert.rejects(createEmployeeInDatabase(client, { ...valid, salary: '0' }), (error) => error.code === 'validation');
  await assert.rejects(createEmployeeInDatabase(env.unauthenticatedContext().firestore(), valid));
  await assert.rejects(createEmployeeInDatabase(env.authenticatedContext('inactive').firestore(), valid));
  assert.equal(await count(), 0);
  assert.equal((await getDocs(collection(client, 'employeeEmails'))).size, 0);
  assert.equal((await getDoc(doc(client, 'counters', 'employeeCounter'))).exists(), false);
});
test('counter cannot initialize alone, skip a number, or reset after a deleted employee', async () => {
  await assertFails(setDoc(doc(client, 'counters', 'employeeCounter'), { lastEmployeeNumber: 1, updatedAt: serverTimestamp() }));
  await createEmployeeInDatabase(client, valid);
  const deletion = writeBatch(client);
  deletion.delete(doc(client, 'employees', 'EMP0001')); deletion.delete(doc(client, 'employeeEmails', valid.email)); await deletion.commit();
  assert.equal(await createEmployeeInDatabase(client, { ...valid, email: 'next@example.com' }), 'EMP0002');
});

import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, collection, serverTimestamp, updateDoc } from 'firebase/firestore';
import { createEmployeeInDatabase } from '../../src/services/employeeRegistration.ts';
import { deleteEmployeesInDatabase } from '../../src/services/employeeDeletion.ts';

let env, client, records;
const values = { firstName: 'Fictional', lastName: 'Employee', email: 'fictional@example.com', mobile: '0000000051',
  gender: 'Other', dateOfBirth: '1998-05-15', department: 'IT', designation: 'QA Engineer', joiningDate: '2023-06-01',
  employmentType: 'Full-time', salary: '45000.50', skills: [], address: '', status: 'Active' };
before(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST?.startsWith('127.0.0.1:')) throw Error('QA emulator required.');
  env = await initializeTestEnvironment({ projectId: 'demo-ems-qa', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), 'users', 'admin'), {
    uid: 'admin', email: 'admin@example.com', displayName: 'Administrator', role: 'admin', isActive: true, createdAt: serverTimestamp(),
  }));
  client = env.authenticatedContext('admin').firestore();
  records = [];
  for (let i = 0; i < 11; i++) {
    const id = await createEmployeeInDatabase(client, { ...values, email: `fictional${i}@example.com` });
    records.push((await getDoc(doc(client, 'employees', id))).data());
  }
});
const count = async name => (await getDocs(collection(client, name))).size;
test('fifty-record page deletion remains atomic under the security rules', async () => {
  await env.withSecurityRulesDisabled(async context => {
    const database = context.firestore();
    for (let number = 12; number <= 50; number++) {
      const employeeId = `EMP${String(number).padStart(4, '0')}`;
      const email = `page${number}@example.com`;
      await setDoc(doc(database, 'employees', employeeId), { ...records[0], employeeId, email, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      await setDoc(doc(database, 'employeeEmails', email), { normalizedEmail: email, employeeId, createdAt: serverTimestamp() });
    }
    await updateDoc(doc(database, 'counters', 'employeeCounter'), { lastEmployeeNumber: 50 });
  });
  const selected = (await getDocs(collection(client, 'employees'))).docs.map(record => record.data());
  await deleteEmployeesInDatabase(client, selected);
  assert.equal(await count('employees'), 0); assert.equal(await count('employeeEmails'), 0);
  assert.equal((await getDoc(doc(client, 'counters', 'employeeCounter'))).data().lastEmployeeNumber, 50);
});
test('individual deletion removes employee and reservation, preserves others, and never reuses ID', async () => {
  await deleteEmployeesInDatabase(client, [records[10]]);
  assert.equal((await getDoc(doc(client, 'employees', records[10].employeeId))).exists(), false);
  assert.equal((await getDoc(doc(client, 'employeeEmails', records[10].email))).exists(), false);
  assert.equal(await count('employees'), 10); assert.equal(await count('employeeEmails'), 10);
  assert.equal(await createEmployeeInDatabase(client, { ...values, email: records[10].email }), 'EMP0012');
});
test('bulk deletion atomically removes only ten selected page records under actual security rules', async () => {
  await deleteEmployeesInDatabase(client, records.slice(0, 10));
  assert.equal(await count('employees'), 1); assert.equal(await count('employeeEmails'), 1);
  assert.equal((await getDoc(doc(client, 'employees', records[10].employeeId))).exists(), true);
  assert.equal((await getDoc(doc(client, 'counters', 'employeeCounter'))).data().lastEmployeeNumber, 11);
});
test('stale selection aborts the entire bulk operation', async () => {
  await updateDoc(doc(client, 'employees', records[1].employeeId), { salary: 70000, updatedAt: serverTimestamp() });
  await assert.rejects(deleteEmployeesInDatabase(client, records.slice(0, 3)), /modified by another session/);
  assert.equal(await count('employees'), 11); assert.equal(await count('employeeEmails'), 11);
});
test('missing selection aborts remaining deletions', async () => {
  await deleteEmployeesInDatabase(client, [records[1]]);
  await assert.rejects(deleteEmployeesInDatabase(client, records.slice(0, 3)), /no longer exists/);
  assert.equal(await count('employees'), 10); assert.equal(await count('employeeEmails'), 10);
});
test('inconsistent reservations and unauthorized deletion preserve every selected record and reservation', async () => {
  await env.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), 'employeeEmails', records[1].email), {
    normalizedEmail: records[1].email, employeeId: records[10].employeeId, createdAt: serverTimestamp(),
  }));
  await assert.rejects(deleteEmployeesInDatabase(client, records.slice(0, 2)));
  assert.equal(await count('employees'), 11); assert.equal(await count('employeeEmails'), 11);
  await assert.rejects(deleteEmployeesInDatabase(env.unauthenticatedContext().firestore(), [records[0]]));
  assert.equal(await count('employees'), 11);
});
test('invalid and duplicate selections are refused without writes', async () => {
  await assert.rejects(deleteEmployeesInDatabase(client, []));
  await assert.rejects(deleteEmployeesInDatabase(client, [records[0], records[0]]));
  assert.equal(await count('employees'), 11);
});

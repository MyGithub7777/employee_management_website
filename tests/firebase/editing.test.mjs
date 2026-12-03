import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, collection, writeBatch, serverTimestamp } from 'firebase/firestore';
import { createEmployeeInDatabase } from '../../src/services/employeeRegistration.ts';
import { updateEmployeeInDatabase } from '../../src/services/employeeUpdate.ts';

let env, client, original;
const values = { firstName: 'Fictional', lastName: 'Employee', email: 'fictional@example.com', mobile: '0000000051',
  gender: 'Other', dateOfBirth: '1998-05-15', department: 'IT', designation: 'QA Engineer', joiningDate: '2023-06-01',
  employmentType: 'Full-time', salary: '45000.50', skills: ['Testing', 'TypeScript'], address: '', status: 'Active' };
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
  const id = await createEmployeeInDatabase(client, values);
  original = (await getDoc(doc(client, 'employees', id))).data();
});
const read = async () => (await getDoc(doc(client, 'employees', original.employeeId))).data();

test('edit updates only the selected record, preserves creation time, and advances modification time', async () => {
  await updateEmployeeInDatabase(client, original, { ...values, firstName: 'Updated', salary: '60000', department: 'HR', designation: 'Recruiter', status: 'Inactive' });
  const updated = await read();
  assert.equal(updated.firstName, 'Updated'); assert.equal(updated.salary, 60000);
  assert.equal(updated.department, 'HR'); assert.equal(updated.designation, 'Recruiter'); assert.equal(updated.status, 'Inactive');
  assert.ok(original.createdAt.isEqual(updated.createdAt)); assert.ok(updated.updatedAt.toMillis() >= original.updatedAt.toMillis());
  assert.equal((await getDocs(collection(client, 'employees'))).size, 1);
  assert.equal((await getDoc(doc(client, 'counters', 'employeeCounter'))).data().lastEmployeeNumber, 1);
});
test('unchanged save and reordered skills do not rewrite timestamps', async () => {
  await updateEmployeeInDatabase(client, original, { ...values, email: ' FICTIONAL@EXAMPLE.COM ', skills: ['TypeScript', 'Testing'] });
  assert.ok(original.updatedAt.isEqual((await read()).updatedAt));
});
test('email change atomically releases old reservation and creates normalized new reservation', async () => {
  await updateEmployeeInDatabase(client, original, { ...values, email: ' NEW@example.com ' });
  assert.equal((await read()).email, 'new@example.com');
  assert.equal((await getDoc(doc(client, 'employeeEmails', values.email))).exists(), false);
  assert.equal((await getDoc(doc(client, 'employeeEmails', 'new@example.com'))).data().employeeId, original.employeeId);
});
test('another employee email is rejected without partial changes', async () => {
  await createEmployeeInDatabase(client, { ...values, email: 'other@example.com' });
  await assert.rejects(updateEmployeeInDatabase(client, original, { ...values, email: 'OTHER@example.com', salary: '70000' }), e => e.code === 'duplicate-email');
  assert.equal((await read()).salary, original.salary);
  assert.equal((await getDoc(doc(client, 'employeeEmails', values.email))).exists(), true);
});
test('stale edits cannot overwrite another session and deleted records are not recreated', async () => {
  await updateEmployeeInDatabase(client, original, { ...values, salary: '70000' });
  await assert.rejects(updateEmployeeInDatabase(client, original, { ...values, salary: '80000' }), e => e.code === 'conflict');
  assert.equal((await read()).salary, 70000);
  const batch = writeBatch(client); batch.delete(doc(client, 'employees', original.employeeId)); batch.delete(doc(client, 'employeeEmails', original.email)); await batch.commit();
  await assert.rejects(updateEmployeeInDatabase(client, original, values), e => e.code === 'not-found');
  assert.equal((await getDoc(doc(client, 'employees', original.employeeId))).exists(), false);
});
test('invalid values and unauthorized edits never change employee data', async () => {
  await assert.rejects(updateEmployeeInDatabase(client, original, { ...values, salary: '0' }), e => e.code === 'validation');
  await assert.rejects(updateEmployeeInDatabase(env.unauthenticatedContext().firestore(), original, { ...values, salary: '70000' }));
  assert.equal((await read()).salary, original.salary);
});

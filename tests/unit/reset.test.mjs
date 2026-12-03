import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEnvironment } from '../../src/config/parseEnvironment.ts';
import { resetAllowed, resetDemoData, buildResetWrites } from '../../src/services/demoReset.ts';

const local = parseEnvironment({ VITE_APP_ENV: 'qa', VITE_FIREBASE_USE_EMULATORS: 'true', VITE_FIREBASE_PROJECT_ID: 'demo-ems-qa',
  VITE_FIREBASE_API_KEY: 'emulator-only-key', VITE_FIREBASE_AUTH_DOMAIN: 'demo-ems-qa.firebaseapp.com', VITE_FIREBASE_APP_ID: 'qa',
  VITE_FIREBASE_AUTH_EMULATOR_URL: 'http://127.0.0.1:9298', VITE_FIRESTORE_EMULATOR_HOST: '127.0.0.1', VITE_FIRESTORE_EMULATOR_PORT: '8287' });
test('reset allows only matching DEV/QA demo projects and loopback emulator endpoints', async () => {
  assert.equal(resetAllowed(local), true);
  for (const target of [
    { ...local, name: 'demo', useEmulators: false }, { ...local, name: 'dev' },
    { ...local, firebase: { ...local.firebase, projectId: 'real-project' } },
    { ...local, emulators: { ...local.emulators, firestoreHost: 'example.com' } },
    { ...local, emulators: { ...local.emulators, authUrl: 'https://example.com' } },
    { ...local, emulators: { ...local.emulators, authUrl: 'http://127.0.0.1:9298/?redirect=1' } },
  ]) {
    assert.equal(resetAllowed(target), false);
    await assert.rejects(resetDemoData(target, { uid: 'admin', getIdToken: () => { throw Error('credentials must not be read'); } }), /authorized local test/);
  }
  await assert.rejects(resetDemoData(local, null), /Access denied/);
});
test('reset replaces known IDs, deletes extra records/reservations, restores counter, and never targets users', () => {
  const documents = 'projects/demo-ems-qa/databases/(default)/documents';
  const writes = buildResetWrites(documents, [`${documents}/employees/EMP0001`, `${documents}/employees/EMP0051`, `${documents}/employeeEmails/extra@example.com`, `${documents}/counters/employeeCounter`]);
  assert.equal(writes.length, 103);
  assert.equal(writes.filter(w => w.delete).length, 2);
  assert.ok(writes.every(w => !(w.delete ?? w.update.name).includes('/users/')));
  const counter = writes.find(w => w.update?.name.endsWith('/counters/employeeCounter'));
  assert.equal(counter.update.fields.lastEmployeeNumber.integerValue, '50');
  assert.ok(writes.filter(w => w.update?.name.includes('/employees/')).every(w => w.updateTransforms.length === 2));
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEnv } from 'node:util';
import { readFileSync } from 'node:fs';
import { parseEnvironment } from '../../src/config/parseEnvironment.ts';
import { validateLogin } from '../../src/validators/login.ts';

const config = (mode) => parseEnv(readFileSync(`.env.${mode}`, 'utf8'));
test('DEV and QA stay on separate emulator-only projects', () => {
  const dev = parseEnvironment(config('development'));
  const qa = parseEnvironment(config('qa'));
  assert.equal(dev.useEmulators, true);
  assert.equal(qa.useEmulators, true);
  assert.notEqual(dev.firebase.projectId, qa.firebase.projectId);
});
test('hosted DEMO uses the owner-supplied cloud configuration', () => {
  const production = parseEnvironment(config('production'));
  assert.equal(production.useEmulators, false);
  assert.equal(production.emulators, null);
  assert.equal(production.firebase.projectId, 'employee-management-webs-53599');
});
test('unsafe environment combinations fail closed', () => {
  const local = config('development');
  for (const change of [
    { VITE_APP_ENV: 'production' }, { VITE_FIREBASE_USE_EMULATORS: 'no' },
    { VITE_FIREBASE_USE_EMULATORS: 'false' }, { VITE_FIREBASE_PROJECT_ID: 'real-project' },
    { VITE_FIREBASE_AUTH_EMULATOR_URL: 'http://example.com:9099' },
    { VITE_FIRESTORE_EMULATOR_HOST: 'example.com' }, { VITE_FIRESTORE_EMULATOR_PORT: '0' },
    { VITE_FIREBASE_API_KEY: '' },
  ]) assert.throws(() => parseEnvironment({ ...local, ...change }));
  assert.throws(() => parseEnvironment({ ...config('production'), VITE_FIREBASE_USE_EMULATORS: 'true' }));
});
test('login validation matches SRS messages and trims only email', () => {
  assert.deepEqual(validateLogin('', ''), { email: 'Email is required.', password: 'Password is required.' });
  assert.deepEqual(validateLogin('invalid', 'value'), { email: 'Enter a valid email address.' });
  assert.deepEqual(validateLogin(' admin@example.com ', ' value '), {});
});

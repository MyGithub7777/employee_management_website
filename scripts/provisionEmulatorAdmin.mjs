import { loadEnvFile } from 'node:process';

try { loadEnvFile('.env.test.local'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const project = process.argv[2];
if (!['demo-ems-local', 'demo-ems-qa'].includes(project)) throw new Error('Provisioning is limited to the named local/QA demo projects.');
const email = process.env.EMS_TEST_ADMIN_EMAIL?.trim();
const password = process.env.EMS_TEST_ADMIN_PASSWORD;
if (!email || !password || password.length < 6) throw new Error('Set EMS_TEST_ADMIN_EMAIL and EMS_TEST_ADMIN_PASSWORD (6+ characters) in .env.test.local.');
const request = async (url, options) => {
  const result = await fetch(url, { ...options, signal: AbortSignal.timeout(10000) });
  const body = await result.json();
  if (!result.ok) throw new Error(`Emulator request failed (${result.status}). Check the Emulator Suite and account state.`);
  return body;
};
const accountsUrl = `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${project}/accounts:batchGet`;
const accounts = await request(accountsUrl, { headers: { Authorization: 'Bearer owner' } });
if (accounts.users?.some((user) => user.email?.toLowerCase() === email.toLowerCase())) {
  throw new Error('Account already exists; existing passwords and authorization are not overwritten. Use Emulator UI to inspect it.');
}
const account = await request(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${project}/accounts`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
  body: JSON.stringify({ email, password, returnSecureToken: true }),
});
// Firestore's emulator-only owner credential cannot authorize hosted requests.
const url = `http://127.0.0.1:8080/v1/projects/${project}/databases/(default)/documents/users/${account.localId}`;
await request(url, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
  body: JSON.stringify({ fields: { uid: { stringValue: account.localId }, email: { stringValue: email },
    displayName: { stringValue: 'Administrator' }, role: { stringValue: 'admin' }, isActive: { booleanValue: true },
    createdAt: { timestampValue: new Date().toISOString() } } }),
});
console.log(`Created local administrator in ${project}. No employee data was seeded.`);

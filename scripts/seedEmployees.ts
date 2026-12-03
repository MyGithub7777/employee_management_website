import { readFileSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { parseEnv } from 'node:util';
import { pathToFileURL } from 'node:url';
import { parseEnvironment } from '../src/config/parseEnvironment.ts';
import { validateSeedFixture } from './lib/seedFixture.ts';
import { buildSeedWrites, planSeed } from './lib/seedPlan.ts';
import type { SeedDocument } from './lib/seedPlan.ts';

export function seedTarget(projectId: string) {
  const mode = projectId === 'demo-ems-local' ? 'development' : projectId === 'demo-ems-qa' ? 'qa' : null;
  if (!mode) throw new Error('Seeding is permitted only for demo-ems-local or demo-ems-qa. Hosted projects are rejected.');
  // Load only the tracked mode file, never ambient cloud configuration or arbitrary endpoints.
  const environment = parseEnvironment(parseEnv(readFileSync(new URL(`../.env.${mode}`, import.meta.url), 'utf8')));
  if (!environment.useEmulators || environment.firebase.projectId !== projectId || !environment.emulators) {
    throw new Error('Target project does not match its verified emulator environment.');
  }
  return environment;
}

interface SeedCredentials { email: string; password: string }
export async function seedEmployees(projectId: string, credentials: SeedCredentials, dryRun = false) {
  const target = seedTarget(projectId);
  const endpoints = target.emulators!;
  const master = JSON.parse(readFileSync(new URL('../data/masterData.json', import.meta.url), 'utf8'));
  const fixture = validateSeedFixture(JSON.parse(readFileSync(new URL('../data/employees.json', import.meta.url), 'utf8')), master);
  if (!credentials.email.trim() || !credentials.password) throw new Error('Emulator administrator credentials are required.');
  const firestore = `http://${endpoints.firestoreHost}:${endpoints.firestorePort}/v1`;
  const database = `projects/${projectId}/databases/(default)`;
  const documents = `${database}/documents`;
  const request = async <T>(url: string, method: string, body?: unknown, token?: string): Promise<T> => {
    const result = await fetch(url, { method, redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    if (!result.ok) throw new Error(`Emulator request failed (${result.status}). Check the target emulator and administrator access. No credentials are logged.`);
    return await result.json() as T;
  };
  const account = await request<{ localId: string; idToken: string }>(
    `${endpoints.authUrl}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(target.firebase.apiKey)}`,
    'POST', { email: credentials.email.trim(), password: credentials.password, returnSecureToken: true });
  const authorization = await request<SeedDocument>(`${firestore}/${documents}/users/${encodeURIComponent(account.localId)}`, 'GET', undefined, account.idToken);
  if (authorization.fields['uid']?.stringValue !== account.localId || authorization.fields['role']?.stringValue !== 'admin'
    || authorization.fields['isActive']?.booleanValue !== true) throw new Error('Only an active, authorized emulator administrator can seed data.');

  // Initialization needs 101 atomic writes, including counter initialization. The
  // emulator-only owner credential is used only after explicit admin verification.
  // No Admin SDK/service-account credentials or unrestricted hosted rules are used.
  const { transaction } = await request<{ transaction: string }>(`${firestore}/${documents}:beginTransaction`, 'POST', { options: { readWrite: {} } }, 'owner');
  let committed = false;
  try {
    // Use a body-carried transaction selector: the Firestore emulator cannot
    // decode bytes-valued transaction selectors in GET query parameters.
    const authorizationRows = await request<{ document?: SeedDocument }[]>(`${firestore}/${documents}:runQuery`, 'POST', {
      structuredQuery: { from: [{ collectionId: 'users' }], where: { fieldFilter: {
        field: { fieldPath: '__name__' }, op: 'EQUAL',
        value: { referenceValue: `${documents}/users/${account.localId}` },
      } } }, transaction,
    }, 'owner');
    const lockedAuthorization = authorizationRows.find((row) => row.document)?.document;
    if (!lockedAuthorization || lockedAuthorization.fields['uid']?.stringValue !== account.localId
      || lockedAuthorization.fields['role']?.stringValue !== 'admin'
      || lockedAuthorization.fields['isActive']?.booleanValue !== true) {
      throw new Error('Administrator authorization changed before seeding. No writes were made.');
    }
    const readCollection = async (collectionId: string) => {
      const rows = await request<{ document?: SeedDocument }[]>(`${firestore}/${documents}:runQuery`, 'POST', {
        structuredQuery: { from: [{ collectionId }] }, transaction,
      }, 'owner');
      return rows.flatMap((row) => row.document ? [row.document] : []);
    };
    const employees = await readCollection('employees');
    const emails = await readCollection('employeeEmails');
    const counters = await readCollection('counters');
    const action = planSeed(fixture, employees, emails, counters);
    if (action === 'unchanged') return { projectId, created: 0, unchanged: 50, dryRun };
    if (dryRun) return { projectId, created: 0, wouldCreate: 50, dryRun: true };
    const writes = buildSeedWrites(fixture, documents);
    const result = await request<{ writeResults: unknown[] }>(`${firestore}/${documents}:commit`, 'POST', { writes, transaction }, 'owner');
    committed = true;
    if (result.writeResults.length !== writes.length) throw new Error('Commit response could not confirm every seed write. Inspect the emulator before retrying.');
    return { projectId, created: 50, emailReservations: 50, lastEmployeeNumber: 50, dryRun: false };
  } finally {
    if (!committed) await request(`${firestore}/${documents}:rollback`, 'POST', { transaction }, 'owner').catch(() => undefined);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const projectArgument = args.find((argument) => argument.startsWith('--project='));
  if (!projectArgument || args.some((argument) => argument !== projectArgument && argument !== '--dry-run')) {
    throw new Error('Usage: seedEmployees.ts --project=demo-ems-local|demo-ems-qa [--dry-run]');
  }
  const projectId = projectArgument.slice('--project='.length);
  seedTarget(projectId); // Reject hosted targets before reading credentials or making requests.
  try { loadEnvFile(new URL('../.env.test.local', import.meta.url)); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  const result = await seedEmployees(projectId, {
    email: process.env['EMS_TEST_ADMIN_EMAIL'] ?? '', password: process.env['EMS_TEST_ADMIN_PASSWORD'] ?? '',
  }, args.includes('--dry-run'));
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Seeding failed. No credentials are logged.');
    process.exitCode = 1;
  });
}

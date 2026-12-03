import fixture from '../../data/employees.json' with { type: 'json' };
import { parseEnvironment } from '../config/parseEnvironment.ts';

type Environment = ReturnType<typeof parseEnvironment>;
interface ResetUser { uid: string; getIdToken: () => Promise<string> }
interface RestDocument { name: string; fields: Record<string, { stringValue?: string; booleanValue?: boolean }> }
export interface ResetSummary { removed: number; restored: number; emailReservations: number; lastEmployeeNumber: number }

export function resetAllowed(target: Environment): boolean {
  try {
    const endpoints = target.emulators;
    const auth = new URL(endpoints?.authUrl ?? '');
    const loopback = (host: string) => ['127.0.0.1', 'localhost'].includes(host);
    return target.useEmulators && ((target.name === 'dev' && target.firebase.projectId === 'demo-ems-local')
      || (target.name === 'qa' && target.firebase.projectId === 'demo-ems-qa')) && !!endpoints
      && auth.protocol === 'http:' && loopback(auth.hostname) && !!auth.port && !auth.username && !auth.password
      && auth.pathname === '/' && !auth.search && !auth.hash && loopback(endpoints.firestoreHost)
      && Number.isInteger(endpoints.firestorePort) && endpoints.firestorePort > 0 && endpoints.firestorePort <= 65535;
  } catch { return false; }
}

const encode = (value: unknown): unknown => {
  if (value === null) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  throw new Error('Unable to prepare the original dataset.');
};

export function buildResetWrites(documents: string, existing: readonly string[]) {
  const write = (path: string, fields: Record<string, unknown>, timestamps: string[]) => ({
    update: { name: `${documents}/${path}`, fields: Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, encode(value)])) },
    updateTransforms: timestamps.map(fieldPath => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })),
  });
  const restored = [
    ...fixture.map(employee => write(`employees/${employee.employeeId}`, employee, ['createdAt', 'updatedAt'])),
    ...fixture.map(employee => write(`employeeEmails/${employee.email}`, { normalizedEmail: employee.email, employeeId: employee.employeeId }, ['createdAt'])),
    write('counters/employeeCounter', { lastEmployeeNumber: 50 }, ['updatedAt']),
  ];
  const replaced = new Set(restored.map(write => write.update.name));
  return [...existing.filter(name => !replaced.has(name)).map(name => ({ delete: name })), ...restored];
}

export async function resetDemoData(target: Environment, user: ResetUser | null): Promise<ResetSummary> {
  if (!resetAllowed(target)) throw new Error('Reset is available only in authorized local test environments.');
  if (!user || !user.uid || user.uid.includes('/')) throw new Error('Access denied.');
  const endpoints = target.emulators!;
  const documents = `projects/${target.firebase.projectId}/databases/(default)/documents`;
  const base = `http://${endpoints.firestoreHost}:${endpoints.firestorePort}/v1/${documents}`;
  const request = async <T>(url: string, body: unknown, token?: string, method = 'POST'): Promise<T> => {
    const response = await fetch(url, { method, redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? 'Access denied.'
      : 'Reset could not be confirmed. Check the emulator connection and retry.');
    return await response.json() as T;
  };
  const token = await user.getIdToken();
  const account = await request<{ users?: { localId: string }[] }>(
    `${endpoints.authUrl}/identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(target.firebase.apiKey)}`,
    { idToken: token });
  if (account.users?.[0]?.localId !== user.uid) throw new Error('Access denied.');
  const authorized = (profile: RestDocument | undefined) => profile?.fields['uid']?.stringValue === user.uid
    && profile.fields['role']?.stringValue === 'admin' && profile.fields['isActive']?.booleanValue === true;
  const profile = await request<RestDocument>(`${base}/users/${encodeURIComponent(user.uid)}`, undefined, token, 'GET');
  if (!authorized(profile)) throw new Error('Access denied.');
  // The emulator owner token is public emulator functionality, never a hosted credential.
  // A transaction rechecks authorization and prevents concurrent changes from being lost.
  const { transaction } = await request<{ transaction: string }>(`${base}:beginTransaction`, { options: { readWrite: {} } }, 'owner');
  let committed = false;
  try {
    const query = async (collectionId: string, where?: unknown) => {
      const rows = await request<{ document?: RestDocument }[]>(`${base}:runQuery`, {
        structuredQuery: { from: [{ collectionId }], ...(where ? { where } : {}) }, transaction,
      }, 'owner');
      return rows.flatMap(row => row.document ? [row.document] : []);
    };
    const profiles = await query('users', { fieldFilter: { field: { fieldPath: '__name__' }, op: 'EQUAL', value: { referenceValue: `${documents}/users/${user.uid}` } } });
    if (!authorized(profiles[0])) throw new Error('Access denied.');
    const employees = await query('employees');
    const emails = await query('employeeEmails');
    const counters = await query('counters', { fieldFilter: { field: { fieldPath: '__name__' }, op: 'EQUAL', value: { referenceValue: `${documents}/counters/employeeCounter` } } });
    const writes = buildResetWrites(documents, [...employees, ...emails, ...counters].map(record => record.name));
    const result = await request<{ writeResults: unknown[] }>(`${base}:commit`, { transaction, writes }, 'owner');
    committed = true;
    if (result.writeResults.length !== writes.length) throw new Error('Reset response could not be confirmed. Inspect the emulator before retrying.');
    return { removed: employees.length, restored: 50, emailReservations: 50, lastEmployeeNumber: 50 };
  } finally {
    if (!committed) await request(`${base}:rollback`, { transaction }, 'owner').catch(() => undefined);
  }
}

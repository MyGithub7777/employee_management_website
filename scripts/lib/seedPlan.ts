import { isDeepStrictEqual } from 'node:util';
import type { EmployeeFixture } from '../../src/models/employee.ts';

export interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreValue[] };
}
export interface SeedDocument { name: string; fields: Record<string, FirestoreValue> }

export function encodeValue(value: unknown): FirestoreValue {
  if (value === null) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
  throw new Error('Unsupported seed field type.');
}

function decodeValue(value: FirestoreValue): unknown {
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('arrayValue' in value) return (value.arrayValue?.values ?? []).map(decodeValue);
  if ('timestampValue' in value) return value.timestampValue;
  throw new Error('Existing data has an unsupported field type. No writes were made.');
}

function matches(document: SeedDocument | undefined, expected: Record<string, unknown>, timestampFields: string[]): boolean {
  if (!document || timestampFields.some((key) => {
    const timestamp = document.fields[key]?.timestampValue;
    return !timestamp || !Number.isFinite(Date.parse(timestamp));
  })) return false;
  const fields = Object.fromEntries(Object.entries(document.fields).filter(([key]) => !timestampFields.includes(key))
    .map(([key, value]) => [key, decodeValue(value)]));
  return isDeepStrictEqual(fields, expected);
}

export function planSeed(fixture: EmployeeFixture[], employees: SeedDocument[], emails: SeedDocument[], counters: SeedDocument[]) {
  if (!employees.length && !emails.length && !counters.length) return 'initialize' as const;
  const employeeMap = new Map(employees.map((document) => [document.name.split('/').at(-1), document]));
  const emailMap = new Map(emails.map((document) => [document.name.split('/').at(-1), document]));
  const unchanged = employees.length === fixture.length && emails.length === fixture.length && counters.length === 1
    && fixture.every((employee) => matches(employeeMap.get(employee.employeeId), { ...employee }, ['createdAt', 'updatedAt'])
      && matches(emailMap.get(employee.email.toLowerCase()), {
        employeeId: employee.employeeId, normalizedEmail: employee.email.toLowerCase(),
      }, ['createdAt']))
    && counters[0]?.name.endsWith('/counters/employeeCounter')
    && matches(counters[0], { lastEmployeeNumber: 50 }, ['updatedAt']);
  if (unchanged) return 'unchanged' as const;
  throw new Error('Existing employee data, reservations, or counter differ from the seed. No data was overwritten or restored. Use a fresh emulator project; test reset is a separate operation.');
}

export function buildSeedWrites(fixture: EmployeeFixture[], documentsPath: string) {
  const write = (path: string, values: Record<string, unknown>, timestamps: string[]) => ({
    update: { name: `${documentsPath}/${path}`, fields: Object.fromEntries(Object.entries(values).map(([key, value]) => [key, encodeValue(value)])) },
    updateTransforms: timestamps.map((fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })),
    currentDocument: { exists: false },
  });
  return [
    ...fixture.map((employee) => write(`employees/${employee.employeeId}`, { ...employee }, ['createdAt', 'updatedAt'])),
    ...fixture.map((employee) => write(`employeeEmails/${employee.email.toLowerCase()}`, {
      employeeId: employee.employeeId, normalizedEmail: employee.email.toLowerCase(),
    }, ['createdAt'])),
    write('counters/employeeCounter', { lastEmployeeNumber: fixture.length }, ['updatedAt']),
  ];
}

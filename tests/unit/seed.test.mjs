import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateSeedFixture } from '../../scripts/lib/seedFixture.ts';
import { buildSeedWrites, planSeed } from '../../scripts/lib/seedPlan.ts';
import { seedTarget } from '../../scripts/seedEmployees.ts';

const fixture = JSON.parse(readFileSync('data/employees.json', 'utf8'));
const master = JSON.parse(readFileSync('data/masterData.json', 'utf8'));
const referenceDate = new Date(2026, 11, 3);
const validate = (data) => validateSeedFixture(data, master, referenceDate);

test('fixture matches all SRS totals and preserves its ten published records', () => {
  assert.equal(validate(fixture).length, 50);
  assert.equal(fixture.filter((employee) => employee.status === 'Active').length, 42);
  const expected = [
    ['Aarav Sharma', 'IT', 'QA Engineer', 45000, 'Active'],
    ['Priya Patil', 'HR', 'HR Executive', 38000, 'Active'],
    ['Rahul Joshi', 'Finance', 'Accountant', 52000, 'Inactive'],
    ['Neha Singh', 'IT', 'Developer', 65000, 'Active'],
    ['Rohan Gupta', 'Sales', 'Sales Executive', 35000, 'Active'],
    ['Sneha Deshmukh', 'Operations', 'Associate', 42000, 'Inactive'],
    ['Amit Jadhav', 'IT', 'Team Lead', 75000, 'Active'],
    ['Pooja Shah', 'Finance', 'Finance Analyst', 48000, 'Active'],
    ['Karan Mehta', 'Sales', 'Sales Executive', 32000, 'Active'],
    ['Anjali Kulkarni', 'HR', 'HR Manager', 55000, 'Active'],
  ];
  assert.deepEqual(fixture.slice(0, 10).map((d) => [`${d.firstName} ${d.lastName}`, d.department, d.designation, d.salary, d.status]), expected);
  assert.equal(new Set(fixture.map((d) => d.email.toLowerCase())).size, 50);
  assert.ok(fixture.every((d) => d.mobile.length === 10 && d.profilePhotoPath === null));
});
test('invalid, non-fictional, and inconsistent fixture fields fail validation before writes', () => {
  for (const change of [
    { email: 'real@example.org' }, { email: fixture[1].email.toUpperCase() }, { firstName: '<script>' },
    { salary: 0 }, { salary: 1000001 }, { salary: 123.456 }, { mobile: 1234567890 },
    { dateOfBirth: '2023-02-30' }, { dateOfBirth: '2010-01-01' }, { dateOfBirth: '1940-01-01' },
    { joiningDate: '2099-01-01' }, { joiningDate: '2000-01-01' }, { designation: 'HR Manager' },
    { skills: ['Unknown'] }, { status: 'Unknown' }, { employeeId: 'EMP0051' }, { password: 'forbidden' },
  ]) {
    const changed = structuredClone(fixture); Object.assign(changed[0], change);
    assert.throws(() => validate(changed));
  }
  const distribution = structuredClone(fixture); distribution[0].status = 'Inactive';
  assert.throws(() => validate(distribution), /distribution/);
});
test('seed targets reject hosted, unknown, and malformed project identifiers', () => {
  assert.equal(seedTarget('demo-ems-local').name, 'dev');
  assert.equal(seedTarget('demo-ems-qa').name, 'qa');
  for (const project of ['employee-management-webs-53599', 'demo-other', '', 'demo-ems-qa/../hosted']) {
    assert.throws(() => seedTarget(project), /only/);
  }
});
const existingDocuments = () => {
  const writes = buildSeedWrites(fixture, 'projects/demo-ems-qa/databases/(default)/documents');
  return writes.map(({ update, updateTransforms }) => ({ ...update, fields: {
    ...update.fields, ...Object.fromEntries(updateTransforms.map(({ fieldPath }) => [fieldPath, { timestampValue: '2026-12-03T00:00:00Z' }])),
  } }));
};
test('unchanged reruns do not rewrite timestamps or reset counters', () => {
  assert.equal(planSeed(fixture, [], [], []), 'initialize');
  const docs = existingDocuments();
  const before = structuredClone(docs);
  assert.equal(planSeed(fixture, docs.slice(0, 50), docs.slice(50, 100), docs.slice(100)), 'unchanged');
  assert.deepEqual(docs, before);
  docs[100].fields.lastEmployeeNumber.integerValue = '51';
  assert.throws(() => planSeed(fixture, docs.slice(0, 50), docs.slice(50, 100), docs.slice(100)), /No data was overwritten/);
});
test('partial, modified, deleted, and inconsistent reservation states are refused', () => {
  for (const mutate of [
    (docs) => docs.splice(0, 1),
    (docs) => { docs[0].fields.address.stringValue = 'Modified'; },
    (docs) => { docs[50].fields.employeeId.stringValue = 'EMP0002'; },
    (docs) => { delete docs[0].fields.createdAt; },
  ]) {
    const docs = existingDocuments(); mutate(docs);
    assert.throws(() => planSeed(fixture, docs.filter((d) => d.name.includes('/employees/')),
      docs.filter((d) => d.name.includes('/employeeEmails/')), docs.filter((d) => d.name.includes('/counters/'))), /No data was overwritten/);
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarizeEmployees, employeeReadErrorMessage } from '../../src/pages/dashboard/dashboardData.ts';

const fixture = JSON.parse(readFileSync('data/employees.json', 'utf8'));
const departments = ['IT', 'HR', 'Finance', 'Sales', 'Operations'];
const records = fixture.map((employee, index) => ({ ...employee, createdAt: { seconds: 1000 + index, nanoseconds: 0 } }));
test('dashboard uses the complete SRS dataset for every metric and recent five', () => {
  const summary = summarizeEmployees(records, departments);
  assert.equal(summary.total, 50);
  assert.equal(summary.active, 42);
  assert.equal(summary.inactive, 8);
  assert.equal(summary.departmentCount, 5);
  assert.equal(summary.activePercentage, 84);
  assert.deepEqual(summary.departments.map((d) => d.count), [20, 5, 8, 12, 5]);
  assert.deepEqual(summary.recent.map((d) => d.employeeId), ['EMP0050', 'EMP0049', 'EMP0048', 'EMP0047', 'EMP0046']);
  assert.equal(records[0].employeeId, 'EMP0001');
});
test('empty database reports zeros without NaN and has no recent employees', () => {
  const summary = summarizeEmployees([], departments);
  assert.deepEqual([summary.total, summary.active, summary.inactive, summary.departmentCount, summary.activePercentage], [0, 0, 0, 0, 0]);
  assert.equal(summary.recent.length, 0);
  assert.ok(summary.departments.every((d) => d.count === 0));
});
test('confirmed creation, edit, department change, and deletion update all counts', () => {
  const employees = structuredClone(records);
  employees.push({ ...employees[0], employeeId: 'EMP0051', createdAt: { seconds: 2000, nanoseconds: 0 } });
  let summary = summarizeEmployees(employees, departments);
  assert.equal(summary.total, 51); assert.equal(summary.active, 43);
  employees[50].status = 'Inactive'; employees[50].department = 'HR';
  summary = summarizeEmployees(employees, departments);
  assert.equal(summary.active, 42); assert.equal(summary.inactive, 9);
  assert.equal(summary.departments.find((d) => d.name === 'HR').count, 6);
  employees.pop();
  assert.equal(summarizeEmployees(employees, departments).total, 50);
});
test('recent sorting respects nanoseconds and deterministic timestamp ties', () => {
  const employees = [
    { ...records[1], createdAt: { seconds: 1, nanoseconds: 20 } },
    { ...records[0], createdAt: { seconds: 1, nanoseconds: 20 } },
    { ...records[2], createdAt: { seconds: 1, nanoseconds: 21 } },
  ];
  assert.deepEqual(summarizeEmployees(employees, departments).recent.map((d) => d.employeeId), ['EMP0003', 'EMP0001', 'EMP0002']);
});
test('department count measures occupied departments and supports the full 500-record target', () => {
  const employees = Array.from({ length: 500 }, (_, index) => ({ ...records[0], employeeId: `EMP${index}` }));
  const summary = summarizeEmployees(employees, departments);
  assert.equal(summary.total, 500); assert.equal(summary.departmentCount, 1); assert.equal(summary.active, 500);
});
test('dashboard error messages never expose technical details', () => {
  assert.equal(employeeReadErrorMessage({ code: 'permission-denied' }), 'Access denied.');
  assert.equal(employeeReadErrorMessage({ code: 'unavailable' }), 'Unable to connect. Please try again.');
  assert.equal(employeeReadErrorMessage(new Error('private technical detail')), 'Unable to load employee information.');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveRoute } from '../../src/constants/navigation.ts';

test('employee subroutes select the appropriate navigation without selecting both items', () => {
  assert.equal(resolveRoute('#/employees/add').activePath, '/employees/add');
  assert.equal(resolveRoute('#/employees/view/EMP0001').activePath, '/employees');
  assert.equal(resolveRoute('#/employees/edit/EMP10000').activePath, '/employees');
});
test('unknown routes are rejected and malformed view IDs reach the employee-not-found handler', () => {
  for (const path of ['#/unknown', '#/employees/extra', '#/employees/edit/not-an-id']) {
    const route = resolveRoute(path);
    assert.equal(route.found, false);
    assert.equal(route.activePath, null);
  }
  assert.equal(resolveRoute('').title, 'Dashboard');
  assert.equal(resolveRoute('#/employees/view/not-an-id').title, 'View Employee');
  assert.equal(resolveRoute('#/employees/view/').title, 'View Employee');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directoryPage, displayDate, displaySalary } from '../../src/pages/employees/directoryData.ts';
import { filterEmployees, emptyDirectoryFilters } from '../../src/pages/employees/directoryData.ts';
import { employeeComparator } from '../../src/pages/employees/directoryData.ts';
import { readFileSync } from 'node:fs';

const fixture = JSON.parse(readFileSync('data/employees.json', 'utf8'));
const filter = values => filterEmployees(fixture, { ...emptyDirectoryFilters(), ...values });
test('all supported sorts run before pagination in both directions with ascending ID tie-breaks', () => {
  for (const column of ['employeeId', 'name', 'department', 'salary', 'joiningDate']) {
    for (const direction of ['ascending', 'descending']) {
      const compare = employeeComparator(column, direction);
      const result = directoryPage(fixture, 2, 5, compare);
      const expected = [...fixture].sort(compare).slice(5, 10);
      assert.deepEqual(result.rows, expected);
      assert.ok([...fixture].sort(compare).every((value, i, all) => i === 0 || compare(all[i - 1], value) <= 0));
    }
  }
});
test('sorting uses numeric salaries, calendar dates, case-insensitive names, and deterministic ties', () => {
  const rows = [
    { ...fixture[0], employeeId: 'EMP0002', firstName: 'alex', lastName: 'Smith', salary: 9, joiningDate: '2024-01-01' },
    { ...fixture[0], employeeId: 'EMP0001', firstName: 'Alex', lastName: 'Smith', salary: 100, joiningDate: '2023-12-31' },
  ];
  assert.equal([...rows].sort(employeeComparator('salary', 'ascending'))[0].employeeId, 'EMP0002');
  assert.equal([...rows].sort(employeeComparator('joiningDate', 'ascending'))[0].employeeId, 'EMP0001');
  for (const direction of ['ascending', 'descending']) {
    assert.equal([...rows].sort(employeeComparator('name', direction))[0].employeeId, 'EMP0001');
    assert.equal([...rows].sort(employeeComparator('department', direction))[0].employeeId, 'EMP0001');
  }
});
test('all page sizes yield correct counts, last ranges, and deletion clamping', () => {
  for (const [size, pages] of [[5, 10], [10, 5], [25, 2], [50, 1]]) {
    const result = directoryPage(fixture, pages, size);
    assert.equal(result.pages, pages); assert.equal(result.rows.length, size); assert.equal(result.end, 50);
    assert.equal(directoryPage([], 9, size).pages, 0);
  }
  assert.equal(directoryPage(fixture.slice(0, 25), 2, 25).page, 1);
});
test('search matches ID, first/last/full names and email across every page, ignoring case and surrounding spaces', () => {
  for (const search of [' emp0050 ', 'ASHA', 'rao', ' aarav sharma ', 'AARAV.SHARMA@EXAMPLE.COM', 'aarav.sh']) {
    assert.equal(filter({ search }).length, 1, search);
  }
  assert.equal(filter({ search: 'emp00' }).length, 50);
  assert.equal(filter({ search: '  ' }).length, 50);
  assert.equal(filter({ search: 'not-an-employee' }).length, 0);
});
test('filters use AND with search and empty search retains active filters', () => {
  assert.equal(filter({ department: 'IT' }).length, 20);
  assert.equal(filter({ status: 'Inactive' }).length, 8);
  assert.equal(filter({ employmentType: 'Contract' }).length, 8);
  const result = filter({ department: 'IT', status: 'Inactive', employmentType: 'Full-time', search: '  EMP00  ' });
  assert.equal(result.length, 3);
  assert.ok(result.every(e => e.department === 'IT' && e.status === 'Inactive' && e.employmentType === 'Full-time'));
  assert.equal(filter({ department: 'Finance', search: 'aarav' }).length, 0);
  assert.equal(filter({ department: 'IT', search: '' }).length, 20);
});
test('filtering runs before pagination without changing the original dataset', () => {
  const before = JSON.stringify(fixture);
  const result = directoryPage(filter({ department: 'Sales' }), 2);
  assert.equal(result.total, 12); assert.equal(result.pages, 2); assert.equal(result.rows.length, 2);
  assert.equal(JSON.stringify(fixture), before);
});

const employees = Array.from({ length: 50 }, (_, i) => ({ employeeId: `EMP${String(50 - i).padStart(4, '0')}` }));
test('directory sorts every record before slicing ten rows without mutating input', () => {
  const result = directoryPage(employees, 2);
  assert.deepEqual([result.total, result.pages, result.page, result.start, result.end], [50, 5, 2, 11, 20]);
  assert.equal(result.rows[0].employeeId, 'EMP0011');
  assert.equal(result.rows.at(-1).employeeId, 'EMP0020');
  assert.equal(employees[0].employeeId, 'EMP0050');
});
test('directory clamps the last page when records disappear and handles empty results', () => {
  assert.equal(directoryPage(employees.slice(0, 9), 5).page, 1);
  assert.deepEqual(directoryPage([], 4), { rows: [], page: 1, pages: 0, total: 0, start: 0, end: 0 });
});
test('directory orders IDs beyond four digits numerically and formats calendar dates and INR', () => {
  assert.equal(directoryPage([{ employeeId: 'EMP10000' }, { employeeId: 'EMP9999' }], 1).rows[0].employeeId, 'EMP9999');
  assert.equal(displayDate('2020-02-29'), '29/02/2020');
  assert.match(displaySalary(123456.5), /1,23,456\.50/);
});

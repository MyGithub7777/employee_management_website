import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEmployee, localCalendarDate } from '../../src/validators/employee.ts';
import { registrationErrorMessage, EmployeeRegistrationError } from '../../src/services/employeeRegistration.ts';

const today = new Date(2026, 11, 3);
const valid = { firstName: '  Fictional ', lastName: " O'Neil-Smith ", email: ' Fictional.Employee@EXAMPLE.COM ',
  mobile: ' 0000000051 ', gender: 'Other', dateOfBirth: '1998-05-15', department: 'IT', designation: 'QA Engineer',
  joiningDate: '2023-06-01', employmentType: 'Full-time', salary: '45000.50', skills: ['Testing', 'TypeScript'],
  address: ' Fictional address ', status: 'Active' };
test('registration normalizes values, preserves mobile zeroes, and defaults optional photo to null', () => {
  const { data, errors } = validateEmployee(valid, today);
  assert.deepEqual(errors, {});
  assert.equal(data.firstName, 'Fictional'); assert.equal(data.lastName, "O'Neil-Smith");
  assert.equal(data.email, 'fictional.employee@example.com'); assert.equal(data.mobile, '0000000051');
  assert.equal(data.salary, 45000.5); assert.equal(data.address, 'Fictional address'); assert.equal(data.profilePhotoPath, null);
  assert.equal(Object.hasOwn(data, 'employeeId'), false);
});
test('empty required controls use the SRS field messages', () => {
  const empty = Object.fromEntries(Object.keys(valid).map((key) => [key, key === 'skills' ? [] : '']));
  const { errors, data } = validateEmployee(empty, today);
  assert.equal(data, null);
  for (const [field, message] of Object.entries({ firstName: 'First name is required.', lastName: 'Last name is required.',
    email: 'Email is required.', mobile: 'Mobile number is required.', gender: 'Select gender.',
    dateOfBirth: 'Date of birth is required.', department: 'Select department.', designation: 'Select designation.',
    joiningDate: 'Joining date is required.', employmentType: 'Select employment type.', salary: 'Salary is required.' })) {
    assert.equal(errors[field], message);
  }
});
test('age limits use the local calendar and completed birthdays, including leap-day births', () => {
  const check = (dateOfBirth, joiningDate = '2026-12-03') => validateEmployee({ ...valid, dateOfBirth, joiningDate }, today);
  assert.equal(check('2008-12-03').data !== null, true);
  assert.equal(check('2008-12-04').errors.dateOfBirth, 'Employee age must be between 18 and 65 years.');
  assert.equal(check('1960-12-04').data !== null, true); // 65 completed years
  assert.ok(check('1960-12-03').errors.dateOfBirth); // 66th birthday
  assert.equal(check('2004-02-29', '2022-03-01').data !== null, true);
  assert.equal(check('2004-02-29', '2022-02-28').errors.joiningDate, 'Employee must be at least 18 on joining date.');
  assert.equal(localCalendarDate(today), '2026-12-03');
});
test('invalid dates, future joining, dependent master values, and unsafe names are rejected', () => {
  for (const [change, field] of [[{ firstName: '<script>alert(1)</script>' }, 'firstName'], [{ firstName: 'A' }, 'firstName'],
    [{ lastName: 'B'.repeat(51) }, 'lastName'], [{ email: 'invalid' }, 'email'], [{ mobile: '123456789' }, 'mobile'],
    [{ dateOfBirth: '2000-02-30' }, 'dateOfBirth'], [{ joiningDate: '2026-12-04' }, 'joiningDate'],
    [{ joiningDate: '2010-01-01' }, 'joiningDate'], [{ department: 'IT', designation: 'HR Manager' }, 'designation'],
    [{ employmentType: 'Unknown' }, 'employmentType'], [{ skills: ['Unknown'] }, 'skills'],
    [{ skills: ['SQL', 'SQL'] }, 'skills'], [{ address: 'A'.repeat(251) }, 'address'], [{ status: 'Unknown' }, 'status']]) {
    assert.ok(validateEmployee({ ...valid, ...change }, today).errors[field], JSON.stringify(change));
  }
  assert.equal(validateEmployee({ ...valid, firstName: 'Élodie', skills: [], address: '' }, today).data !== null, true);
  assert.equal(validateEmployee({ ...valid, firstName: 'Ab', lastName: 'B'.repeat(50), email: 'a'.repeat(242) + '@example.com', status: 'Inactive' }, today).data !== null, true);
  assert.equal(validateEmployee({ ...valid, email: 'a'.repeat(243) + '@example.com' }, today).errors.email, 'Enter a valid email address.');
});
test('salary accepts inclusive boundaries and up to two decimal places only', () => {
  for (const salary of ['1', '1.01', '1000000', '1000000.00']) assert.equal(validateEmployee({ ...valid, salary }, today).errors.salary, undefined);
  for (const salary of ['0', '-1', '1000000.01', 'NaN', 'Infinity']) assert.equal(validateEmployee({ ...valid, salary }, today).errors.salary, 'Salary must be between 1 and 1000000.');
  assert.equal(validateEmployee({ ...valid, salary: '1.001' }, today).errors.salary, 'Salary can contain a maximum of two decimal places.');
});
test('save error mapping exposes SRS messages rather than SDK internals', () => {
  assert.equal(registrationErrorMessage({ code: 'permission-denied', message: 'private' }), 'Access denied.');
  assert.equal(registrationErrorMessage({ code: 'unavailable' }), 'Unable to connect. Please try again.');
  assert.equal(registrationErrorMessage(new Error('private stack')), 'Unable to save employee information.');
  assert.equal(registrationErrorMessage(new EmployeeRegistrationError('duplicate-email', 'Email address already exists.')), 'Email address already exists.');
});

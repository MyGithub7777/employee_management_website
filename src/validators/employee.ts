import { masterData } from '../constants/masterData.ts';
import type { EmployeeRegistration } from '../models/employee.ts';

export interface EmployeeFormValues {
  firstName: string; lastName: string; email: string; mobile: string; gender: string;
  dateOfBirth: string; department: string; designation: string; joiningDate: string;
  employmentType: string; salary: string; skills: string[]; address: string; status: string;
}
export type EmployeeField = keyof EmployeeFormValues;
export type EmployeeErrors = Partial<Record<EmployeeField, string>>;

export function localCalendarDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year!, month! - 1, day);
  return date.getFullYear() === year && date.getMonth() === month! - 1 && date.getDate() === day;
}
function completedYears(birth: string, date: string): number {
  return Number(date.slice(0, 4)) - Number(birth.slice(0, 4)) - (date.slice(5) < birth.slice(5) ? 1 : 0);
}

export function validateEmployee(values: EmployeeFormValues, today = new Date()): { errors: EmployeeErrors; data: EmployeeRegistration | null } {
  const errors: EmployeeErrors = {};
  const firstName = values.firstName.trim(); const lastName = values.lastName.trim();
  const email = values.email.trim().toLowerCase(); const mobile = values.mobile.trim();
  const address = values.address.trim();
  for (const [field, value, required] of [['firstName', firstName, 'First name is required.'],
    ['lastName', lastName, 'Last name is required.']] as const) {
    if (!value) errors[field] = required;
    else if ([...value].length < 2 || [...value].length > 50) errors[field] = 'Name must contain 2 to 50 characters.';
    else if (!/^[\p{L} '\-]+$/u.test(value)) errors[field] = 'Enter a valid name.';
  }
  if (!email) errors.email = 'Email is required.';
  else if (email.length > 254 || !/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(email)) errors.email = 'Enter a valid email address.';
  if (!mobile) errors.mobile = 'Mobile number is required.';
  else if (!/^\d{10}$/.test(mobile)) errors.mobile = 'Enter a valid 10-digit mobile number.';
  if (!masterData.genders.includes(values.gender)) errors.gender = 'Select gender.';
  const dateOfBirth = values.dateOfBirth;
  const joiningDate = values.joiningDate;
  const localToday = localCalendarDate(today);
  if (!dateOfBirth) errors.dateOfBirth = 'Date of birth is required.';
  else if (!validDate(dateOfBirth)) errors.dateOfBirth = 'Enter a valid date.';
  else if (completedYears(dateOfBirth, localToday) < 18 || completedYears(dateOfBirth, localToday) > 65) {
    errors.dateOfBirth = 'Employee age must be between 18 and 65 years.';
  }
  if (!Object.hasOwn(masterData.departments, values.department)) errors.department = 'Select department.';
  if (!values.designation) errors.designation = 'Select designation.';
  else if (!masterData.departments[values.department]?.includes(values.designation)) errors.designation = 'Select a valid designation.';
  if (!joiningDate) errors.joiningDate = 'Joining date is required.';
  else if (!validDate(joiningDate)) errors.joiningDate = 'Enter a valid date.';
  else if (joiningDate > localToday) errors.joiningDate = 'Joining date cannot be in the future.';
  else if (validDate(dateOfBirth) && completedYears(dateOfBirth, joiningDate) < 18) errors.joiningDate = 'Employee must be at least 18 on joining date.';
  if (!masterData.employmentTypes.includes(values.employmentType)) errors.employmentType = 'Select employment type.';
  const salary = Number(values.salary);
  if (!values.salary.trim()) errors.salary = 'Salary is required.';
  else if (!Number.isFinite(salary) || salary < 1 || salary > 1000000) errors.salary = 'Salary must be between 1 and 1000000.';
  else if (!/^\d+(?:\.\d{1,2})?$/.test(values.salary.trim())) errors.salary = 'Salary can contain a maximum of two decimal places.';
  if (values.skills.some((skill) => !masterData.skills.includes(skill)) || new Set(values.skills).size !== values.skills.length) errors.skills = 'Select valid skills.';
  if (address.length > 250) errors.address = 'Address cannot exceed 250 characters.';
  if (!masterData.statuses.includes(values.status)) errors.status = 'Select status.';
  if (Object.keys(errors).length) return { errors, data: null };
  return { errors, data: {
    firstName, lastName, email, mobile, gender: values.gender as EmployeeRegistration['gender'], dateOfBirth,
    department: values.department, designation: values.designation, joiningDate,
    employmentType: values.employmentType as EmployeeRegistration['employmentType'], salary,
    skills: [...values.skills], address, status: values.status as EmployeeRegistration['status'], profilePhotoPath: null,
  } };
}

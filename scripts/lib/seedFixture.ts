import type { EmployeeFixture } from '../../src/models/employee.ts';

interface MasterData {
  departments: Record<string, readonly string[]>;
  employmentTypes: readonly string[];
  skills: readonly string[];
  genders: readonly string[];
  statuses: readonly string[];
}

export const fixtureFields = ['employeeId', 'firstName', 'lastName', 'email', 'mobile', 'gender',
  'dateOfBirth', 'department', 'designation', 'joiningDate', 'employmentType', 'salary', 'skills',
  'address', 'status', 'profilePhotoPath'] as const;

function calendarDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

function completedYears(birth: string, date: string): number {
  return Number(date.slice(0, 4)) - Number(birth.slice(0, 4)) - (date.slice(5) < birth.slice(5) ? 1 : 0);
}

export function validateSeedFixture(value: unknown, master: MasterData, today = new Date()): EmployeeFixture[] {
  if (!Array.isArray(value) || value.length !== 50) throw new Error('The seed fixture must contain exactly 50 employees.');
  const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const emails = new Set<string>();
  const departmentCounts: Record<string, number> = {};
  const inactiveCounts: Record<string, number> = {};
  const employmentCounts: Record<string, number> = {};
  const genders = new Set<string>();
  value.forEach((candidate: unknown, index: number) => {
    const fail = () => { throw new Error(`Invalid seed employee at position ${index + 1}. No writes were made.`); };
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return fail();
    const d = candidate as Record<string, unknown>;
    if (Object.keys(d).length !== fixtureFields.length || !fixtureFields.every((field) => Object.hasOwn(d, field))) return fail();
    const text = (field: string): string => typeof d[field] === 'string' ? d[field] as string : '';
    const validName = (name: string) => name === name.trim() && name.length >= 2 && name.length <= 50 && /^[\p{L} '\-]+$/u.test(name);
    const email = text('email');
    const department = text('department');
    const birth = calendarDate(d['dateOfBirth']);
    const joining = calendarDate(d['joiningDate']);
    const salary = d['salary'];
    if (d['employeeId'] !== `EMP${String(index + 1).padStart(4, '0')}`
      || !validName(text('firstName')) || !validName(text('lastName'))
      || email.length > 254 || email !== email.trim() || !/^[^\s/@]+@example\.com$/.test(email)
      || emails.has(email.toLowerCase()) || !/^\d{10}$/.test(text('mobile'))
      || !master.genders.includes(text('gender')) || !master.statuses.includes(text('status'))
      || !master.departments[department]?.includes(text('designation'))
      || !master.employmentTypes.includes(text('employmentType'))
      || !birth || !joining || joining > localToday || completedYears(birth, localToday) < 18
      || completedYears(birth, localToday) > 65 || completedYears(birth, joining) < 18
      || typeof salary !== 'number' || !Number.isFinite(salary) || salary < 1 || salary > 1000000
      || Math.abs(salary * 100 - Math.round(salary * 100)) > 0.00001
      || !Array.isArray(d['skills']) || d['skills'].length > master.skills.length
      || !d['skills'].every((skill: unknown) => typeof skill === 'string' && master.skills.includes(skill))
      || typeof d['address'] !== 'string' || d['address'].length > 250 || d['address'] !== d['address'].trim()
      || d['profilePhotoPath'] !== null) return fail();
    emails.add(email.toLowerCase());
    genders.add(text('gender'));
    departmentCounts[department] = (departmentCounts[department] ?? 0) + 1;
    if (d['status'] === 'Inactive') inactiveCounts[department] = (inactiveCounts[department] ?? 0) + 1;
    const employmentType = text('employmentType');
    employmentCounts[employmentType] = (employmentCounts[employmentType] ?? 0) + 1;
  });
  for (const [department, total, inactive] of [['IT', 20, 3], ['HR', 5, 1], ['Finance', 8, 1], ['Sales', 12, 2], ['Operations', 5, 1]] as const) {
    if (departmentCounts[department] !== total || inactiveCounts[department] !== inactive) {
      throw new Error(`Seed distribution does not match SRS for ${department}.`);
    }
  }
  for (const [type, total] of [['Full-time', 30], ['Part-time', 8], ['Contract', 8], ['Intern', 4]] as const) {
    if (employmentCounts[type] !== total) throw new Error(`Seed distribution does not match SRS for ${type}.`);
  }
  if (genders.size !== master.genders.length) throw new Error('Seed data must cover every supported gender.');
  return value as EmployeeFixture[];
}

import type { EmployeeFixture } from '../../models/employee.ts';

export interface DirectoryFilters { search: string; department: string; status: string; employmentType: string }
export const emptyDirectoryFilters = (): DirectoryFilters => ({ search: '', department: '', status: '', employmentType: '' });

export function filterEmployees<T extends Pick<EmployeeFixture, 'employeeId' | 'firstName' | 'lastName' | 'email' | 'department' | 'status' | 'employmentType'>>(
  employees: readonly T[], filters: DirectoryFilters,
): T[] {
  const search = filters.search.trim().toLowerCase();
  return employees.filter(employee => (!filters.department || employee.department === filters.department)
    && (!filters.status || employee.status === filters.status)
    && (!filters.employmentType || employee.employmentType === filters.employmentType)
    && (!search || [employee.employeeId, employee.firstName, employee.lastName,
      `${employee.firstName} ${employee.lastName}`, employee.email].some(value => value.toLowerCase().includes(search))));
}

export type SortColumn = 'employeeId' | 'name' | 'department' | 'salary' | 'joiningDate';
export type SortDirection = 'ascending' | 'descending';
export const pageSizes = [5, 10, 25, 50] as const;
const compareIds = (a: Pick<EmployeeFixture, 'employeeId'>, b: Pick<EmployeeFixture, 'employeeId'>) => Number(a.employeeId.slice(3)) - Number(b.employeeId.slice(3));
type SortableEmployee = Pick<EmployeeFixture, 'employeeId' | 'firstName' | 'lastName' | 'department' | 'salary' | 'joiningDate'>;
export function employeeComparator(column: SortColumn, direction: SortDirection) {
  return (a: SortableEmployee, b: SortableEmployee) => {
    let primary: number;
    if (column === 'employeeId') primary = compareIds(a, b);
    else if (column === 'salary') primary = a.salary - b.salary;
    else {
      const value = (employee: SortableEmployee) => column === 'name'
        ? `${employee.firstName} ${employee.lastName}`.toLowerCase() : employee[column].toLowerCase();
      primary = value(a).localeCompare(value(b), 'en');
    }
    return primary ? primary * (direction === 'ascending' ? 1 : -1) : compareIds(a, b);
  };
}

export function directoryPage<T extends Pick<EmployeeFixture, 'employeeId'>>(employees: readonly T[], requestedPage: number, pageSize = 10,
  compare: (a: T, b: T) => number = compareIds) {
  const sorted = [...employees].sort(compare);
  const pages = Math.ceil(sorted.length / pageSize);
  const page = Math.max(1, Math.min(requestedPage, pages || 1));
  return { rows: sorted.slice((page - 1) * pageSize, page * pageSize), page, pages,
    total: sorted.length, start: sorted.length ? (page - 1) * pageSize + 1 : 0,
    end: Math.min(page * pageSize, sorted.length) };
}

export function displayDate(value: string) {
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

export const displaySalary = (value: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 2,
}).format(value);

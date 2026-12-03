import type { DashboardEmployee } from '../../models/employee';
export type { DashboardEmployee } from '../../models/employee';

export function summarizeEmployees(employees: readonly DashboardEmployee[], departments: readonly string[]) {
  const counts = new Map(departments.map((department) => [department, 0]));
  let active = 0;
  for (const employee of employees) {
    counts.set(employee.department, (counts.get(employee.department) ?? 0) + 1);
    if (employee.status === 'Active') active++;
  }
  return {
    total: employees.length,
    active,
    inactive: employees.length - active,
    departmentCount: [...counts.values()].filter((count) => count > 0).length,
    departments: [...counts].map(([name, count]) => ({ name, count })),
    activePercentage: employees.length ? active / employees.length * 100 : 0,
    recent: [...employees].sort((left, right) => right.createdAt.seconds - left.createdAt.seconds
      || right.createdAt.nanoseconds - left.createdAt.nanoseconds
      || left.employeeId.localeCompare(right.employeeId)).slice(0, 5),
  };
}

export function employeeReadErrorMessage(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  if (code === 'permission-denied') return 'Access denied.';
  if (code === 'unavailable' || code === 'deadline-exceeded') return 'Unable to connect. Please try again.';
  return 'Unable to load employee information.';
}

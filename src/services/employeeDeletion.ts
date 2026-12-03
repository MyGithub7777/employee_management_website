import { doc, runTransaction, type Firestore } from 'firebase/firestore';
import type { Employee } from '../models/employee.ts';

export class EmployeeDeletionError extends Error {}

export function deletionErrorMessage(error: unknown): string {
  if (error instanceof EmployeeDeletionError) return error.message;
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  if (code === 'permission-denied' || code === 'unauthenticated') return 'Access denied.';
  if (code === 'unavailable' || code === 'deadline-exceeded') return 'Unable to connect. Please try again.';
  return 'Unable to delete employees. Please try again.';
}

export async function deleteEmployeesInDatabase(database: Firestore, employees: readonly Employee[]): Promise<void> {
  if (!employees.length || employees.length > 50 || new Set(employees.map(e => e.employeeId)).size !== employees.length
    || employees.some(e => !/^EMP\d{4,}$/.test(e.employeeId))) throw new EmployeeDeletionError('Select employees on the current page.');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new EmployeeDeletionError('Unable to connect. Please try again.');
  await runTransaction(database, async transaction => {
    // Read all selected records before writing so any failure preserves the entire selection.
    const records = [];
    for (const original of employees) {
      const ref = doc(database, 'employees', original.employeeId);
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists()) throw new EmployeeDeletionError('An employee no longer exists. Reload the directory before deleting.');
      const current = snapshot.data();
      if (!original.updatedAt.isEqual(current['updatedAt']) || !original.createdAt.isEqual(current['createdAt'])) {
        throw new EmployeeDeletionError('An employee was modified by another session. Reload the directory before deleting.');
      }
      const reservation = await transaction.get(doc(database, 'employeeEmails', current['email'] as string));
      if (!reservation.exists() || reservation.data()['employeeId'] !== original.employeeId
        || reservation.data()['normalizedEmail'] !== current['email']) {
        throw new EmployeeDeletionError('Employee email information is inconsistent. No employees were deleted.');
      }
      records.push({ ref, email: current['email'] as string });
    }
    for (const record of records) {
      transaction.delete(record.ref);
      transaction.delete(doc(database, 'employeeEmails', record.email));
    }
    // The employee counter is deliberately retained so deleted IDs are never reused.
  });
}

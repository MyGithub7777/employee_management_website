import { doc, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import type { Employee } from '../models/employee.ts';
import { validateEmployee, type EmployeeFormValues } from '../validators/employee.ts';
import { EmployeeRegistrationError } from './employeeRegistration.ts';

export async function updateEmployeeInDatabase(database: Firestore, original: Employee, values: EmployeeFormValues): Promise<string> {
  const { data, errors } = validateEmployee(values);
  if (!data) throw new EmployeeRegistrationError('validation', 'Correct the highlighted fields.', errors);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new EmployeeRegistrationError('unavailable', 'Unable to connect. Please try again.');
  }
  const employeeRef = doc(database, 'employees', original.employeeId);
  return runTransaction(database, async (transaction) => {
    const snapshot = await transaction.get(employeeRef);
    if (!snapshot.exists()) throw new EmployeeRegistrationError('not-found', 'Employee not found. This record may have been deleted.');
    const current = snapshot.data();
    if (!original.updatedAt.isEqual(current['updatedAt']) || !original.createdAt.isEqual(current['createdAt'])) {
      throw new EmployeeRegistrationError('conflict', 'This employee was modified by another session. Reload the latest record before saving.');
    }
    const emailChanged = data.email !== current['email'];
    const reservationRef = doc(database, 'employeeEmails', data.email);
    if (emailChanged && (await transaction.get(reservationRef)).exists()) {
      throw new EmployeeRegistrationError('duplicate-email', 'Email address already exists.', { email: 'Email address already exists.' });
    }
    const changed = Object.entries(data).some(([key, value]) => key !== 'profilePhotoPath'
      && (Array.isArray(value) ? JSON.stringify([...value].sort()) !== JSON.stringify([...(current[key] as string[])].sort()) : current[key] !== value));
    if (!changed) return original.employeeId;
    transaction.update(employeeRef, { ...data, profilePhotoPath: current['profilePhotoPath'], updatedAt: serverTimestamp() });
    if (emailChanged) {
      transaction.delete(doc(database, 'employeeEmails', current['email'] as string));
      transaction.set(reservationRef, { normalizedEmail: data.email, employeeId: original.employeeId, createdAt: serverTimestamp() });
    }
    return original.employeeId;
  });
}

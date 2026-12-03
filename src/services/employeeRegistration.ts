import { doc, getDocFromServer, runTransaction, serverTimestamp } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import { validateEmployee } from '../validators/employee.ts';
import type { EmployeeFormValues, EmployeeErrors } from '../validators/employee.ts';

export class EmployeeRegistrationError extends Error {
  readonly code: string;
  readonly fields: EmployeeErrors;
  constructor(code: string, message: string, fields: EmployeeErrors = {}) {
    super(message); this.name = 'EmployeeRegistrationError'; this.code = code; this.fields = fields;
  }
}

export function registrationErrorMessage(error: unknown): string {
  if (error instanceof EmployeeRegistrationError) return error.message;
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  if (code === 'permission-denied' || code === 'unauthenticated') return 'Access denied.';
  if (code === 'unavailable' || code === 'deadline-exceeded') return 'Unable to connect. Please try again.';
  return 'Unable to save employee information.';
}

export async function createEmployeeInDatabase(database: Firestore, values: EmployeeFormValues): Promise<string> {
  const { data, errors } = validateEmployee(values);
  if (!data) throw new EmployeeRegistrationError('validation', 'Correct the highlighted fields.', errors);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new EmployeeRegistrationError('unavailable', 'Unable to connect. Please try again.');
  }
  const counterRef = doc(database, 'counters', 'employeeCounter');
  const reservationRef = doc(database, 'employeeEmails', data.email);
  // runTransaction never queues an offline write; its result resolves only after commit.
  const duplicate = () => new EmployeeRegistrationError('duplicate-email', 'Email address already exists.', { email: 'Email address already exists.' });
  for (let attempt = 0; attempt < 3; attempt++) {
    let previousRead: number | undefined;
    try {
      return await runTransaction(database, async (transaction) => {
        const counter = await transaction.get(counterRef);
        const reservation = await transaction.get(reservationRef);
        if (reservation.exists()) throw duplicate();
        const previous = counter.exists() ? counter.data()['lastEmployeeNumber'] as unknown : 0;
        if (typeof previous !== 'number' || !Number.isSafeInteger(previous) || previous < 0 || previous >= Number.MAX_SAFE_INTEGER) {
          throw new EmployeeRegistrationError('invalid-counter', 'Unable to save employee information.');
        }
        const number = previous + 1;
        previousRead = previous;
        const employeeId = `EMP${String(number).padStart(4, '0')}`;
        const employeeRef = doc(database, 'employees', employeeId);
        if ((await transaction.get(employeeRef)).exists()) throw new EmployeeRegistrationError('id-conflict', 'Unable to save employee information.');
        transaction.set(employeeRef, { ...data, employeeId, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        transaction.set(reservationRef, { normalizedEmail: data.email, employeeId, createdAt: serverTimestamp() });
        if (counter.exists()) transaction.update(counterRef, { lastEmployeeNumber: number, updatedAt: serverTimestamp() });
        else transaction.set(counterRef, { lastEmployeeNumber: number, updatedAt: serverTimestamp() });
        return employeeId;
      });
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
      if (code !== 'permission-denied' || previousRead === undefined) throw error;
      // Rule checks may reject a stale counter before the backend reports an
      // optimistic transaction conflict. Retry only after an authorized server
      // read proves that another creation advanced it; never bypass a rule denial.
      let currentCounter; let currentReservation;
      try {
        currentCounter = await getDocFromServer(counterRef);
        currentReservation = await getDocFromServer(reservationRef);
      } catch { throw error; }
      if (currentReservation.exists()) throw duplicate();
      const currentNumber: unknown = currentCounter.data()?.['lastEmployeeNumber'];
      if (typeof currentNumber !== 'number' || currentNumber <= previousRead || attempt === 2) throw error;
    }
  }
  throw new EmployeeRegistrationError('contention', 'Unable to save employee information.');
}

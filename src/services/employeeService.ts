import { collection, onSnapshot, Timestamp } from 'firebase/firestore';
import { db } from '../config/firebaseConfig';
import { masterData } from '../constants/masterData';
import type { DashboardEmployee } from '../models/employee';

export type EmployeeSubscription = (
  onEmployees: (employees: DashboardEmployee[]) => void,
  onError: (error: unknown) => void,
) => () => void;

// A single unpaginated listener supplies every dashboard metric and chart.
export const subscribeDashboardEmployees: EmployeeSubscription = (onEmployees, onError) => {
  let unsubscribe = () => {};
  let failed = false;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  const clearDeadline = () => { clearTimeout(deadline); deadline = undefined; };
  const fail = (error: unknown) => {
    if (failed) return;
    failed = true;
    clearDeadline();
    unsubscribe();
    onError(error);
  };
  const awaitServer = () => {
    if (!deadline) deadline = setTimeout(() => fail({ code: 'deadline-exceeded' }), 10000);
  };
  awaitServer();
  unsubscribe = onSnapshot(collection(db, 'employees'), { includeMetadataChanges: true }, (snapshot) => {
    if (failed) return;
    if (snapshot.metadata.fromCache) {
      // Firestore can briefly fall back to cache while resetting a query after
      // a change. Allow reconnection, but never publish a cached result as fresh.
      awaitServer();
      return;
    }
    if (snapshot.metadata.hasPendingWrites) return;
    try {
      const employees = snapshot.docs.map((document): DashboardEmployee => {
        const data = document.data();
        if (data['employeeId'] !== document.id || !/^EMP\d{4,}$/.test(document.id)
          || typeof data['firstName'] !== 'string' || typeof data['lastName'] !== 'string'
          || typeof data['department'] !== 'string' || !Object.hasOwn(masterData.departments, data['department'])
          || (data['status'] !== 'Active' && data['status'] !== 'Inactive')
          || !(data['createdAt'] instanceof Timestamp)) throw new Error('Invalid employee document.');
        return { employeeId: document.id, firstName: data['firstName'], lastName: data['lastName'],
          department: data['department'], status: data['status'], createdAt: data['createdAt'] };
      });
      clearDeadline();
      onEmployees(employees);
    } catch (error) { fail(error); }
  }, fail);
  return () => { failed = true; clearDeadline(); unsubscribe(); };
};

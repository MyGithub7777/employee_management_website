import { collection, doc, onSnapshot, Timestamp, type DocumentData, type QuerySnapshot, type DocumentSnapshot } from 'firebase/firestore';
import { db } from '../config/firebaseConfig';
import type { Employee } from '../models/employee';

export function decodeEmployee(id: string, data: DocumentData): Employee {
  const strings = ['firstName', 'lastName', 'email', 'mobile', 'gender', 'dateOfBirth', 'department', 'designation', 'joiningDate', 'employmentType', 'address'];
  if (data['employeeId'] !== id || !/^EMP\d{4,}$/.test(id)
    || strings.some((field) => typeof data[field] !== 'string')
    || !Number.isFinite(data['salary']) || !Array.isArray(data['skills'])
    || !data['skills'].every((skill: unknown) => typeof skill === 'string')
    || !['Active', 'Inactive'].includes(data['status'])
    || !(data['createdAt'] instanceof Timestamp) || !(data['updatedAt'] instanceof Timestamp)
    || !(data['profilePhotoPath'] === null || typeof data['profilePhotoPath'] === 'string')) {
    throw new Error('Invalid employee document.');
  }
  return data as Employee;
}

// Publish only confirmed server snapshots, with a bounded wait and disposable retry.
function listen<T>(start: (next: (snapshot: QuerySnapshot | DocumentSnapshot) => void, fail: (error: unknown) => void) => () => void,
  decode: (snapshot: QuerySnapshot | DocumentSnapshot) => T, next: (value: T) => void, error: (error: unknown) => void) {
  let stopped = false;
  let unsubscribe = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => { stopped = true; clearTimeout(timer); unsubscribe(); };
  const fail = (reason: unknown) => { if (!stopped) { stop(); error(reason); } };
  const wait = () => { timer ??= setTimeout(() => fail({ code: 'deadline-exceeded' }), 10000); };
  wait();
  unsubscribe = start((snapshot) => {
    if (stopped) return;
    if (snapshot.metadata.fromCache) { wait(); return; }
    if (snapshot.metadata.hasPendingWrites) return;
    try { const value = decode(snapshot); clearTimeout(timer); timer = undefined; next(value); }
    catch (reason) { fail(reason); }
  }, fail);
  return stop;
}

export const subscribeEmployees = (next: (employees: Employee[]) => void, error: (error: unknown) => void) => listen(
  (onNext, onError) => onSnapshot(collection(db, 'employees'), { includeMetadataChanges: true }, onNext, onError),
  (snapshot) => (snapshot as QuerySnapshot).docs.map((record) => decodeEmployee(record.id, record.data())), next, error);

export const subscribeEmployee = (id: string, next: (employee: Employee | null) => void, error: (error: unknown) => void) => listen(
  (onNext, onError) => onSnapshot(doc(db, 'employees', id), { includeMetadataChanges: true }, onNext, onError),
  (snapshot) => { const record = snapshot as DocumentSnapshot; return record.exists() ? decodeEmployee(record.id, record.data()) : null; }, next, error);

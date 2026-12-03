import type { Timestamp } from 'firebase/firestore';

export interface EmployeeFixture {
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  gender: 'Male' | 'Female' | 'Other';
  dateOfBirth: string;
  department: string;
  designation: string;
  joiningDate: string;
  employmentType: 'Full-time' | 'Part-time' | 'Contract' | 'Intern';
  salary: number;
  skills: string[];
  address: string;
  status: 'Active' | 'Inactive';
  profilePhotoPath: string | null;
}

export interface Employee extends EmployeeFixture {
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type EmployeeRegistration = Omit<EmployeeFixture, 'employeeId' | 'profilePhotoPath'> & { profilePhotoPath: null };

export type DashboardEmployee = Pick<EmployeeFixture, 'employeeId' | 'firstName' | 'lastName' | 'department' | 'status'>
  & { createdAt: Pick<Timestamp, 'seconds' | 'nanoseconds'> };

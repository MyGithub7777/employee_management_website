import { db } from '../../config/firebaseConfig';
import { subscribeEmployee } from '../../services/employeeDirectory';
import { updateEmployeeInDatabase } from '../../services/employeeUpdate';
import { employeeReadErrorMessage } from '../dashboard/dashboardData';
import { mountEmployeeRegistration } from './addEmployeePage';

export function mountEmployeeEdit(container: HTMLElement, id: string, onSaved: (id: string) => void) {
  let destroyed = false;
  let generation = 0;
  let stop = () => {};
  let form: ReturnType<typeof mountEmployeeRegistration> | undefined;
  const load = () => {
    stop(); form?.destroy(); form = undefined;
    const current = ++generation;
    container.innerHTML = '<p role="status" data-testid="employee-edit-loading">Loading employee information…</p>';
    let received = false;
    stop = subscribeEmployee(id, (employee) => {
      if (destroyed || current !== generation || received) return;
      received = true;
      queueMicrotask(() => { if (current === generation) stop(); });
      if (!employee) {
        container.innerHTML = '<p data-testid="employee-not-found">Employee not found.</p><a href="#/employees">Back to Employees</a>';
        return;
      }
      container.innerHTML = '<button class="btn btn-outline-primary mb-3" type="button" data-testid="employee-reload">Reload latest record</button><div data-testid="employee-edit-form"></div>';
      const host = container.querySelector<HTMLElement>('[data-testid="employee-edit-form"]')!;
      form = mountEmployeeRegistration(host, onSaved, (values) => updateEmployeeInDatabase(db, employee, values), employee);
      container.querySelector('button')!.addEventListener('click', () => {
        void form?.canLeave().then((accepted) => { if (accepted && !destroyed) load(); });
      });
    }, (error) => {
      if (destroyed || current !== generation) return;
      container.innerHTML = '<div class="alert alert-danger"><p role="alert"></p><button class="btn btn-outline-danger" type="button" data-testid="employee-edit-retry">Retry</button></div>';
      container.querySelector('p')!.textContent = employeeReadErrorMessage(error);
      container.querySelector('button')!.addEventListener('click', load);
    });
  };
  load();
  return { canLeave: () => form?.canLeave() ?? Promise.resolve(true), destroy() { destroyed = true; generation++; stop(); form?.destroy(); } };
}

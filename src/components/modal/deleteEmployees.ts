import type { Employee } from '../../models/employee';
import { deletionErrorMessage } from '../../services/employeeDeletion';

export function createDeleteConfirmation() {
  let dialog: HTMLDialogElement | undefined;
  let finish: ((accepted: boolean) => void) | undefined;
  let pending: Promise<boolean> | undefined;
  let busy = false;
  return {
    ask(employees: readonly Employee[], remove: () => Promise<void>): Promise<boolean> {
      if (pending) return pending;
      const previousFocus = document.activeElement;
      dialog = document.createElement('dialog'); dialog.className = 'discard-dialog';
      dialog.dataset.testid = 'delete-employees-dialog';
      dialog.setAttribute('aria-labelledby', 'delete-heading'); dialog.setAttribute('aria-describedby', 'delete-description');
      dialog.innerHTML = `<h2 class="h5" id="delete-heading"></h2><div id="delete-description"><p data-testid="delete-summary"></p><p data-testid="delete-identity" class="text-break"></p><p>This action cannot be undone.</p></div>
        <p role="alert" class="text-danger" data-testid="delete-error" hidden></p><p role="status" data-testid="delete-status"></p>
        <div class="d-flex flex-wrap justify-content-end gap-2"><button type="button" class="btn btn-outline-secondary" autofocus data-testid="delete-cancel">Cancel</button><button type="button" class="btn btn-danger" data-testid="delete-confirm">Delete</button></div>`;
      dialog.querySelector('h2')!.textContent = employees.length === 1 ? 'Delete Employee' : 'Delete Employees';
      dialog.querySelector('[data-testid="delete-summary"]')!.textContent = employees.length === 1
        ? 'Are you sure you want to delete the following employee?' : `Are you sure you want to delete ${employees.length} selected employees?`;
      const employee = employees[0]!;
      dialog.querySelector<HTMLElement>('[data-testid="delete-identity"]')!.innerText = employees.length === 1
        ? `${employee.firstName} ${employee.lastName}\nEmployee ID: ${employee.employeeId}\nDepartment: ${employee.department}`
        : employees.map(e => e.employeeId).join(', ');
      const activeDialog = dialog;
      const cancel = dialog.querySelector<HTMLButtonElement>('[data-testid="delete-cancel"]')!;
      const confirm = dialog.querySelector<HTMLButtonElement>('[data-testid="delete-confirm"]')!;
      pending = new Promise(resolve => { finish = accepted => {
        finish = undefined; pending = undefined; dialog?.remove(); dialog = undefined; busy = false;
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
        resolve(accepted);
      }; });
      cancel.addEventListener('click', () => { if (!busy) finish?.(false); });
      dialog.addEventListener('cancel', event => { event.preventDefault(); if (!busy) finish?.(false); });
      confirm.addEventListener('click', () => {
        if (busy || !finish) return;
        busy = true; cancel.disabled = true; confirm.disabled = true; activeDialog.setAttribute('aria-busy', 'true');
        const error = activeDialog.querySelector<HTMLElement>('[data-testid="delete-error"]')!; error.hidden = true;
        activeDialog.querySelector('[data-testid="delete-status"]')!.textContent = 'Deleting employees…';
        void remove().then(() => { if (dialog === activeDialog) finish?.(true); }).catch(reason => {
          if (dialog !== activeDialog) return;
          error.textContent = deletionErrorMessage(reason); error.hidden = false;
        }).finally(() => {
          if (dialog !== activeDialog) return;
          busy = false; cancel.disabled = false; confirm.disabled = false; activeDialog.removeAttribute('aria-busy');
          activeDialog.querySelector('[data-testid="delete-status"]')!.textContent = '';
        });
      });
      document.body.append(dialog); dialog.showModal();
      return pending;
    },
    destroy() { finish?.(false); },
  };
}

import { version } from '../../../package.json';
import type { Administrator } from '../../models/user';
import { environment } from '../../config/environment';
import { auth } from '../../config/firebaseConfig';
import { resetAllowed, resetDemoData, type ResetSummary } from '../../services/demoReset';

export function mountSettings(container: HTMLElement, user: Administrator, onLogout: () => void,
  reset: () => Promise<ResetSummary> = () => resetDemoData(environment, auth.currentUser)) {
  let busy = false; let destroyed = false; let dialog: HTMLDialogElement | undefined;
  container.innerHTML = `<section class="card"><div class="card-body p-4"><h2 class="h5">Account and application</h2>
    <dl class="employee-details-grid" data-testid="settings-information"></dl>
    <button class="btn btn-outline-primary mt-3" type="button" data-testid="settings-logout">Logout</button></div></section>
    <section class="card mt-4"><div class="card-body p-4"><h2 class="h5">Test data</h2>
    <p data-testid="settings-reset-description"></p><button class="btn btn-outline-danger" type="button" data-testid="reset-demo-data-button" hidden>Reset Demo Data</button>
    <p class="mt-3 mb-0" role="status" data-testid="reset-summary" hidden></p></div></section>`;
  const list = container.querySelector('dl')!;
  for (const [key, label, value] of [['name', 'Administrator', user.displayName], ['email', 'Email', user.email], ['role', 'Role', user.role],
    ['version', 'Application version', version], ['environment', 'Environment', environment.name.toUpperCase()]] as const) {
    const group = document.createElement('div'); const term = document.createElement('dt'); term.textContent = label;
    const definition = document.createElement('dd'); definition.textContent = value; definition.dataset.testid = `settings-${key}`;
    group.append(term, definition); list.append(group);
  }
  const resetButton = container.querySelector<HTMLButtonElement>('[data-testid="reset-demo-data-button"]')!;
  const enabled = resetAllowed(environment);
  resetButton.hidden = !enabled;
  container.querySelector('[data-testid="settings-reset-description"]')!.textContent = enabled
    ? 'Restore the original 50 fictional employees. Current test employee records will be replaced. Your account and session are retained.'
    : 'Test-data reset is unavailable in this environment.';
  container.querySelector('[data-testid="settings-logout"]')!.addEventListener('click', onLogout);
  resetButton.addEventListener('click', () => {
    if (dialog || busy || !enabled) return;
    dialog = document.createElement('dialog'); dialog.className = 'discard-dialog'; dialog.dataset.testid = 'reset-demo-data-dialog';
    dialog.setAttribute('aria-labelledby', 'reset-heading'); dialog.setAttribute('aria-describedby', 'reset-description');
    dialog.innerHTML = `<h2 id="reset-heading" class="h5">Reset Demo Data?</h2><p id="reset-description">Replace all current test employees with the original 50 employees? This action cannot be undone.</p>
      <p class="text-danger" role="alert" data-testid="reset-error" hidden></p><p role="status" data-testid="reset-status"></p>
      <div class="d-flex flex-wrap justify-content-end gap-2"><button class="btn btn-outline-secondary" type="button" autofocus data-testid="reset-cancel">Cancel</button><button class="btn btn-danger" type="button" data-testid="reset-confirm">Reset Demo Data</button></div>`;
    const activeDialog = dialog;
    const cancel = dialog.querySelector<HTMLButtonElement>('[data-testid="reset-cancel"]')!;
    const confirm = dialog.querySelector<HTMLButtonElement>('[data-testid="reset-confirm"]')!;
    const close = () => { if (!busy) { dialog?.remove(); dialog = undefined; resetButton.focus(); } };
    cancel.addEventListener('click', close);
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    confirm.addEventListener('click', () => {
      if (busy) return;
      busy = true; cancel.disabled = true; confirm.disabled = true; activeDialog.setAttribute('aria-busy', 'true');
      const error = activeDialog.querySelector<HTMLElement>('[data-testid="reset-error"]')!; error.hidden = true;
      activeDialog.querySelector('[data-testid="reset-status"]')!.textContent = 'Restoring test data…';
      container.querySelector<HTMLElement>('[data-testid="reset-summary"]')!.hidden = true;
      void reset().then(result => {
        if (destroyed) return;
        const summary = container.querySelector<HTMLElement>('[data-testid="reset-summary"]')!;
        summary.textContent = `Reset complete: replaced ${result.removed} employee records; restored ${result.restored} employees and ${result.emailReservations} email reservations. Employee counter: ${result.lastEmployeeNumber}.`;
        summary.hidden = false;
        busy = false; close();
      }).catch(reason => {
        if (destroyed) return;
        error.textContent = reason instanceof Error && /^(Access denied\.|Reset |Unable to prepare)/.test(reason.message)
          ? reason.message : 'Unable to reset test data. Check the emulator connection and retry.';
        error.hidden = false;
      }).finally(() => {
        busy = false;
        if (destroyed || dialog !== activeDialog) return;
        cancel.disabled = false; confirm.disabled = false; activeDialog.removeAttribute('aria-busy');
        activeDialog.querySelector('[data-testid="reset-status"]')!.textContent = '';
      });
    });
    document.body.append(dialog); dialog.showModal();
  });
  const beforeUnload = (event: BeforeUnloadEvent) => { if (busy) { event.preventDefault(); event.returnValue = ''; } };
  window.addEventListener('beforeunload', beforeUnload);
  return { canLeave: () => Promise.resolve(!busy), destroy() { destroyed = true; dialog?.remove(); window.removeEventListener('beforeunload', beforeUnload); } };
}

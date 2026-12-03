export function createDiscardConfirmation() {
  let dialog: HTMLDialogElement | undefined;
  let pending: Promise<boolean> | undefined;
  let finish: ((accepted: boolean) => void) | undefined;
  return {
    ask(): Promise<boolean> {
      if (pending) return pending;
      const previousFocus = document.activeElement;
      dialog = document.createElement('dialog');
      dialog.className = 'discard-dialog';
      dialog.dataset.testid = 'discard-changes-dialog';
      dialog.setAttribute('aria-labelledby', 'discard-heading');
      dialog.setAttribute('aria-describedby', 'discard-description');
      dialog.innerHTML = `<h2 class="h5" id="discard-heading">Discard changes?</h2>
        <p id="discard-description">You have unsaved changes. Discard changes?</p>
        <form method="dialog" class="d-flex flex-wrap justify-content-end gap-2">
          <button class="btn btn-outline-secondary" value="cancel" autofocus data-testid="discard-cancel">Keep editing</button>
          <button class="btn btn-danger" value="discard" data-testid="discard-confirm">Discard changes</button>
        </form>`;
      document.body.append(dialog);
      pending = new Promise<boolean>((resolve) => {
        finish = (accepted) => {
          if (!finish) return;
          finish = undefined;
          dialog?.remove(); dialog = undefined; pending = undefined;
          if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
          resolve(accepted);
        };
      });
      dialog.addEventListener('close', () => finish?.(dialog?.returnValue === 'discard'), { once: true });
      dialog.showModal();
      return pending;
    },
    destroy() { finish?.(false); },
  };
}

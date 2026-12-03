export function createNotifier(host: HTMLElement) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clear = () => { clearTimeout(timer); host.replaceChildren(); };
  return {
    show(message: string, kind: 'success' | 'error' = 'success') {
      clear();
      const alert = document.createElement('div');
      alert.className = `alert alert-${kind === 'success' ? 'success' : 'danger'} d-flex align-items-center justify-content-between gap-3`;
      alert.setAttribute('role', kind === 'success' ? 'status' : 'alert');
      alert.dataset.testid = `${kind}-toast`;
      const text = document.createElement('span'); text.textContent = message;
      const close = document.createElement('button'); close.type = 'button'; close.className = 'btn-close';
      close.setAttribute('aria-label', 'Dismiss notification'); close.addEventListener('click', clear);
      alert.append(text, close); host.append(alert);
      if (kind === 'success') timer = setTimeout(clear, 5000);
    },
    destroy: clear,
  };
}

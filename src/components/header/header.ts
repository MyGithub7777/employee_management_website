import type { Administrator } from '../../models/user';

export function createHeader(user: Administrator): HTMLElement {
  const header = document.createElement('header');
  header.className = 'app-header';
  header.dataset.testid = 'app-header';
  header.innerHTML = `
    <a class="app-brand" href="#/dashboard" data-testid="app-brand">
      <span class="brand-mark" aria-hidden="true">E</span><span>EMS Portal</span>
    </a>
    <div class="header-account">
      <span class="account-avatar" aria-hidden="true">A</span>
      <div class="account-details">
        <span class="account-name" data-testid="header-user-name"></span>
        <span class="account-email" data-testid="header-user-email"></span>
      </div>
    </div>
    <button class="btn btn-outline-secondary sidebar-toggle" type="button" aria-controls="app-sidebar"
      aria-expanded="false" data-testid="sidebar-toggle">Menu</button>`;
  updateHeader(header, user);
  return header;
}

export function updateHeader(header: HTMLElement, user: Administrator): void {
  header.querySelector<HTMLElement>('[data-testid="header-user-name"]')!.textContent = user.displayName;
  header.querySelector<HTMLElement>('[data-testid="header-user-email"]')!.textContent = user.email;
  header.querySelector<HTMLElement>('.account-avatar')!.textContent = user.displayName.trim().charAt(0).toUpperCase() || 'A';
}

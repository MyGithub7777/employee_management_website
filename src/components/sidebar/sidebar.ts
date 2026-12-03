import { navigation } from '../../constants/navigation';

export function createSidebar(onLogout: () => void): HTMLElement {
  const sidebar = document.createElement('aside');
  sidebar.id = 'app-sidebar';
  sidebar.className = 'app-sidebar';
  sidebar.dataset.testid = 'app-sidebar';
  sidebar.innerHTML = `
    <p class="sidebar-label" id="navigation-label">Main menu</p>
    <nav aria-labelledby="navigation-label" data-testid="primary-navigation">
      <ul class="sidebar-links"></ul>
    </nav>
    <div class="sidebar-bottom">
      <p class="sidebar-context">Employee Management System</p>
      <button class="sidebar-logout" type="button" data-testid="logout-button">Logout</button>
    </div>`;
  const list = sidebar.querySelector<HTMLUListElement>('ul')!;
  for (const item of navigation) {
    const entry = document.createElement('li');
    const link = document.createElement('a');
    link.href = `#${item.path}`;
    link.textContent = item.label;
    link.dataset.testid = item.testId;
    entry.append(link);
    list.append(entry);
  }
  sidebar.querySelector<HTMLButtonElement>('[data-testid="logout-button"]')!.addEventListener('click', onLogout);
  return sidebar;
}

export function updateActiveNavigation(sidebar: HTMLElement, activePath: string | null): void {
  for (const link of sidebar.querySelectorAll<HTMLAnchorElement>('nav a')) {
    const active = link.hash === `#${activePath}`;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

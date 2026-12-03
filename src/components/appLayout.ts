import { version } from '../../package.json';
import type { Administrator } from '../models/user';
import type { ApplicationRoute } from '../constants/navigation';
import { createHeader, updateHeader } from './header/header';
import { createSidebar, updateActiveNavigation } from './sidebar/sidebar';
import { mountDashboard } from '../pages/dashboard/dashboardPage';
import { mountEmployeeRegistration } from '../pages/employees/addEmployeePage';
import { createNotifier } from './notification/notification';
import { createDirectoryState, mountEmployeeDirectory, mountEmployeeDetails } from '../pages/employees/directoryPage';
import { mountEmployeeEdit } from '../pages/employees/editEmployeePage';
import { mountSettings } from '../pages/settings/settingsPage';

export function createApplicationLayout(root: HTMLElement, user: Administrator, onLogout: () => void) {
  root.className = 'app-root';
  root.removeAttribute('role');
  root.innerHTML = '<a class="skip-link" href="#main-content" data-testid="skip-to-content">Skip to content</a>';
  const shell = document.createElement('div');
  shell.className = 'app-shell';
  shell.dataset.testid = 'app-layout';
  const header = createHeader(user);
  const sidebar = createSidebar(onLogout);
  const main = document.createElement('main');
  main.id = 'main-content';
  main.tabIndex = -1;
  main.className = 'app-content';
  main.innerHTML = `
    <div class="page-introduction">
      <p class="page-eyebrow">Employee Management System</p>
      <h1 data-testid="page-heading" tabindex="-1"></h1>
      <p class="text-body-secondary" data-testid="signed-in-user"></p>
    </div>
    <div data-testid="notification-region"></div>
    <div data-testid="page-content"></div>`;
  const footer = document.createElement('footer');
  footer.className = 'app-footer';
  footer.dataset.testid = 'app-footer';
  footer.innerHTML = '<span>Employee Management System</span><span data-testid="app-version"></span>';
  footer.querySelector<HTMLElement>('[data-testid="app-version"]')!.textContent = `v${version}`;
  shell.append(header, sidebar, main, footer);
  root.append(shell);

  const toggle = header.querySelector<HTMLButtonElement>('[data-testid="sidebar-toggle"]')!;
  const desktop = window.matchMedia('(min-width: 992px)');
  let menuOpen = false;
  const setMenu = (open: boolean) => {
    menuOpen = open && !desktop.matches;
    sidebar.hidden = !desktop.matches && !menuOpen;
    toggle.setAttribute('aria-expanded', String(!sidebar.hidden));
    toggle.textContent = menuOpen ? 'Close menu' : 'Menu';
  };
  const onToggle = () => setMenu(!menuOpen);
  const onResize = () => {
    const focusWasInSidebar = sidebar.contains(document.activeElement);
    setMenu(false);
    if (!desktop.matches && focusWasInSidebar) toggle.focus();
  };
  const onKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && menuOpen) { setMenu(false); toggle.focus(); }
  };
  const onNavigation = (event: MouseEvent) => {
    if ((event.target as Element).closest('a')) {
      setMenu(false);
      main.querySelector<HTMLElement>('h1')!.focus();
    }
  };
  toggle.addEventListener('click', onToggle);
  sidebar.addEventListener('click', onNavigation);
  root.addEventListener('keydown', onKeydown);
  desktop.addEventListener('change', onResize);
  // A skip link targets content without changing the application's hash route.
  const skip = root.querySelector<HTMLAnchorElement>('.skip-link')!;
  skip.addEventListener('click', (event) => { event.preventDefault(); main.focus(); });
  setMenu(false);

  const pageContent = main.querySelector<HTMLElement>('[data-testid="page-content"]')!;
  const notifier = createNotifier(main.querySelector<HTMLElement>('[data-testid="notification-region"]')!);
  let currentPath: string | undefined;
  let disposePage: (() => void) | undefined;
  let canLeavePage: (() => Promise<boolean>) | undefined;
  const directoryState = createDirectoryState();

  return {
    update(profile: Administrator, route: ApplicationRoute, focusHeading = false) {
      updateHeader(header, profile);
      updateActiveNavigation(sidebar, route.activePath);
      const heading = main.querySelector<HTMLElement>('[data-testid="page-heading"]')!;
      heading.textContent = route.title;
      main.querySelector<HTMLElement>('[data-testid="signed-in-user"]')!.textContent = `Welcome, ${profile.displayName}`;
      if (currentPath !== route.path) {
        disposePage?.();
        disposePage = undefined;
        canLeavePage = undefined;
        currentPath = route.path;
        if (route.path === '/dashboard') disposePage = mountDashboard(pageContent);
        else if (route.path === '/settings') {
          const settings = mountSettings(pageContent, profile, onLogout);
          disposePage = settings.destroy; canLeavePage = settings.canLeave;
        }
        else if (route.path === '/employees') disposePage = mountEmployeeDirectory(pageContent, directoryState, undefined, notifier.show);
        else if (route.path.startsWith('/employees/view/')) disposePage = mountEmployeeDetails(pageContent, route.path.split('/').at(-1)!);
        else if (route.path.startsWith('/employees/edit/')) {
          const editor = mountEmployeeEdit(pageContent, route.path.split('/').at(-1)!, () => {
            notifier.show('Employee updated successfully.'); location.hash = '/employees';
          });
          disposePage = editor.destroy; canLeavePage = editor.canLeave;
        }
        else if (route.path === '/employees/add') {
          const registration = mountEmployeeRegistration(pageContent, () => {
            notifier.show('Employee added successfully.');
            location.hash = '/employees';
          });
          disposePage = registration.destroy; canLeavePage = registration.canLeave;
        }
        else {
          pageContent.innerHTML = `<section class="card page-placeholder" aria-labelledby="placeholder-title">
            <div class="card-body p-4 p-lg-5">
              <h2 class="h5" id="placeholder-title"></h2>
              <p class="text-body-secondary mb-0" data-testid="page-description"></p>
              <a href="#/dashboard" class="btn btn-primary mt-3" data-testid="return-dashboard" hidden>Return to Dashboard</a>
            </div></section>`;
          pageContent.querySelector<HTMLElement>('#placeholder-title')!.textContent = route.found ? `${route.title} workspace` : 'We could not find that page';
          pageContent.querySelector<HTMLElement>('[data-testid="page-description"]')!.textContent = route.found
            ? 'This workspace is ready for its next implementation. Application features will be added separately.'
            : 'The requested address does not match an application page. Use the menu or return to Dashboard.';
          pageContent.querySelector<HTMLElement>('[data-testid="return-dashboard"]')!.hidden = route.found;
        }
      }
      document.title = `${route.title} | Employee Management System`;
      root.dataset.route = route.path;
      setMenu(false);
      if (focusHeading) heading.focus();
    },
    canLeave() { return canLeavePage?.() ?? Promise.resolve(true); },
    notify: notifier.show,
    destroy() { disposePage?.(); notifier.destroy(); desktop.removeEventListener('change', onResize); root.removeEventListener('keydown', onKeydown); },
  };
}

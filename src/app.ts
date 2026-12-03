import { environment } from './config/environment';
import type { Administrator } from './models/user';
import { logout, observeSession } from './services/authService';
import { renderLogin, showAuthenticationMessage } from './pages/login/loginPage';
import { createApplicationLayout } from './components/appLayout';
import { resolveRoute } from './constants/navigation';

export function startApplication(root: HTMLElement): void {
  root.dataset.environment = environment.name;
  let user: Administrator | null = null;
  let displayedUser: string | null | undefined;
  let layout: ReturnType<typeof createApplicationLayout> | undefined;
  const onLogout = async () => {
    if (layout && !await layout.canLeave()) return;
    user = null;
    render();
    void logout().then(() => showAuthenticationMessage(root, 'Logged out successfully.'))
      .catch(() => showAuthenticationMessage(root, 'Unable to log out. Please try again.'));
  };
  const render = (message?: string) => {
    if (!user) {
      if (location.hash !== '#/login') location.replace('#/login');
      layout?.destroy();
      layout = undefined;
      root.className = 'container py-5';
      root.setAttribute('role', 'main');
      delete root.dataset.route;
      document.title = 'Login | Employee Management System';
      if (displayedUser !== null) renderLogin(root);
      displayedUser = null;
      if (message) showAuthenticationMessage(root, message);
      return;
    }
    if (!location.hash || location.hash === '#/login') location.replace('#/dashboard');
    const route = resolveRoute(location.hash);
    const routeChanged = root.dataset.route !== route.path;
    if (!layout || displayedUser !== user.uid) {
      layout?.destroy();
      layout = createApplicationLayout(root, user, onLogout);
    }
    displayedUser = user.uid;
    layout.update(user, route, routeChanged);
  };
  let checkingSession = true;
  observeSession((profile, message, status) => {
    user = profile;
    checkingSession = status === 'checking';
    if (checkingSession) {
      layout?.destroy();
      layout = undefined;
      displayedUser = undefined;
      root.className = 'container py-5';
      root.setAttribute('role', 'main');
      root.innerHTML = '<p role="status" data-testid="session-loading">Checking your session…</p>';
      return;
    }
    render(message);
  });
  let navigationPending = false;
  window.addEventListener('hashchange', () => {
    if (checkingSession || navigationPending) return;
    void (async () => {
      navigationPending = true;
      const previous = root.dataset.route;
      const currentLayout = layout;
      try {
        if (previous && location.hash !== `#${previous}` && currentLayout && !await currentLayout.canLeave()) {
          if (layout === currentLayout && user) history.replaceState(history.state, '', `#${previous}`);
          return;
        }
        if (!checkingSession) render();
      } finally { navigationPending = false; }
    })().catch(() => layout?.notify('Something went wrong. Please try again.', 'error'));
  });
}

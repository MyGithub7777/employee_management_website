import { login } from '../../services/authService';
import { validateLogin } from '../../validators/login';

export function renderLogin(root: HTMLElement): void {
  root.innerHTML = `
    <section class="card shadow-sm login-card mx-auto" aria-labelledby="login-heading">
      <div class="card-body p-4 p-sm-5">
        <h1 id="login-heading" class="h3 mb-2">EMS Portal</h1>
        <p class="text-body-secondary mb-4">Sign in to your account</p>
        <div id="auth-message" class="alert alert-danger" role="alert" data-testid="auth-error" hidden></div>
        <form id="login-form" novalidate data-testid="login-form">
          <div class="mb-3">
            <label for="login-email" class="form-label">Email address <span aria-hidden="true">*</span></label>
            <input id="login-email" class="form-control" type="email" autocomplete="username" required
              aria-describedby="email-error" data-testid="login-email" />
            <div id="email-error" class="invalid-feedback" data-testid="login-email-error"></div>
          </div>
          <div class="mb-3">
            <label for="login-password" class="form-label">Password <span aria-hidden="true">*</span></label>
            <div class="input-group">
              <input id="login-password" class="form-control" type="password" autocomplete="current-password"
                required aria-describedby="password-error" data-testid="login-password" />
              <button type="button" id="password-toggle" class="btn btn-outline-secondary"
                aria-controls="login-password" aria-pressed="false" data-testid="toggle-password">Show password</button>
            </div>
            <div id="password-error" class="invalid-feedback d-block" data-testid="login-password-error"></div>
          </div>
          <div class="form-check mb-4">
            <input id="remember-me" class="form-check-input" type="checkbox" data-testid="remember-me" />
            <label for="remember-me" class="form-check-label">Remember me</label>
          </div>
          <button type="submit" class="btn btn-primary w-100" data-testid="login-button">Login</button>
          <p class="mt-3 mb-0" role="status" aria-live="polite" data-testid="auth-status"></p>
        </form>
      </div>
    </section>`;
  const form = root.querySelector<HTMLFormElement>('#login-form')!;
  const email = root.querySelector<HTMLInputElement>('#login-email')!;
  const password = root.querySelector<HTMLInputElement>('#login-password')!;
  const remember = root.querySelector<HTMLInputElement>('#remember-me')!;
  const toggle = root.querySelector<HTMLButtonElement>('#password-toggle')!;
  const button = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const status = root.querySelector<HTMLElement>('[data-testid="auth-status"]')!;
  let pending = false;

  const validate = () => {
    const errors = validateLogin(email.value, password.value);
    for (const [input, errorId, message] of [[email, '#email-error', errors.email],
      [password, '#password-error', errors.password]] as const) {
      input.classList.toggle('is-invalid', Boolean(message));
      input.setAttribute('aria-invalid', String(Boolean(message)));
      root.querySelector<HTMLElement>(errorId)!.textContent = message ?? '';
    }
    return errors;
  };
  toggle.addEventListener('click', () => {
    const visible = password.type === 'password';
    password.type = visible ? 'text' : 'password';
    toggle.textContent = visible ? 'Hide password' : 'Show password';
    toggle.setAttribute('aria-pressed', String(visible));
  });
  form.addEventListener('input', () => {
    if (form.querySelector('[aria-invalid="true"]')) validate();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (pending) return;
    const errors = validate();
    if (errors.email || errors.password) { (errors.email ? email : password).focus(); return; }
    pending = true;
    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    status.textContent = 'Signing in…';
    showAuthenticationMessage(root);
    void login(email.value, password.value, remember.checked).catch((error: unknown) => {
      if (form.isConnected) showAuthenticationMessage(root, error instanceof Error ? error.message : 'Unable to connect. Please try again.');
    }).finally(() => {
      pending = false;
      button.disabled = false;
      form.removeAttribute('aria-busy');
      status.textContent = '';
    });
  });
}

export function showAuthenticationMessage(root: HTMLElement, message?: string): void {
  const alert = root.querySelector<HTMLElement>('#auth-message');
  if (alert) { alert.textContent = message ?? ''; alert.hidden = !message; }
}

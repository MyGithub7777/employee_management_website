import 'bootstrap/dist/css/bootstrap.min.css';
import './styles/main.css';

const app = document.querySelector<HTMLElement>('#app');

if (!app) {
  throw new Error('The application root element is missing.');
}

void import('./app').then(({ startApplication }) => startApplication(app)).catch(() => {
  app.replaceChildren();
  const message = document.createElement('p');
  message.setAttribute('role', 'alert');
  message.dataset.testid = 'configuration-error';
  message.textContent = 'Unable to start EMS. Check the environment configuration and reload.';
  app.append(message);
});

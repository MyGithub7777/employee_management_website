import { masterData } from '../../constants/masterData';
import { subscribeDashboardEmployees } from '../../services/employeeService';
import type { EmployeeSubscription } from '../../services/employeeService';
import { employeeReadErrorMessage, summarizeEmployees } from './dashboardData';
import type { DashboardEmployee } from './dashboardData';

export function mountDashboard(container: HTMLElement, subscribe: EmployeeSubscription = subscribeDashboardEmployees): () => void {
  container.innerHTML = `
    <section class="dashboard" data-testid="dashboard" aria-label="Employee dashboard" aria-busy="true">
      <div class="dashboard-toolbar">
        <p class="text-body-secondary mb-0">An overview of your workforce</p>
        <div class="dashboard-actions">
          <a href="#/employees" class="btn btn-outline-primary" data-testid="dashboard-view-employees">View Employees</a>
          <a href="#/employees/add" class="btn btn-primary" data-testid="employee-add-button">Add Employee</a>
        </div>
      </div>
      <p role="status" class="dashboard-feedback" data-testid="dashboard-loading">Loading employee information…</p>
      <div class="alert alert-danger dashboard-feedback" data-testid="dashboard-error" hidden>
        <p role="alert" data-testid="dashboard-error-message"></p>
        <button class="btn btn-outline-danger" type="button" data-testid="dashboard-retry">Retry</button>
      </div>
      <div data-testid="dashboard-content" hidden>
        <div class="dashboard-metrics">
          <article class="card dashboard-metric"><div class="card-body"><h2>Total employees</h2><p data-testid="dashboard-total-employees">0</p></div></article>
          <article class="card dashboard-metric"><div class="card-body"><h2>Active employees</h2><p data-testid="dashboard-active-employees">0</p></div></article>
          <article class="card dashboard-metric"><div class="card-body"><h2>Inactive employees</h2><p data-testid="dashboard-inactive-employees">0</p></div></article>
          <article class="card dashboard-metric"><div class="card-body"><h2>Departments</h2><p data-testid="dashboard-departments">0</p></div></article>
        </div>
        <div class="dashboard-charts">
          <section class="card" aria-labelledby="department-chart-title"><div class="card-body p-4">
            <h2 class="h5" id="department-chart-title">Employees by department</h2>
            <p class="chart-caption">Employee count across departments</p>
            <ul class="department-chart" data-testid="dashboard-department-chart"></ul>
          </div></section>
          <section class="card" aria-labelledby="status-chart-title"><div class="card-body p-4">
            <h2 class="h5" id="status-chart-title">Employment status</h2>
            <p class="chart-caption">Active and inactive distribution</p>
            <div class="status-visual">
              <div class="status-donut" aria-hidden="true" data-testid="dashboard-status-chart"><div><strong data-testid="dashboard-chart-total"></strong><span>employees</span></div></div>
              <ul class="status-legend" data-testid="dashboard-status-legend"></ul>
            </div>
          </div></section>
        </div>
        <section class="card" aria-labelledby="recent-employees-title"><div class="card-body p-4">
          <h2 class="h5" id="recent-employees-title">Recent employees</h2>
          <p class="chart-caption">Five most recently created records</p>
          <p class="mb-0" data-testid="dashboard-empty" hidden>No employees found.</p>
          <div class="table-responsive" data-testid="dashboard-recent-table-container">
            <table class="table align-middle mb-0" data-testid="dashboard-recent-table">
              <caption class="visually-hidden">Recently created employees, newest first. Equal timestamps are ordered by employee ID.</caption>
              <thead><tr><th scope="col">Employee</th><th scope="col">Department</th><th scope="col">Status</th><th scope="col">Created</th></tr></thead>
              <tbody data-testid="dashboard-recent-employees"></tbody>
            </table>
          </div>
        </div></section>
      </div>
    </section>`;
  const element = <T extends HTMLElement = HTMLElement>(testId: string) => container.querySelector<T>(`[data-testid="${testId}"]`)!;
  const dashboard = element('dashboard');
  const content = element('dashboard-content');
  const loading = element('dashboard-loading');
  const errorBox = element('dashboard-error');
  const departments = Object.keys(masterData.departments);
  const retry = element<HTMLButtonElement>('dashboard-retry');
  let stop: (() => void) | undefined;
  let destroyed = false;
  let generation = 0;
  const render = (employees: DashboardEmployee[]) => {
    const summary = summarizeEmployees(employees, departments);
    for (const [id, value] of [['total-employees', summary.total], ['active-employees', summary.active],
      ['inactive-employees', summary.inactive], ['departments', summary.departmentCount], ['chart-total', summary.total]] as const) {
      element(`dashboard-${id}`).textContent = String(value);
    }
    const chart = element('dashboard-department-chart');
    chart.replaceChildren();
    const maximum = Math.max(1, ...summary.departments.map(({ count }) => count));
    for (const { name, count } of summary.departments) {
      const row = document.createElement('li');
      row.dataset.testid = `dashboard-department-${name.toLowerCase()}`;
      const label = document.createElement('span'); label.textContent = name;
      const number = document.createElement('strong'); number.textContent = String(count);
      const track = document.createElement('span'); track.className = 'department-track'; track.setAttribute('aria-hidden', 'true');
      const bar = document.createElement('span'); bar.style.width = `${count / maximum * 100}%`;
      track.append(bar); row.append(label, number, track); chart.append(row);
    }
    const donut = element('dashboard-status-chart');
    donut.style.setProperty('--active-percentage', `${summary.activePercentage}%`);
    donut.classList.toggle('is-empty', summary.total === 0);
    const legend = element('dashboard-status-legend'); legend.replaceChildren();
    const activePercentage = Math.round(summary.activePercentage);
    for (const [label, count, percentage] of [['Active', summary.active, activePercentage],
      ['Inactive', summary.inactive, summary.total ? 100 - activePercentage : 0]] as const) {
      const row = document.createElement('li');
      row.dataset.testid = `dashboard-status-${label.toLowerCase()}`;
      row.className = label.toLowerCase();
      row.textContent = `${label} — ${count} (${percentage}%)`;
      legend.append(row);
    }
    const recent = element('dashboard-recent-employees'); recent.replaceChildren();
    for (const employee of summary.recent) {
      const row = document.createElement('tr'); row.dataset.testid = `dashboard-recent-${employee.employeeId}`;
      const name = document.createElement('td');
      const link = document.createElement('a'); link.href = `#/employees/view/${employee.employeeId}`;
      link.textContent = `${employee.firstName} ${employee.lastName}`;
      const id = document.createElement('small'); id.className = 'recent-employee-id'; id.textContent = employee.employeeId;
      name.append(link, id); row.append(name);
      const department = document.createElement('td'); department.textContent = employee.department; row.append(department);
      const statusCell = document.createElement('td');
      const status = document.createElement('span'); status.className = `employee-status ${employee.status.toLowerCase()}`;
      status.textContent = employee.status; statusCell.append(status); row.append(statusCell);
      const created = document.createElement('td'); created.className = 'text-nowrap';
      created.textContent = new Intl.DateTimeFormat('en-GB').format(new Date(employee.createdAt.seconds * 1000)); row.append(created);
      recent.append(row);
    }
    element('dashboard-empty').hidden = summary.total !== 0;
    element('dashboard-recent-table-container').hidden = summary.total === 0;
    loading.hidden = true; errorBox.hidden = true; content.hidden = false; dashboard.setAttribute('aria-busy', 'false');
  };
  const load = () => {
    const current = ++generation;
    stop?.(); stop = undefined;
    loading.hidden = false; errorBox.hidden = true; content.hidden = true; dashboard.setAttribute('aria-busy', 'true');
    const subscription = subscribe((employees) => {
      if (!destroyed && current === generation) render(employees);
    }, (error) => {
      if (destroyed || current !== generation) return;
      element('dashboard-error-message').textContent = employeeReadErrorMessage(error);
      loading.hidden = true; content.hidden = true; errorBox.hidden = false; dashboard.setAttribute('aria-busy', 'false');
    });
    if (destroyed || current !== generation) subscription();
    else stop = subscription;
  };
  retry.addEventListener('click', load);
  load();
  return () => { destroyed = true; generation++; stop?.(); retry.removeEventListener('click', load); };
}

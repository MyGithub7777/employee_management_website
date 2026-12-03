import type { Employee } from '../../models/employee';
import { subscribeEmployees, subscribeEmployee } from '../../services/employeeDirectory';
import { employeeReadErrorMessage } from '../dashboard/dashboardData';
import { directoryPage, displayDate, displaySalary, filterEmployees, emptyDirectoryFilters, type DirectoryFilters } from './directoryData';
import { masterData } from '../../constants/masterData';
import { employeeComparator, pageSizes, type SortColumn, type SortDirection } from './directoryData';
import { db } from '../../config/firebaseConfig';
import { deleteEmployeesInDatabase } from '../../services/employeeDeletion';
import { createDeleteConfirmation } from '../../components/modal/deleteEmployees';

export interface DirectoryState extends DirectoryFilters { page: number; pageSize: number; sortColumn: SortColumn; sortDirection: SortDirection; selected: Set<string> }
export const createDirectoryState = (): DirectoryState => ({ ...emptyDirectoryFilters(), page: 1, pageSize: 10,
  sortColumn: 'employeeId', sortDirection: 'ascending', selected: new Set() });

function cell(row: HTMLTableRowElement, text: string) {
  const td = row.insertCell(); td.textContent = text; return td;
}

function mountRead<T>(container: HTMLElement, subscribe: (next: (value: T) => void, error: (reason: unknown) => void) => () => void,
  render: (content: HTMLElement, value: T) => void) {
  container.innerHTML = `<p role="status" data-testid="employees-loading">Loading employee information…</p>
    <div class="alert alert-danger" data-testid="employees-error" hidden><p role="alert"></p><button type="button" class="btn btn-outline-danger" data-testid="employees-retry">Retry</button></div>
    <div data-testid="employees-content" hidden></div>`;
  const loading = container.querySelector<HTMLElement>('[data-testid="employees-loading"]')!;
  const error = container.querySelector<HTMLElement>('[data-testid="employees-error"]')!;
  const content = container.querySelector<HTMLElement>('[data-testid="employees-content"]')!;
  let stop = () => {};
  let generation = 0;
  const start = () => {
    stop(); const current = ++generation;
    loading.hidden = false; error.hidden = true; content.hidden = true;
    stop = subscribe((value) => {
      if (current !== generation) return;
      render(content, value); loading.hidden = true; error.hidden = true; content.hidden = false;
    }, (reason) => {
      if (current !== generation) return;
      loading.hidden = true; content.hidden = true; error.hidden = false;
      error.querySelector('p')!.textContent = employeeReadErrorMessage(reason);
    });
  };
  container.querySelector('button')!.addEventListener('click', start);
  start();
  return () => { generation++; stop(); };
}

export function mountEmployeeDirectory(container: HTMLElement, state: DirectoryState,
  subscribe = subscribeEmployees, notify: (message: string) => void = () => {},
  remove: (employees: readonly Employee[]) => Promise<void> = employees => deleteEmployeesInDatabase(db, employees)) {
  const confirmation = createDeleteConfirmation();
  let destroyed = false;
  let latestContent: HTMLElement;
  let latestEmployees: Employee[] = [];
  const render = (content: HTMLElement, employees: Employee[]) => {
    const active = document.activeElement;
    const focused = active instanceof HTMLElement && content.contains(active) ? active.dataset.testid : undefined;
    const selection = active instanceof HTMLInputElement && active.type === 'search'
      ? [active.selectionStart, active.selectionEnd] as const : undefined;
    latestContent = content; latestEmployees = employees;
    const result = directoryPage(filterEmployees(employees, state), state.page, state.pageSize, employeeComparator(state.sortColumn, state.sortDirection));
    if (state.page !== result.page) state.selected.clear();
    state.page = result.page;
    const visible = new Set(result.rows.map((employee) => employee.employeeId));
    for (const id of state.selected) if (!visible.has(id)) state.selected.delete(id);
    content.innerHTML = `<section class="card"><div class="card-body">
      <div class="directory-toolbar"><p data-testid="employee-count" class="mb-0"></p><a href="#/employees/add" class="btn btn-primary" data-testid="employee-add-button">Add Employee</a></div>
      <div class="directory-filters" role="search" aria-label="Search and filter employees">
        <div class="directory-search"><label class="form-label" for="employee-search">Search employees</label><input type="search" class="form-control" id="employee-search" data-testid="employee-search" placeholder="Employee ID, name or email" autocomplete="off"></div>
        <div><label class="form-label" for="filter-department">Department</label><select class="form-select" id="filter-department" data-testid="filter-department"></select></div>
        <div><label class="form-label" for="filter-status">Status</label><select class="form-select" id="filter-status" data-testid="filter-status"></select></div>
        <div><label class="form-label" for="filter-employment-type">Employment type</label><select class="form-select" id="filter-employment-type" data-testid="filter-employment-type"></select></div>
        <button type="button" class="btn btn-outline-secondary" data-testid="filter-clear-button">Clear Filters</button>
      </div>
      <div class="directory-toolbar"><p data-testid="employee-selected-count" aria-live="polite" class="mb-0"></p><button type="button" class="btn btn-outline-danger" data-testid="employee-bulk-delete" disabled>Bulk Delete</button></div>
      <p data-testid="employees-empty" hidden>No employees found.</p>
      <div class="table-responsive"><table class="table align-middle employee-directory" data-testid="employee-table">
      <caption>Employee directory. Use column buttons to sort records.</caption>
      <thead><tr><th scope="col"><input type="checkbox" class="form-check-input" aria-label="Select all employees on this page" data-testid="employee-select-all"></th>
      <th scope="col" data-sort="employeeId">Employee ID</th><th scope="col" data-sort="name">Employee name</th><th scope="col">Email</th><th scope="col" data-sort="department">Department</th><th scope="col">Designation</th><th scope="col">Employment type</th><th scope="col" data-sort="joiningDate">Joining date</th><th scope="col" data-sort="salary">Salary</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead><tbody></tbody></table></div>
      <div class="directory-page-size"><label class="form-label" for="pagination-page-size">Records per page</label><select class="form-select" id="pagination-page-size" data-testid="pagination-page-size"></select></div>
      <nav class="directory-pagination" aria-label="Employee pages"><button type="button" class="btn btn-outline-primary" data-testid="pagination-first">First</button><button type="button" class="btn btn-outline-primary" data-testid="pagination-previous">Previous</button><span data-testid="pagination-page" aria-live="polite"></span><button type="button" class="btn btn-outline-primary" data-testid="pagination-next">Next</button><button type="button" class="btn btn-outline-primary" data-testid="pagination-last">Last</button></nav>
      <p data-testid="pagination-range" class="text-body-secondary mb-0"></p>
      </div></section>`;
    const changeFilters = () => { state.page = 1; state.selected.clear(); render(content, employees); };
    const size = content.querySelector<HTMLSelectElement>('[data-testid="pagination-page-size"]')!;
    size.replaceChildren(...pageSizes.map(value => new Option(String(value), String(value)))); size.value = String(state.pageSize);
    size.addEventListener('change', () => { state.pageSize = Number(size.value); changeFilters(); });
    for (const header of content.querySelectorAll<HTMLElement>('th[data-sort]')) {
      const column = header.dataset['sort'] as SortColumn;
      const activeSort = state.sortColumn === column;
      const label = header.textContent!;
      if (activeSort) header.setAttribute('aria-sort', state.sortDirection);
      const button = document.createElement('button'); button.type = 'button'; button.className = 'directory-sort';
      button.dataset.testid = `employee-sort-${column}`;
      button.textContent = `${label}${activeSort ? state.sortDirection === 'ascending' ? ' ↑' : ' ↓' : ' ↕'}`;
      button.setAttribute('aria-label', `Sort by ${label}, ${activeSort && state.sortDirection === 'ascending' ? 'descending' : 'ascending'}`);
      button.addEventListener('click', () => {
        state.sortDirection = activeSort && state.sortDirection === 'ascending' ? 'descending' : 'ascending';
        state.sortColumn = column; changeFilters();
      });
      header.replaceChildren(button);
    }
    const search = content.querySelector<HTMLInputElement>('[data-testid="employee-search"]')!;
    search.value = state.search;
    const onSearch = () => { state.search = search.value; changeFilters(); };
    search.addEventListener('input', event => { if (!(event as InputEvent).isComposing) onSearch(); });
    search.addEventListener('compositionend', onSearch);
    for (const [field, id, choices] of [
      ['department', 'filter-department', Object.keys(masterData.departments)],
      ['status', 'filter-status', masterData.statuses],
      ['employmentType', 'filter-employment-type', masterData.employmentTypes],
    ] as const) {
      const select = content.querySelector<HTMLSelectElement>(`[data-testid="${id}"]`)!;
      select.replaceChildren(new Option('All', ''), ...choices.map(choice => new Option(choice, choice)));
      select.value = state[field];
      select.addEventListener('change', () => { state[field] = select.value; changeFilters(); });
    }
    content.querySelector('[data-testid="filter-clear-button"]')!.addEventListener('click', () => {
      Object.assign(state, emptyDirectoryFilters()); changeFilters();
    });
    const all = content.querySelector<HTMLInputElement>('[data-testid="employee-select-all"]')!;
    const bulk = content.querySelector<HTMLButtonElement>('[data-testid="employee-bulk-delete"]')!;
    const askDelete = (selected: Employee[]) => {
      if (!selected.length) return;
      void confirmation.ask(selected, () => remove(selected)).then(accepted => {
        if (!accepted || destroyed) return;
        state.selected.clear();
        notify(selected.length === 1 ? 'Employee deleted successfully.' : `${selected.length} employees deleted successfully.`);
        const deleted = new Set(selected.map(employee => employee.employeeId));
        render(latestContent, latestEmployees.filter(employee => !deleted.has(employee.employeeId)));
      });
    };
    bulk.addEventListener('click', () => askDelete(result.rows.filter(employee => state.selected.has(employee.employeeId))));
    const updateSelection = () => {
      all.checked = result.rows.length > 0 && state.selected.size === result.rows.length;
      all.indeterminate = state.selected.size > 0 && !all.checked;
      content.querySelector('[data-testid="employee-selected-count"]')!.textContent = `${state.selected.size} selected`;
      bulk.disabled = state.selected.size === 0;
    };
    const body = content.querySelector('tbody')!;
    for (const employee of result.rows) {
      const row = body.insertRow(); row.dataset.testid = `employee-row-${employee.employeeId}`;
      const select = document.createElement('input'); select.type = 'checkbox'; select.className = 'form-check-input';
      select.dataset.testid = `employee-select-${employee.employeeId}`;
      select.setAttribute('aria-label', `Select ${employee.employeeId}`); select.checked = state.selected.has(employee.employeeId);
      select.addEventListener('change', () => { if (select.checked) state.selected.add(employee.employeeId); else state.selected.delete(employee.employeeId); updateSelection(); });
      cell(row, '').append(select);
      for (const value of [employee.employeeId, `${employee.firstName} ${employee.lastName}`, employee.email, employee.department, employee.designation,
        employee.employmentType, displayDate(employee.joiningDate), displaySalary(employee.salary), employee.status]) cell(row, value);
      const actions = cell(row, ''); actions.className = 'employee-actions';
      const view = document.createElement('a'); view.href = `#/employees/view/${employee.employeeId}`; view.textContent = 'View'; view.dataset.testid = `employee-view-${employee.employeeId}`;
      view.setAttribute('aria-label', `View ${employee.employeeId}`); actions.append(view);
      const edit = document.createElement('a'); edit.href = `#/employees/edit/${employee.employeeId}`; edit.textContent = 'Edit';
      edit.dataset.testid = `employee-edit-${employee.employeeId}`; edit.setAttribute('aria-label', `Edit ${employee.employeeId}`); actions.append(edit);
      const button = document.createElement('button'); button.type = 'button'; button.className = 'btn btn-sm btn-outline-danger'; button.textContent = 'Delete';
      button.dataset.testid = `employee-delete-${employee.employeeId}`; button.setAttribute('aria-label', `Delete ${employee.employeeId}`);
      button.addEventListener('click', () => askDelete([employee])); actions.append(button);
    }
    all.disabled = !result.total;
    all.addEventListener('change', () => {
      state.selected.clear(); if (all.checked) for (const employee of result.rows) state.selected.add(employee.employeeId);
      body.querySelectorAll<HTMLInputElement>('input').forEach((input) => { input.checked = all.checked; }); updateSelection();
    });
    updateSelection();
    content.querySelector('[data-testid="employee-count"]')!.textContent = `${result.total} of ${employees.length} employees`;
    content.querySelector<HTMLElement>('[data-testid="employees-empty"]')!.hidden = result.total > 0;
    content.querySelector('[data-testid="pagination-page"]')!.textContent = `Page ${result.total ? result.page : 0} of ${result.pages}`;
    content.querySelector('[data-testid="pagination-range"]')!.textContent = `Showing ${result.start}–${result.end} of ${result.total} employees`;
    for (const [name, target] of [['first', 1], ['previous', result.page - 1], ['next', result.page + 1], ['last', result.pages]] as const) {
      const button = content.querySelector<HTMLButtonElement>(`[data-testid="pagination-${name}"]`)!;
      button.disabled = !result.total || (name === 'first' || name === 'previous' ? result.page === 1 : result.page === result.pages);
      button.addEventListener('click', () => { state.page = target; state.selected.clear(); renderPage(); });
    }
    function renderPage() { render(content, employees); }
    if (focused) {
      const control = [...content.querySelectorAll<HTMLElement>('[data-testid]')].find(element => element.dataset.testid === focused);
      control?.focus({ preventScroll: true });
      if (selection && control instanceof HTMLInputElement) control.setSelectionRange(...selection);
    }
  };
  const stop = mountRead(container, subscribe, render);
  return () => { destroyed = true; confirmation.destroy(); stop(); };
}

export function mountEmployeeDetails(container: HTMLElement, id: string, subscribe = subscribeEmployee) {
  return mountRead<Employee | null>(container, (next, error) => {
    if (!/^EMP\d{4,}$/.test(id)) { next(null); return () => {}; }
    return subscribe(id, next, error);
  }, (content, employee) => {
    content.innerHTML = '<a href="#/employees" class="btn btn-outline-primary mb-3" data-testid="employee-back">Back to Employees</a>';
    if (!employee) {
      const missing = document.createElement('p'); missing.textContent = 'Employee not found.'; missing.dataset.testid = 'employee-not-found'; content.append(missing); return;
    }
    const card = document.createElement('section'); card.className = 'card'; card.dataset.testid = 'employee-details';
    const inner = document.createElement('div'); inner.className = 'card-body';
    const avatar = document.createElement('div'); avatar.className = 'employee-avatar mb-3'; avatar.textContent = '👤'; avatar.setAttribute('role', 'img'); avatar.setAttribute('aria-label', 'Default employee avatar'); avatar.dataset.testid = 'employee-avatar'; inner.append(avatar);
    const list = document.createElement('dl'); list.className = 'employee-details-grid';
    const fields: [string, string, string][] = [
      ['id', 'Employee ID', employee.employeeId], ['first-name', 'First name', employee.firstName], ['last-name', 'Last name', employee.lastName],
      ['email', 'Email', employee.email], ['mobile', 'Mobile', employee.mobile], ['gender', 'Gender', employee.gender], ['dob', 'Date of birth', displayDate(employee.dateOfBirth)],
      ['department', 'Department', employee.department], ['designation', 'Designation', employee.designation], ['joining-date', 'Joining date', displayDate(employee.joiningDate)],
      ['employment-type', 'Employment type', employee.employmentType], ['salary', 'Monthly salary', displaySalary(employee.salary)],
      ['skills', 'Skills', employee.skills.join(', ') || 'None'], ['address', 'Address', employee.address || 'Not provided'], ['status', 'Status', employee.status],
    ];
    for (const [key, label, value] of fields) {
      const group = document.createElement('div'); const term = document.createElement('dt'); term.textContent = label;
      const definition = document.createElement('dd'); definition.textContent = value; definition.dataset.testid = `employee-detail-${key}`; group.append(term, definition); list.append(group);
    }
    inner.append(list); card.append(inner); content.append(card);
  });
}


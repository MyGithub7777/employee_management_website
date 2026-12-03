import { db } from '../../config/firebaseConfig';
import { masterData } from '../../constants/masterData';
import { createDiscardConfirmation } from '../../components/modal/discardChanges';
import { createEmployeeInDatabase, EmployeeRegistrationError, registrationErrorMessage } from '../../services/employeeRegistration';
import { localCalendarDate, validateEmployee } from '../../validators/employee';
import type { EmployeeErrors, EmployeeField, EmployeeFormValues } from '../../validators/employee';
import type { Employee } from '../../models/employee';

const ids: Record<EmployeeField, string> = {
  firstName: 'first-name', lastName: 'last-name', email: 'email', mobile: 'mobile', gender: 'gender',
  dateOfBirth: 'dob', department: 'department', designation: 'designation', joiningDate: 'joining-date',
  employmentType: 'employment-type', salary: 'salary', skills: 'skills', address: 'address', status: 'status',
};

export function mountEmployeeRegistration(container: HTMLElement, onCreated: (id: string) => void,
  saveEmployee: (values: EmployeeFormValues) => Promise<string> = (values) => createEmployeeInDatabase(db, values),
  existing?: Employee) {
  const errorMarkup = (field: EmployeeField) => `<p class="employee-field-error" id="employee-${ids[field]}-error" data-testid="employee-${ids[field]}-error"></p>`;
  const input = (field: EmployeeField, label: string, type = 'text', attributes = '') => `
    <div class="employee-field">
      <label class="form-label" for="employee-${ids[field]}">${label} <span aria-hidden="true">*</span></label>
      <input class="form-control" id="employee-${ids[field]}" name="${field}" type="${type}" required ${attributes}
        data-field="${field}" data-testid="employee-${ids[field]}" aria-describedby="employee-${ids[field]}-error" />
      ${errorMarkup(field)}
    </div>`;
  const select = (field: EmployeeField, label: string) => `
    <div class="employee-field"><label class="form-label" for="employee-${ids[field]}">${label} <span aria-hidden="true">*</span></label>
      <select class="form-select" id="employee-${ids[field]}" name="${field}" required data-field="${field}"
        data-testid="employee-${ids[field]}" aria-describedby="employee-${ids[field]}-error"></select>${errorMarkup(field)}</div>`;
  const radios = (field: 'gender' | 'status', label: string, choices: readonly string[]) => `
    <fieldset class="employee-field employee-radio-group" data-field="${field}" data-testid="employee-${field}"
      aria-describedby="employee-${field}-error"><legend class="form-label">${label} <span aria-hidden="true">*</span></legend>
      <div class="employee-choice-list">${choices.map((choice) => `<div class="form-check">
        <input class="form-check-input" id="employee-${field}-${choice.toLowerCase()}" name="${field}" type="radio" value="${choice}"
          required ${field === 'status' && choice === 'Active' ? 'checked' : ''} data-testid="employee-${field}-${choice.toLowerCase()}" />
        <label class="form-check-label" for="employee-${field}-${choice.toLowerCase()}">${choice}</label></div>`).join('')}</div>${errorMarkup(field)}</fieldset>`;
  container.innerHTML = `<section class="card employee-registration" aria-labelledby="registration-heading">
    <div class="card-body p-4 p-lg-5">
      <h2 class="h5" id="registration-heading">Employee information</h2>
      <p class="text-body-secondary">Fields marked with * are mandatory. Use fictional employee information only.</p>
      <div class="alert alert-danger" role="alert" data-testid="employee-save-error" hidden>
        <div class="d-flex align-items-start justify-content-between gap-3"><span data-testid="employee-save-error-message"></span>
        <button class="btn-close" type="button" aria-label="Dismiss error" data-testid="employee-error-dismiss"></button></div>
      </div>
      <form data-testid="employee-form" novalidate>
        <div class="employee-registration-meta">
          <div><label class="form-label" for="employee-id">Employee ID</label>
            <input class="form-control" id="employee-id" data-testid="employee-id" value="Generated on save" readonly />
          </div>
          <div class="employee-avatar-placeholder"><span class="account-avatar" aria-hidden="true">E</span><span>Default avatar</span></div>
        </div>
        <section class="employee-form-section" aria-labelledby="personal-information-heading">
          <h3 class="h6" id="personal-information-heading">Personal information</h3><div class="employee-form-grid">
            ${input('firstName', 'First name', 'text', 'autocomplete="given-name" maxlength="50"')}
            ${input('lastName', 'Last name', 'text', 'autocomplete="family-name" maxlength="50"')}
            ${input('email', 'Email', 'email', 'autocomplete="email" maxlength="254"')}
            ${input('mobile', 'Mobile number', 'text', 'inputmode="numeric" autocomplete="tel" maxlength="10"')}
            ${radios('gender', 'Gender', masterData.genders)}
            ${input('dateOfBirth', 'Date of birth', 'date', 'autocomplete="bday"')}
          </div>
        </section>
        <section class="employee-form-section" aria-labelledby="employment-information-heading">
          <h3 class="h6" id="employment-information-heading">Employment information</h3><div class="employee-form-grid">
            ${select('department', 'Department')}${select('designation', 'Designation')}
            ${input('joiningDate', 'Joining date', 'date')}${select('employmentType', 'Employment type')}
            ${input('salary', 'Monthly salary (INR)', 'number', 'min="1" max="1000000" step="0.01" inputmode="decimal"')}
            ${radios('status', 'Status', masterData.statuses)}
          </div>
        </section>
        <fieldset class="employee-form-section" data-field="skills" data-testid="employee-skills" aria-describedby="employee-skills-error">
          <legend class="h6">Skills <span class="text-body-secondary fw-normal">(optional)</span></legend>
          <div class="employee-choice-list">${masterData.skills.map((skill, index) => `<div class="form-check">
            <input class="form-check-input" type="checkbox" id="employee-skill-${index}" name="skills" value="${skill}" data-testid="employee-skill-${skill.toLowerCase()}" />
            <label class="form-check-label" for="employee-skill-${index}">${skill}</label></div>`).join('')}</div>${errorMarkup('skills')}
        </fieldset>
        <div class="employee-field employee-form-section"><label class="form-label" for="employee-address">Address <span class="text-body-secondary">(optional)</span></label>
          <textarea class="form-control" id="employee-address" name="address" rows="3" maxlength="250" data-field="address" data-testid="employee-address" aria-describedby="employee-address-error"></textarea>${errorMarkup('address')}</div>
        <div class="employee-form-actions">
          <p class="mb-0" role="status" data-testid="employee-save-status" aria-live="polite"></p>
          <div class="d-flex flex-wrap gap-2">
            <button type="button" class="btn btn-outline-secondary" data-testid="employee-cancel-button">Cancel</button>
            <button type="button" class="btn btn-outline-secondary" data-testid="employee-reset-button">Reset</button>
            <button type="submit" class="btn btn-primary" data-testid="employee-save-button">Save Employee</button>
          </div>
        </div>
      </form>
    </div></section>`;

  const element = <T extends HTMLElement = HTMLElement>(id: string) => container.querySelector<T>(`[data-testid="${id}"]`)!;
  const form = element<HTMLFormElement>('employee-form');
  const department = element<HTMLSelectElement>('employee-department');
  const designation = element<HTMLSelectElement>('employee-designation');
  const fillOptions = (control: HTMLSelectElement, placeholder: string, choices: readonly string[]) => {
    control.replaceChildren(new Option(placeholder, '', true, true), ...choices.map((choice) => new Option(choice, choice)));
  };
  fillOptions(department, 'Select department', Object.keys(masterData.departments));
  fillOptions(designation, 'Select designation', []); designation.disabled = true;
  fillOptions(element<HTMLSelectElement>('employee-employment-type'), 'Select employment type', masterData.employmentTypes);
  element<HTMLInputElement>('employee-joining-date').max = localCalendarDate();
  element<HTMLInputElement>('employee-dob').max = localCalendarDate();
  const readValues = (): EmployeeFormValues => {
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? '');
    return { firstName: text('firstName'), lastName: text('lastName'), email: text('email'), mobile: text('mobile'),
      gender: text('gender'), dateOfBirth: text('dateOfBirth'), department: text('department'), designation: text('designation'),
      joiningDate: text('joiningDate'), employmentType: text('employmentType'), salary: text('salary'),
      skills: data.getAll('skills').filter((value): value is string => typeof value === 'string'), address: text('address'), status: text('status') };
  };
  const restore = () => {
    form.reset();
    if (existing) {
      for (const field of Object.keys(ids) as EmployeeField[]) {
        const value = existing[field];
        if (field === 'skills' || field === 'gender' || field === 'status') {
          form.querySelectorAll<HTMLInputElement>(`input[name="${field}"]`).forEach((control) => {
            control.checked = Array.isArray(value) ? value.includes(control.value) : value === control.value;
          });
        } else {
          if (field === 'designation') fillOptions(designation, 'Select designation', masterData.departments[existing.department] ?? []);
          const control = form.elements.namedItem(field) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
          control.value = String(value);
        }
      }
      designation.disabled = false;
      element<HTMLInputElement>('employee-id').value = existing.employeeId;
      element('employee-save-button').textContent = 'Save Changes';
    } else { fillOptions(designation, 'Select designation', []); designation.disabled = true; }
  };
  restore();
  const initial = JSON.stringify(readValues());
  const confirmation = createDiscardConfirmation();
  let destroyed = false; let busy = false; let leaveApproved = false; let validated = false;
  let duplicateEmail: string | undefined;
  let errors: EmployeeErrors = {};
  const dirty = () => JSON.stringify(readValues()) !== initial;
  const showError = (message?: string) => {
    element('employee-save-error-message').textContent = message ?? '';
    element('employee-save-error').hidden = !message;
  };
  const renderErrors = () => {
    for (const field of Object.keys(ids) as EmployeeField[]) {
      const control = form.querySelector<HTMLElement>(`[data-field="${field}"]`)!;
      control.classList.toggle('is-invalid', Boolean(errors[field]));
      control.setAttribute('aria-invalid', String(Boolean(errors[field])));
      element(`employee-${ids[field]}-error`).textContent = errors[field] ?? '';
    }
  };
  const validate = () => {
    const values = readValues();
    const result = validateEmployee(values);
    if (duplicateEmail && values.email.trim().toLowerCase() === duplicateEmail) result.errors.email = 'Email address already exists.';
    else duplicateEmail = undefined;
    errors = result.errors; renderErrors();
    return { values, valid: Object.keys(errors).length === 0 };
  };
  const canLeave = async () => {
    if (destroyed) return false;
    if (busy) { showError('Please wait for the employee to finish saving.'); return false; }
    if (leaveApproved || !dirty()) return true;
    const accepted = await confirmation.ask();
    if (accepted && !destroyed) leaveApproved = true;
    return accepted && !destroyed;
  };
  const beforeUnload = (event: BeforeUnloadEvent) => {
    if (busy || (!leaveApproved && dirty())) { event.preventDefault(); event.returnValue = ''; }
  };
  window.addEventListener('beforeunload', beforeUnload);
  department.addEventListener('change', () => {
    fillOptions(designation, 'Select designation', masterData.departments[department.value] ?? []);
    designation.disabled = !department.value;
    if (validated) validate();
  });
  form.addEventListener('input', () => { leaveApproved = false; if (validated) validate(); });
  form.addEventListener('change', () => { leaveApproved = false; if (validated) validate(); });
  element('employee-error-dismiss').addEventListener('click', () => showError());
  element('employee-cancel-button').addEventListener('click', () => {
    void canLeave().then((accepted) => { if (accepted) location.hash = '/employees'; });
  });
  element('employee-reset-button').addEventListener('click', () => {
    void (async () => {
      if (busy || (dirty() && !await confirmation.ask()) || destroyed) return;
      restore();
      duplicateEmail = undefined; validated = false; leaveApproved = false; errors = {}; renderErrors(); showError();
      element('employee-save-status').textContent = ''; element<HTMLInputElement>('employee-first-name').focus();
    })();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault(); if (busy) return;
    validated = true;
    const { values, valid } = validate();
    if (!valid) {
      const invalid = form.querySelector<HTMLElement>('[aria-invalid="true"]');
      (invalid?.querySelector<HTMLInputElement>('input') ?? invalid)?.focus(); return;
    }
    busy = true; showError(); form.setAttribute('aria-busy', 'true');
    element('employee-save-status').textContent = 'Saving employee…';
    const controls = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement>('input, select, textarea, button')]
      .map((control) => ({ control, disabled: control.disabled }));
    controls.forEach(({ control }) => { control.disabled = true; });
    void saveEmployee(values).then((employeeId) => {
      if (destroyed) return;
      leaveApproved = true; onCreated(employeeId);
    }).catch((error: unknown) => {
      if (destroyed) return;
      if (error instanceof EmployeeRegistrationError) {
        errors = { ...errors, ...error.fields };
        if (error.code === 'duplicate-email') duplicateEmail = values.email.trim().toLowerCase();
        renderErrors();
      }
      showError(registrationErrorMessage(error));
    }).finally(() => {
      busy = false;
      if (destroyed) return;
      controls.forEach(({ control, disabled }) => { control.disabled = disabled; });
      form.removeAttribute('aria-busy'); element('employee-save-status').textContent = '';
    });
  });
  return { canLeave, destroy() { destroyed = true; confirmation.destroy(); window.removeEventListener('beforeunload', beforeUnload); } };
}

# Firebase integration verification

Verified on 2 December 2026 using the local QA Firebase Emulator Suite.
Hosted rules/index deployment and Email/Password provider setup completed on
2 December 2026. The provider was verified enabled with passwords required;
unauthenticated hosted employee reads returned HTTP 403. The owner-provided Auth
UID/email match was verified, and its active administrator document was created
and read back with exactly the six approved fields and a server timestamp.
Authenticated application verification with the private hosted password remains
a manual check.

## Shared layout and navigation

Verified on 3 December 2026 against QA emulators. SRS section 6 (NAV-001 through
NAV-010), responsive requirements, and keyboard accessibility guide this change.

- Header displays the application name and administrator name/email safely as text.
- Dashboard, Employees, Add Employee, and Settings links show the correct placeholder
  and exactly one current-page state. Employee view/edit routes select Employees.
- Settings retains its route after refresh while Firebase checks the restored
  session. Protected content is cleared while authorization is being checked.
- Invalid routes have no selected navigation item and offer Dashboard recovery.
- Keyboard skip link focuses main content without replacing the hash route.
- At 768px, 390px, and 360px the sidebar starts collapsed, Menu toggles it, Escape
  closes it and restores focus, and selecting a route closes it. Desktop resize
  restores the sidebar. No horizontal overflow was observed.
- Footer reads the version from package.json and remains visible above the local
  Firebase emulator warning. Desktop and mobile screenshots were visually checked.
- Logout removes the authenticated layout and protected URLs redirect to Login.
- Two route regression tests cover nested navigation and invalid identifiers.

Employee forms, directory data, and settings functionality remain future features.
Dashboard statistics were implemented in the subsequent task below. No new
dependencies or hosted changes were introduced by the layout task.

## Employee fixture and seeding

Verified on 3 December 2026 for SRS sections 8–11 and environment safeguards.
The owner approved creating the 40 unspecified fictional rows while preserving
the ten published SRS employees.

- Eleven unit tests pass in total, including five new fixture/seed tests. Checks
  include all dataset totals, first-ten-row fidelity, field/date validation,
  case-insensitive email uniqueness, unsafe-target refusal, unchanged reruns,
  and modified/deleted/partial-state refusal.
- Six focused seed integration tests pass with real QA emulators: invalid/inactive
  authorization denial, dry-run without data writes, 101-document atomic seed,
  unchanged timestamps on rerun, modified/deleted-data preservation, normal
  EMP0051 creation through security rules, and concurrent initialization.
- The eleven existing Auth/security integration tests also passed during this
  verification. A Firestore emulator adapter limitation with transaction IDs in
  GET query parameters was found and resolved by using a transaction query body;
  all six new integration tests passed after the fix.
- Application and script TypeScript are checked by `npm run typecheck`. Production
  build succeeds. No dependencies, browser seeding hooks, hosted seed paths, or
  reset functionality were added. QA test data is ephemeral and its emulators
  are shut down by the integration runner.

## Firestore-backed dashboard

Verified on 3 December 2026 against SRS DASH-001 through DASH-018 and AC-DASH-001
through AC-DASH-009 using an isolated QA emulator dataset.

- Six dashboard unit tests bring `npm test` to 17 passing tests. They cover full
  dataset totals, occupied-department counts, changes after creation/edit/deletion,
  empty values, nanosecond creation ordering with deterministic ties, the
  500-record target, and safe error messages.
- Browser checks verified 50 total, 42 active, 8 inactive, 5 occupied departments;
  department counts 20/5/8/12/5; 84% active / 16% inactive; and five recent records.
- Live QA writes verified new-employee counts and newest-first ordering, status
  and department edits, individual deletion, and deletion of the complete dataset
  updating all metrics to zero with an empty recent list and neutral chart.
- A malformed employee document produced the expected read error and Retry action.
  Correcting it and selecting Retry restored the dataset. Errors persist until
  retry; no partial or cached dataset is presented as a successful retrieval.
- Controller checks covered initial loading, permission-denied text, Retry replacing
  its listener, stale callback rejection, and cleanup after unmount. Transient
  Firestore query resets are allowed to reconnect for up to ten seconds without
  treating cached snapshots as fresh data.
- View Employees / Add Employee shortcuts reach the existing protected routes.
  Leaving Dashboard and logging out remove its listener and visible content.
- Desktop (1440px), tablet (768px), and mobile (390px/360px) layouts were checked.
  The recent table scrolls horizontally inside its card without page overflow.
  Department values and status counts are textual as well as visual. Screenshots
  were inspected, and no browser console errors were reported.
- Build and both application/script type checks pass. No new dependencies,
  automatic seeding, hosted data writes, or employee CRUD UI were added.

## Employee registration

Verified on 3 December 2026 against REG-001 through REG-026, relevant VAL/BR/DB
requirements, and the SRS registration locators.

- Six registration unit tests bring the total to 23. They cover exact required
  messages, trimming/lowercase email normalization, Unicode/name characters,
  leading-zero mobile strings, local-calendar 18/65 age boundaries and leap-day
  birthdays, date/master values, salary limits/precision, optional values, and
  non-technical error mapping.
- All 16 focused registration/security emulator tests pass: new counter/EMP0001
  creation, seeded EMP0051 creation, server timestamps and exact document fields,
  concurrent case-insensitive email rejection, distinct sequential concurrent IDs,
  invalid/unauthorized requests without partial writes, and counter protection.
  The existing security regression tests pass with the new initial-counter rule.
- Browser checks verified required/name validation and error correction, dependent
  designation clearing, default Active status, readonly ID, multiple skills,
  whitespace normalization, save loading/disabled controls, double-click creating
  only one record, directory redirect, persistence after refresh, and the five-second
  success message. A second registration saved empty optional fields correctly.
- Confirmations were checked for Cancel, Reset, sidebar navigation, browser Back,
  and Logout. Keeping edits preserves values; confirmed reset restores defaults.
  Authorization revocation clears the dirty form and its open confirmation dialog.
- Case-insensitive duplicate rejection retained entered values. Simulated browser
  offline mode displayed the connection message and retained the draft; reconnecting
  and resubmitting succeeded. Expected network-disconnected console messages were
  observed during the offline simulation; no uncaught application errors occurred.
- Desktop/tablet/mobile layouts (1440, 768, 390, 360px) were checked for overflow,
  and desktop/mobile screenshots were inspected. Field errors have associated
  descriptions, radio groups use legends, and discard dialogs manage focus.

The employee directory/detail/edit/delete screens remain separate tasks. Optional
photo upload is not enabled; registration stores a null photo path/default avatar.

## Automated checks

- Four unit tests: separate DEV/QA projects, hosted configuration, rejection of
  unsafe environment combinations, and SRS login validation messages.
- Eleven emulator integration tests: real Email/Password sign-in, wrong-password
  rejection, separate Firestore administrator authorization, anonymous/non-admin/
  inactive access denial, profile write prevention, valid atomic employee creation,
  malformed schema/field rejection, immutable IDs/timestamps, consistent email
  changes/deletions, counter protection, live role revocation, and concurrent email
  reservation (exactly one successful creation).
- Emulator administrator provisioning: successful creation and duplicate-account
  overwrite rejection. Only fictional, ephemeral local test credentials were used.

## Browser checks

Chromium checked the running Vite QA application against real Auth/Firestore
emulators: protected route redirect, required/invalid-email messages, show/hide
password, generic wrong-password error, whitespace-trimmed email, Enter-key login,
session retention after refresh, logout, post-logout route protection, Remember Me
browser-local persistence, live authorization revocation, and 390px mobile layout.

Browser restart persistence is configured through Firebase's browser-local
persistence; a full OS/browser restart and cross-browser verification remain
release checks. Employee form/CRUD UI, dummy data, and deployment are separate
features; successful database transactions here are security integration fixtures.
## Employee directory and read-only details

Implemented SRS section 7.4: confirmed Firestore subscriptions, ten rows ordered
by employee ID, complete table columns, current-page selection and Select All,
matching count, loading, empty, error/Retry, read-only personal/employment details,
default avatar, missing-record handling, and directory page restoration. Basic
First/Previous/Next/Last pagination is included. Edit/Delete are disabled pending
their modules; search, filters, interactive sorting, and page-size selection remain
separate work. Directory state is retained within the signed-in application layout.

Verification: production build and application/script type checks passed; all 26
unit tests passed. Isolated browser component checks using the 50-record fixture
passed for ten-row rendering, current-page Select All, clearing selection on page
change, matching/read-only details, restored page, malformed IDs, empty state,
disabled empty pagination, and error/Retry. These checks inject subscription
results and do not verify Firebase transport. Full application/mobile and live
Firestore browser checks remain pending: preview navigation timed out and existing
emulator ports were occupied. No hosted employee data or security rules changed.

## Edit Employee

SRS section 7.5 is implemented through the shared employee form and an update
transaction. Directory Edit links load the selected confirmed Firestore record;
the ID is read-only. Reset restores the loaded values. Cancel, route navigation,
Reload latest record, and browser unload retain the existing dirty-form guards.
Save prevents repeat submissions, validates the fields, preserves createdAt and
photo path, and updates updatedAt only for actual changes. Email changes reserve
the new address and release the old one in the same transaction. Comparing the
loaded createdAt/updatedAt timestamps rejects stale edits and deletion/recreation;
missing records cannot be recreated by saving. Errors preserve entered values.

Verification: production build, application/script type checks, and all 26 unit
tests passed. Six focused Firestore emulator tests passed: field/status updates,
timestamp and counter preservation, unchanged saves/reordered skills, atomic email
change, duplicate email rejection, stale/deleted record handling, validation, and
unauthorized writes. Tests ran on isolated alternate QA emulator ports; the test
runner exited successfully, then Firebase CLI returned a nonzero exit due to its
local update-check configuration permissions after emulator shutdown.

Isolated browser checks using the real form components and injected save callbacks
passed for prefilling, read-only ID, dependent designations, restoring original
values with Reset, canceling discard, double-submit prevention, success callback,
and draft preservation after a conflict. Full hosted/browser Firebase transport
and mobile checks remain pending. No hosted records or security rules changed.

## Individual and bulk employee deletion

Implemented SRS section 7.6. Individual confirmation shows the employee name,
ID, department, and irreversible-action warning. Bulk confirmation shows the
selected count and IDs; Select All covers only the current page. Cancel and Escape
preserve records/selection. Confirmation disables repeated submissions while the
transaction runs. Errors remain in the dialog with Retry available via Delete.
Dialog teardown resolves pending confirmation and prevents updates after unmount.

Deletion reads every selected record and reservation before atomically deleting
them. Missing, modified, or inconsistent records abort the selection. The counter
is unchanged, so removed IDs are not reused. Only confirmed success clears
selection, announces success, and updates the list/pagination. Existing dashboard
subscriptions reflect subsequent confirmed Firestore data.

Verification: production build and application/script type checks passed; all 26
unit tests passed. Six focused Firestore integration tests passed under the actual
rules: individual cleanup/non-reuse, ten-record bulk deletion leaving unselected
records intact, stale selection, missing selection, inconsistent reservations,
unauthorized access, and invalid/duplicate input. Firebase's test subprocess exited
successfully, then the CLI returned an unexpected error after emulator shutdown.

Isolated browser component checks passed for disabled empty Bulk Delete, identity
and count confirmation, individual/bulk cancellation, selection clearing on page
change, duplicate-submit prevention, success notification, final-page adjustment,
failed-delete preservation, retry controls, and cleanup. These used injected
subscriptions/deletion callbacks. Hosted Firebase browser transport and mobile
verification remain pending. No hosted records or security rules changed.

## Employee search and filters

Implemented SRS section 7.7 with the specified automation test IDs: employee-search,
filter-department, filter-status, filter-employment-type, and filter-clear-button.
Search evaluates the entire confirmed dataset before pagination and matches
partial employee ID, first name, last name, full name, or email. Matching ignores
case and surrounding spaces. All filters default to All and combine with each
other and search using AND. Clearing search preserves the current filters; Clear
Filters clears all four controls. Changes reset page and selection. Matching count,
pagination, and empty state reflect the filtered dataset. Directory state survives
the details round trip within the signed-in layout. Snapshot updates reapply the
current criteria. Search restores typing focus/caret across renders and waits for
IME composition to finish before applying an input update.

Verification: production build and application/script type checks passed; all 29
unit tests passed, including all-record matching, case/space normalization,
combined filters, and filtering before pagination without input mutation.
Isolated browser component checks passed for continuous typing/focus, searching
past the current page, selection/page reset, AND filters, no matches, empty search
retaining filters, details return restoring criteria, filtering live updates,
Clear Filters, and single-column filter layout at 390px width. These checks used
injected confirmed data; full hosted Firebase transport verification remains
pending. No Firestore rules, dependencies, or hosted data changed.

## Directory sorting and page-size selection

Implemented SRS section 7.8. Employee ID, name, department, salary, and joining-date
headers expose keyboard-operable sort buttons with visual direction and aria-sort
on the active header. Inactive columns start ascending; repeat clicks alternate.
Salaries sort numerically, ISO calendar dates chronologically, and names ignoring
case. Equal primary values use ascending numeric employee ID in either direction.
Filtering and sorting evaluate all confirmed records before pagination.

Page sizes 5, 10, 25, and 50 use the SRS pagination-page-size test ID. The default
remains ten rows sorted by ID ascending. Sorting/page-size changes reset page and
selection. Directory state preserves sort and size when returning. Existing
First/Previous/Next/Last controls, page totals, ranges, empty-state disabling, and
deletion clamping apply to the chosen size and filtered results.

Verification: production build and application/script type checks passed; all 32
unit tests passed. Browser component checks passed for default pages, every page
size, numeric salary order and ID tie-breaking, keyboard direction toggle,
ascending first click, page/selection reset, first/last boundaries, restored sort
and size, filtered page totals, and disabled empty navigation. These checks used
injected confirmed data. Seven deletion integration tests passed under actual
Firestore rules, including atomic cleanup of all 50 selected employee/reservation
pairs without changing the counter. The test subprocess exited successfully;
Firebase CLI returned an unexpected error after emulator shutdown. Full hosted
Firebase browser verification remains pending. No rules, dependencies, or hosted
records changed.

## Settings and emulator test-data reset

Implemented SRS section 12: Settings displays administrator name/email/role,
version, environment, and Logout. Confirmed reset is available only for active
administrators on matching DEV/demo-ems-local or QA/demo-ems-qa loopback emulators.
Hosted targets are rejected before credentials or network access. The current
token is verified with Auth and used to read the administrator profile; the
emulator-only transaction rechecks that profile before replacing test records.
The operation restores 50 employees, normalized reservations, and counter 50 with
server timestamps. Accounts, authentication, unrelated collections/counters remain
untouched. The UI prevents repeated resets and navigation/unload while pending;
Cancel/Escape before submission preserves data. Errors permit retry, and confirmed
completion reports the replaced/restored counts. Default avatars remain because
SRS section 7.9 requires approval for optional photo storage.

Verification: build/type checks and all 34 unit tests passed. Four focused reset
integration tests passed using actual Auth/Firestore emulators: exact restoration
and EMP0051 generation, modified/extra/orphan cleanup, unrelated-data preservation,
inactive/mismatched-user denial, failed-commit preservation/retry, and reuse of the
same session token. The subprocess exited successfully; Firebase CLI subsequently
returned an unexpected error after emulator shutdown. Browser component checks
with injected reset callbacks passed for account/environment/version, cancel,
duplicate-submit and navigation guards, error/retry, completion summary, Logout,
and unavailable hosted reset. Full hosted/browser Firebase transport verification
remains pending. No hosted records, rules, credentials, or dependencies changed.

## GitHub Pages deployment preparation

Prepared SRS section 23 deployment workflow and setup/release guide. Pull requests
run verification only; main pushes/manual main runs deploy the verified dist
artifact after unit tests, emulator integration tests, type checking, and Vite
build succeed. Deployment uses scoped Pages/OIDC permissions and github-pages
environment. No hosted data reset or Firebase-rule deployment is part of CI.

Local verification: workflow YAML parses, successful verification is a dependency
of deployment, production HTML uses /employee-management-website/assets/, build
and type checks passed, and all 34 unit tests passed. The workflow's complete
Linux/emulator execution has not been run on GitHub. This workspace has no Git
repository/remote configured. Repository connection, Pages setup, actual workflow
execution, published URL, and hosted Auth/CRUD verification remain pending.

## Published GitHub Pages verification

On 3 December 2026 the owner chose a public repository after GitHub rejected Pages
for the private repository on the current plan. The repository is public and
Pages uses Actions at https://mygithub7777.github.io/employee_management_website/ .
The GitHub verification job passed npm ci, unit tests, the complete emulator
integration suite, type checks/build, and artifact upload. Rerunning the failed
deployment after enabling Pages completed successfully. The live Login page loads
and browser console reported zero errors. An unauthenticated employee route and
refresh return to Login with assets loading from the underscore repository path.
Authenticated hosted CRUD remains pending. Firebase authorized-domain expansion
initially required explicit approval. After the owner approved it, the Pages domain
mygithub7777.github.io was added and verified in the saved Firebase Auth configuration.


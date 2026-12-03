# Employee Management System

Project foundation using HTML5, CSS3, strict TypeScript, Bootstrap, and Vite.
Requirements are defined by the [published SRS](https://mygithub7777.github.io/automation-testing-notes/employee-management-system/software-requirements-specification/).
Read `AGENTS.md` and the relevant SRS section before implementing a feature.

## Development

Use Node.js 22.12+ or Node.js 24 LTS, npm 10+, and Java 21 for Firestore emulators.
Node.js 26 can build and run this project, but a Firebase CLI dependency currently
declares support only for Node.js 20/22/24. Node.js 24 LTS is recommended.

```sh
npm ci
npm run emulators
```

In another terminal:

```sh
npm run dev
```

Open http://127.0.0.1:5173/employee_management_website/.
Vite serves modules with hot reload. Ports are fixed so automation can use a stable URL.

DEV uses the Auth and Firestore emulators in `demo-ems-local`. QA uses
`demo-ems-qa`; hosted DEMO uses `employee-management-webs-53599`.
Public configuration is tracked in `.env.development`, `.env.qa`, and
`.env.production`. Use `.env.<mode>.local` for overrides and restart Vite after
changes. Avoid global `.env.local`, which affects every mode.
All `VITE_` variables are visible to the browser; never put passwords or private
credentials in them. Analytics and optional photo storage are not enabled.

Copy `.env.example` to `.env.test.local`, set a local administrator email and
password, then run `npm run emulators:admin` while DEV emulators are running.
The provisioning script refuses hosted projects and never overwrites accounts.
See [Firebase setup](docs/firebase.md) for hosted activation and QA instructions.

## Verification and build

```sh
npm run typecheck
npm test
npm run test:firebase
npm run build
npm run preview
```

The build runs type checking before generating static assets in `dist/`.
Preview is available at http://127.0.0.1:4173/employee_management_website/.
The Vite base path matches the SRS GitHub Pages repository name. Deployment
will publish the contents of `dist/`. The GitHub Actions workflow verifies tests
and build before deploying pushes to `main`; pull requests only run verification.
Repository/Pages setup and hosted checks are described in [deployment](docs/deployment.md).
For QA, run `npm run emulators:qa` with `npm run dev:qa`, or use
`npm run build:qa`. Stop running emulators before `npm run test:firebase`;
that command starts and stops its own isolated QA emulator instance. Tests clear
only QA emulator data, so do not use that instance for data you need to retain.

## Employee fixtures

The 50 fictional employees and SRS master choices are in `data/employees.json`
and `data/masterData.json`. With local emulators and an active emulator admin:

```sh
npm run seed -- --dry-run
npm run seed
```

Use `npm run seed:qa` for QA. Both commands refuse hosted projects, modified
datasets, and partial data. An unchanged rerun preserves all records and timestamps.
See [seeding instructions](docs/seeding.md) for provisioning and expected totals.

## Folder conventions

```text
src/
  pages/         login, dashboard, employees, settings page modules
  components/    reusable header, sidebar, table, modal, notification components
  services/      authentication and employee subscriptions; future storage operations
  config/        validated environment configuration and Firebase initialization
  models/        shared domain types
  validators/    reusable field and business-rule validation
  utils/         small shared utilities
  constants/     centralized master data and shared constants
  styles/        application CSS loaded after Bootstrap
  main.ts        application entry point
data/            deterministic employee and master-data fixtures
scripts/         guarded emulator seed/admin utilities; future test-data reset
public/          static files copied unchanged by Vite
docs/            project documentation and requirement references
```

Empty folders use `.gitkeep` placeholders. Add modules as their features are
requested; keep UI code separate from Firebase operations. Use semantic HTML,
accessible labels, and stable `data-testid` attributes for important elements.

## Current scope

The project includes Firebase Auth/Firestore configuration, separate local/QA/
hosted environments, login/logout, session persistence, protected hash routes,
active administrator authorization, Firestore rules, and emulator tests.
Authenticated pages share a header with administrator identity, a responsive
sidebar, active navigation, a keyboard skip link, and a package-version footer.
The sidebar collapses below 992px; Menu opens it and Escape closes it. Protected
hash routes retain their address while Firebase restores a session after refresh.
Invalid routes display a page-not-found message and Dashboard recovery link.
Dashboard now displays Firestore-backed counts, department/status charts, the five
newest employees, and quick actions. One live subscription keeps confirmed data
current; loading, zero-data, error, and Retry states are supported. The dashboard
does not load the JSON fixture automatically: populate local/QA Firestore with the
guarded seed command to see the 50-record example. An empty database displays zeros.
Add Employee supports SRS field validation, dependent designations, multiple
skills, default Active status, discard confirmation, and atomic Firestore creation.
The ID is assigned only after a confirmed save. Empty databases start at EMP0001;
seeded databases continue at EMP0051. Case-insensitive email reservations and
the counter are committed with the employee. Errors retain the draft, and
successful saves redirect to Employees with a five-second notification.
Employees now displays a live Firestore directory defaulting to employee ID order
and ten rows per page, page navigation, current-page selection, loading/error/Retry states,
and read-only details. Returning from details restores the directory page. Missing
or malformed employee IDs display Employee not found. Edit opens a populated form
with Reset, discard confirmation, and a Reload latest record action. Saves preserve
the employee ID and creation timestamp, detect stale/deleted records, and update
email reservations atomically. Unchanged saves do not rewrite the record. Successful
updates return to Employees with a notification; errors preserve the draft.
Individual Delete and Bulk Delete confirm before deleting. Select All applies to
the current page only. Successful deletion removes employees and their email
reservations atomically, clears selection, recalculates pagination, and displays
a notification. Failed operations preserve records and allow retry; stale or
inconsistent records abort the entire selection. The ID counter never decreases.
Search matches partial employee IDs, first/last/full names, and emails across the
complete confirmed dataset, ignoring case and surrounding spaces. Department,
status, and employment-type filters combine with search using AND conditions.
Search/filter changes reset the page and selection; Clear Filters resets every
search/filter control. Returning from details preserves search, filters, and page.
Column buttons sort employee ID, name, department, salary, and joining date in
either direction before pagination. Equal values use ascending employee ID as a
tie-breaker. Page sizes are 5, 10, 25, and 50. Changing sorting or page size resets
the page and selection; directory state retains sorting and page size on return.
First/Previous/Next/Last controls show page totals and visible record ranges.
Settings displays administrator identity, role, application version, environment,
and Logout. DEV/QA emulator administrators can confirm Reset Demo Data to restore
the original 50 records, email reservations, and counter 50 atomically. Cancel
preserves records; errors allow retry; completion displays a summary. Reset retains
authentication and unrelated documents. Hosted DEMO has no reset action, and the
service rejects hosted targets before reading credentials or sending requests.
Optional photo management remains separate. GitHub Pages deployment automation is
configured and published at https://mygithub7777.github.io/employee_management_website/ .
The source repository is public as requested. Hosted login and CRUD verification
with the owner's private credentials remain pending.
Hosted Email/Password Authentication and the tested rules/indexes are
deployed, and the owner-provided hosted administrator is authorized. Authenticated
hosted application verification remains a manual check; see the setup guide.


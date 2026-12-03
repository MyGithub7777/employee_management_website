# Employee fixtures and seeding

SRS sections 8–11 define the fields, master choices, dataset, and seed behavior.
`data/employees.json` contains 50 fixed fictional records, EMP0001–EMP0050.
The ten published rows retain their names, departments, designations, salaries,
and status. The owner approved generating the remaining 40 fictional records
because they were not present in the published SRS. Other fields were completed
deterministically with example.com email addresses, synthetic ten-digit mobile
strings, valid dates, fictional addresses, and null profile photo paths.

## Expected totals

| Department | Active | Inactive | Total |
| --- | ---: | ---: | ---: |
| IT | 17 | 3 | 20 |
| HR | 4 | 1 | 5 |
| Finance | 7 | 1 | 8 |
| Sales | 10 | 2 | 12 |
| Operations | 4 | 1 | 5 |
| Total | 42 | 8 | 50 |

Employment types: 30 Full-time, 8 Part-time, 8 Contract, 4 Intern. All gender
options and multiple skill combinations are represented. Master choices are
maintained in `data/masterData.json`; application modules can import the frozen
configuration from `src/constants/masterData.ts`.

The JSON fixture contains the 16 employee business fields. Creation/modification
timestamps are added as actual Firestore server timestamps during initialization.
Records in Firestore therefore contain all 18 SRS fields.

## Local initialization

1. Run `npm run emulators` in one terminal.
2. Copy `.env.example` to `.env.test.local` and set `EMS_TEST_ADMIN_EMAIL` and
   `EMS_TEST_ADMIN_PASSWORD`. Use only emulator credentials here; never use hosted
   credentials or a `VITE_` prefix for passwords.
3. Run `npm run emulators:admin` once to provision an active local administrator.
4. Preview with `npm run seed -- --dry-run`.
5. Initialize with `npm run seed`.

For QA, run `npm run emulators:qa`, provision with
`node scripts/provisionEmulatorAdmin.mjs demo-ems-qa`, and use
`npm run seed:qa -- --dry-run` / `npm run seed:qa`.

DEV and QA share emulator ports, so run one suite at a time. The target project
must match its tracked mode configuration. All endpoints must be loopback;
redirects are rejected. Only `demo-ems-local` and `demo-ems-qa` are accepted.
Hosted projects, including the hosted DEMO, are rejected before credentials are
read or any requests are sent. No cloud credentials or Admin SDK dependency are
needed, and seeding does not create employee login accounts.

## Write behavior

The utility first signs in to the Auth emulator and verifies the administrator's
Firestore profile. It checks the profile again inside the write transaction, so
authorization changes invalidate initialization. The emulator-only owner token
then allows the privileged initialization of 50 employees, 50 normalized email
reservations, and `counters/employeeCounter` with `lastEmployeeNumber: 50` in one
101-write commit. Every create also carries a document-must-not-exist precondition.
Future normal employee creation remains protected by the existing security rules;
the next ID is EMP0051.

Behavior is deliberately conservative:

- An empty dataset is initialized atomically; no partial seed is accepted.
- A dry run validates credentials, fixture, and current state without data writes.
- An exact rerun returns `unchanged: 50`, preserving timestamps.
- Changed, deleted, extra, or partially initialized records/reservations/counters
  cause a refusal. The utility never overwrites or repairs existing data silently.
- Adding EMP0051 through normal CRUD preserves its higher counter; rerunning the
  initial seed refuses rather than resetting it to 50.
- Browser startup, refresh, and login never invoke seeding. Deleted employees
  remain deleted. Test-data reset is a separate feature.

The fixture validator checks field types and exact keys, unique IDs/emails,
fictional email domains, master values, salary precision, and local-calendar age/
joining-date requirements. If the static fixture eventually ages out of the SRS
registration limits, validation will require a deliberate reviewed fixture update.

## Verification

To intentionally replace modified test data, use Settings → Reset Demo Data while
signed in to DEV or QA. Confirm the reset to restore the original 50 records,
reservations, and counter. This is separate from the non-destructive seed command.
The reset rejects hosted targets, preserves authentication and unrelated data,
and reports a completion summary. Failures remain available for retry.

`npm run typecheck` checks application and seed TypeScript. `npm test` covers the
fixture, preserved SRS rows, unsafe targets, invalid fields, and seed-state plans.
`npm run test:firebase` also checks authorized initialization, unchanged reruns,
modified/deleted-data protection, concurrent initializers, and ordinary EMP0051
creation through the actual Firestore security rules. The suite starts isolated
QA emulators, clears its test data, and shuts them down afterward. Stop your QA
emulators before running it.

# Firebase setup and security

Requirements: published SRS sections 5, 7.1, 8–10, 15, 16.6, 22 and 23.

## Environments

| Mode | Firebase project | Services |
| --- | --- | --- |
| Development | `demo-ems-local` | Loopback Auth and Firestore emulators |
| QA | `demo-ems-qa` | Separate emulator dataset |
| Production / hosted DEMO | `employee-management-webs-53599` | Firebase Authentication and Cloud Firestore |

`npm run dev` loads `.env.development`; `npm run dev:qa` loads `.env.qa`;
`npm run build` loads `.env.production`. The environment parser rejects cloud
projects in emulator mode, emulators in hosted mode, invalid/missing public
configuration, and non-loopback emulator endpoints. It never falls back to cloud
when an emulator is unavailable. Hosted access requires HTTPS, except loopback
preview. Public client identifiers supplied by the owner are configuration, not
administrator credentials. The optional analytics and storage SDKs are unused.

## Local setup

Install Node.js 24 LTS, npm, and Java 21, then run `npm ci`. The CLI wrapper also
recognizes an optional portable JRE under `.tools/java21/jdk-*/`. This ignored
runtime was downloaded from Eclipse Adoptium for verification on this machine;
new checkouts should install Java 21 normally or provide `JAVA_HOME`.

```sh
npm run emulators
```

In another terminal:

```sh
npm run dev
```

Services: Authentication `127.0.0.1:9099`, Firestore `127.0.0.1:8080`, Emulator
UI `127.0.0.1:4000`. Emulators start empty and do not import/export data by default.
Stop them with Ctrl+C. Do not expose emulator ports publicly.

Copy `.env.example` to `.env.test.local` and fill `EMS_TEST_ADMIN_EMAIL` and
`EMS_TEST_ADMIN_PASSWORD` locally. These variables have no `VITE_` prefix and
are not bundled into browser code. Then run:

```sh
npm run emulators:admin
```

This creates an emulator account and its `users/{uid}` authorization document.
It rejects existing accounts, hosted project IDs, and missing credentials. It
does not seed employees, counters, or email reservations. The SRS's proposed
local-only credentials may be used by setting these variables; no password is
committed to source. Use the Emulator UI to inspect accounts and authorization.

For QA, use `npm run emulators:qa`, `npm run dev:qa`, and
`node scripts/provisionEmulatorAdmin.mjs demo-ems-qa`. DEV and QA use the same
ports, so run one suite at a time. Parallel workers need separate emulator
instances/ports and project IDs configured deliberately.

## Hosted activation

The owner created a Standard Native Firestore database in `asia-south1`.
The tested `firestore.rules` and index configuration were deployed successfully
on 2 December 2026. Email/Password Authentication is enabled and password-based
sign-in is required. An unauthenticated request to the hosted employees collection
was verified to return HTTP 403. The web app configuration is in `.env.production`.

1. Email/Password Authentication has been enabled for `employee-management-webs-53599`.
   Its reproducible configuration is `auth.providers.emailPassword` in `firebase.json`.
   Do not enable public registration UI.
2. Create the hosted administrator account separately using a private password.
   Never use the emulator password for hosted access or put the hosted password
   in code, Vite variables, source control, or documentation.
3. Through trusted administration, create `users/{Firebase Auth UID}` with only:
   `uid` (matching string), `email` (string), `displayName` (string), `role`
   (`admin`), `isActive` (`true`), and `createdAt` (timestamp). No password field.
4. Authenticate the Firebase CLI with the project owner's account, then deploy:

   ```sh
   node scripts/firebase.mjs login
   node scripts/firebase.mjs deploy --only auth --project employee-management-webs-53599
   node scripts/firebase.mjs deploy --only firestore:rules,firestore:indexes --project employee-management-webs-53599
   ```

   CLI authorization, provider deployment, and rules/index deployment are complete.
   These commands document future redeployments. Review the exact target before
   applying a hosted change. The owner-provided hosted account has been verified
   against Firebase Authentication and authorized with an active administrator
   profile containing only the approved SRS fields and a server creation timestamp.
   Authenticated application verification using the owner's private password
   remains a manual check. Local cloud verification can use
   `npm run dev -- --mode production`; the default DEV command uses emulators,
   where hosted accounts do not exist.
5. Configure the GitHub Pages domain in Authentication → Settings → Authorized
   domains as required. Build with `npm run build`, deploy `dist/` to GitHub Pages
   in the separate website-deployment task, and verify hosted login and access.

Cloud Storage is closed by `storage.rules` and is not initialized or enabled.
If Storage is later enabled, deploy its deny-all rules before adding photo access.
No composite Firestore indexes are required for the current reads; the SRS uses
client-side employee search/sorting. Future query changes must add required indexes.

## Authorization and data integrity

Authentication alone does not grant employee access. Both the session service
and Firestore rules require an active `admin` authorization document matching
the signed-in UID. Browser clients may read their own profile but cannot list
users or create, update, or delete authorization documents. The service watches
authorization changes and clears protected content when access is revoked.

Remember Me uses Firebase browser-local persistence; unchecked uses browser-session
persistence. Logout clears the authenticated UI. Firestore uses memory-only cache,
and cached profiles do not grant access. UI inserts user text using `textContent`.
No registration or password-reset UI is provided in this scope.

Employee documents must have exactly the SRS fields and valid types, names,
email/mobile formats, dates, master values, salary bounds/precision, skills, and
address length. Optional form values are stored as empty strings/arrays or null.
Browser-local age and future-date business validation belongs to the employee
registration/editing feature; security rules validate calendar dates but cannot
infer the browser's local calendar timezone.

The deterministic email reservation key is the trimmed, lowercased email itself.
Email keys cannot contain `/`, a Firestore document-path separator. Employee
creation must atomically create its reservation and increment `employeeCounter`
by one with the matching zero-padded employee ID. Email changes must atomically
release the old reservation and create the new one; deletion must remove the
reservation. Direct reservation updates and arbitrary counter changes are denied.
Employee IDs and creation timestamps are immutable; write timestamps must be
server timestamps. The guarded emulator seeder initializes the 50-record fixture,
email reservations, and counter 50 atomically; see [seeding instructions](seeding.md).
The next ordinary employee ID is EMP0051. Seed commands reject hosted DEMO.
Settings provides a separate, explicitly confirmed DEV/QA emulator reset. Its
service permits only matching demo-ems-local/dev and demo-ems-qa/qa projects on
loopback endpoints, verifies the current account token against the Auth emulator,
and checks the active administrator profile with the user's Firestore token.
An emulator-only owner transaction rechecks that profile, replaces employees and
reservations with the original fixture, and restores employeeCounter to 50.
Users, authentication, other collections, and unrelated counters are preserved.
The public emulator owner token is not a cloud credential. Hosted reset remains
unavailable, with no relaxation of deployed security rules or counter protections.

Registration also supports a genuinely empty database: the first authorized
transaction creates EMP0001, its email reservation, and a counter at 1 together.
Rules do not permit standalone counter initialization or resetting an existing
counter. Existing seeded databases continue from 50. The registration service
checks all fields before starting its transaction and retries a stale rule rejection
only when an authorized server read proves another registration advanced the
counter. Reservations prevent duplicate email addresses across concurrent clients.
The first-record rule update was deployed to the hosted project on 3 December
2026 after registration and security emulator checks passed.

Transient network loss does not discard the draft in a previously confirmed
session. No new/restored session is authorized from cached profiles; active-profile
revocation still clears the form and any pending discard dialog immediately.

## Verification

```sh
npm test
npm run test:firebase
npm run build
npm run build:qa
npm audit --omit=dev
```

Stop other emulators first. Firebase tests start an isolated `demo-ems-qa` suite,
clear only its data, exercise Auth and rules, then stop the suite. Browser checks
are recorded in `docs/test-scenarios.md`. The Firebase CLI still has 13 moderate
transitive development-tool advisories. Production dependencies have none;
`@grpc/grpc-js` and `tar` overrides select patched releases. Do not apply audit's
suggested major Firebase downgrades without reviewing API compatibility.

# GitHub Pages deployment

The repository is named `employee_management_website` as requested by the owner. The current
Vite base is `/employee_management_website/`, and application routes use hashes.
Published URL: https://mygithub7777.github.io/employee_management_website/ .
The repository is public, as requested by the owner for GitHub Free Pages support.
GitHub Actions verification and Pages deployment succeeded on 3 December 2026.
The live Login page loads successfully. Authenticated hosted CRUD remains unverified.

## Repository setup

Source repository: https://github.com/MyGithub7777/employee_management_website . Use a `main` branch.
In repository Settings → Pages, select GitHub Actions as the publishing source.
The workflow in `.github/workflows/deploy.yml` verifies pull requests and pushes
to `main`. Manual runs on `main` also deploy. Other branches do not deploy.

Verification installs locked dependencies with Node 24, sets up Java 21, runs all
unit and isolated emulator integration tests, then runs type checks and the Vite
production build. A failing step prevents artifact upload/deployment. Only `dist/`
is uploaded. The deployment job needs successful verification and uses the
`github-pages` environment. Configure environment protection in repository
settings if additional release review is wanted.

The public `.env.production` Firebase identifiers are bundled in the application.
No Firebase administrator password, service-account key, Firebase CLI token, or
GitHub personal access token is required by this workflow. QA tests use ephemeral
emulator accounts. The workflow never resets hosted data or deploys Firebase rules.
Firestore rules/indexes remain a separate authorized Firebase deployment.

## Firebase readiness

Confirm Email/Password Authentication is enabled for the configured hosted
project and the administrator has an active `users/{uid}` authorization profile.
Add `<github-owner>.github.io` to Firebase Authentication's authorized domains.
Keep the existing restricted Firestore rules and required indexes deployed.
Use only fictional employee data. Hosted reset and optional photo uploads remain
unavailable. Never copy emulator administrator credentials into hosted settings.

## Release verification

After the Actions deployment finishes, record its actual URL and run these checks:

1. Open the published URL and confirm all JavaScript/CSS assets load over HTTPS.
2. Refresh `#/employees` before login; confirm Login appears and no protected data
   is displayed. Sign in with the owner's private hosted credentials.
3. Confirm dashboard counts and directory values match Firestore. Add a fictional
   employee, refresh, search/view/edit it, and verify persistence and timestamps.
4. Delete only the temporary test employee after confirmation; verify its document
   and email reservation disappear. Confirm Logout and protected-route behavior.
5. Verify Settings identifies DEMO and does not offer test-data reset.
6. Check desktop, tablet, and 390px mobile layout, keyboard navigation, dialogs,
   browser errors, and failure/retry behavior. Record results and pending defects
   in `docs/test-scenarios.md`.

GitHub Actions execution and Pages publishing are verified. Adding the Pages domain
to Firebase Authentication's authorized domains was blocked by automatic approval
review because this is a persistent access-setting change requiring specific
approval. That setting remains unchanged. Hosted authentication/CRUD verification
with the owner's private credentials remains pending.

References: [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
and [Vite GitHub Pages deployment](https://vite.dev/guide/static-deploy.html#github-pages).


# Security remediation — 30 October 2026

The application fixes below are implemented and verified for this release. The
production database migration was applied on 30 October 2026 after testing on an
isolated Neon branch. Vercel Authentication for **All Deployments** is enabled, as
requested; both production aliases redirect signed-out requests to Vercel sign-in.
Use the GitHub commit and Vercel deployment status to identify the published build.

## Implemented fixes

- Updated Next.js and its ESLint configuration to 16.4.3 and refreshed vulnerable
  dependencies. Moved the shadcn generator into development dependencies.
- Removed fallback login credentials and signing keys. Authentication fails closed
  when configuration is invalid. Production session cookies are always Secure.
- Added a persistent, atomic limit of 10 login attempts per 15 minutes, shared
  across instances and supplied usernames. Database errors prevent sign-in.
- Added session checks to every dashboard page and previously unguarded protected
  server action. Changing any login credential invalidates existing sessions.
- Centralized local redirect validation, including backslash and normalized-path
  checks.
- Added nonce-based Content Security Policy, frame blocking, MIME-sniffing
  protection, referrer policy, and browser permission restrictions.
- Bounded projection workloads and replaced backtracking regular expressions with
  RE2 for categorization rules.
- Bound the Docker PostgreSQL host port to loopback.

## Verification

- Node 22.23.4: lint, typecheck, all 217 tests, and production standalone build pass.
- All migrations apply to a disposable PostgreSQL 16 database. A concurrency test
  admits exactly 10 of 30 simultaneous attempts, blocks subsequent attempts, and
  verifies expiry. CI now runs this integration check.
- The production standalone container loads the RE2 WASM engine successfully.
- HTTP checks verify protected route redirects, cron rejection without its bearer
  secret, security headers, and matching nonces on every login-page script.
- Browser checks against the disposable database verify invalid and valid login,
  dashboard navigation, projection recalculation, settings save, logout, and
  rejection of dashboard access after logout. No console warnings or errors were
  observed during the checked flow.
- `pnpm audit --prod`: zero reported vulnerabilities in this release's lockfile.
  This result applies to this release, not earlier deployments.
- Full dependency audit: one moderate alert in Drizzle Kit's transitive esbuild
  development server and one low alert in shadcn's transitive deepmerge. There are
  no remaining high or critical audit alerts. These development-tool alerts remain;
  deepmerge has no published patched version, and the legacy esbuild dependency was
  not forcibly replaced across an unsupported version range.

## Production rollout requirements

1. Confirm Production `AUTH_USERNAME` is nonempty, `AUTH_PASSWORD` contains at least
   12 characters, and `AUTH_SECRET` is a random value of at least 32 characters.
   Do not send or commit their values.
2. Migration `0007_login_attempt_limits` is applied to production, including its
   matching Drizzle journal entry. For other environments, use `pnpm db:migrate`
   before publishing the app. The new login flow deliberately refuses access when
   its table is absent.
3. Publish the reviewed code through the normal GitHub/Vercel deployment workflow.
   The new session format signs existing sessions out once.
4. Verify Vercel sign-in, application login, financial pages, and the next scheduled
   price refresh. Scheduled cron delivery through All Deployments protection has
   not been verified; retain the separate bearer-secret check.

Existing regex rules using lookaround or backreferences need rewriting for RE2.
The shared login limit also applies to successful logins and can temporarily block
the owner after a burst. See [deployment guidance](VERCEL.md) for configuration and
operational details.

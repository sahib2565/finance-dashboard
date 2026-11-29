# Deploy your own Finance Dashboard to Vercel

Deploy this repository as a Next.js app in your own Vercel project with hosted
PostgreSQL. Neon is one supported option. Use a free plan where eligible and review
current [Vercel plan terms](https://vercel.com/docs/plans/hobby) and
[Neon pricing](https://neon.com/pricing) before provisioning; this repository does
not grant accounts or guarantee free usage.

For an agent to perform the setup, start with [AGENT_SETUP.md](AGENT_SETUP.md).
Docker is optional for a cloud-only installation. Vercel runs neither Compose nor
the standalone `pnpm worker` process.

## 1. Prepare your project

Use your own clone/fork or uploaded source. Install Node 22.x, the pinned pnpm
version from `package.json`, and the [Vercel CLI](https://vercel.com/docs/cli).

```sh
pnpm install --frozen-lockfile
vercel login
vercel whoami
vercel link
```

Choose your own account/team and a new project, or an existing project you intend
to update. If this folder was copied from another installation, resolve its
`.vercel` link before using deployment commands; do not reuse the previous owner's
project ID. Alternatively import your repository through Vercel's dashboard.

Use the Next.js framework preset and repository root. `vercel.json` supplies the
install/build commands, Frankfurt (`fra1`) function region, and daily cron. Select
a nearby database region where supported. The app needs a server runtime and
cannot be deployed as a static export.

## 2. Configure a hosted database and secrets

Create an empty PostgreSQL database in your own account. Use the provider's
TLS-enabled pooled connection URL for the deployed application. Keep a direct
connection available for database restore operations. Vercel cannot connect to
the `db` Compose hostname or your laptop's `localhost` database.

Set these **Production** variables before deployment, through project settings
or [`vercel env add NAME production`](https://vercel.com/docs/cli/env). Enter secret
values through private input; never place them in Git or command-line arguments.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Hosted PostgreSQL URL with TLS enabled; pooled URL for Neon. |
| `AUTH_USERNAME` | Your single-user login name. |
| `AUTH_PASSWORD` | Unique private password, at least 12 characters. |
| `AUTH_SECRET` | Newly generated random signing secret, at least 32 characters. |
| `CRON_SECRET` | Separate random secret, at least 32 characters. |
| `MARKET_DATA_PROVIDER` | `yahoo` by default. |
| `MARKET_DATA_API_KEY` | Required only for Finnhub or Twelve Data. |

Production cookies are always Secure, regardless of `AUTH_COOKIE_SECURE`; use the
HTTPS deployment URL. Keep Preview databases and credentials separate from
Production. `PRICE_REFRESH_MINUTES` applies only to the standalone worker.

Local Docker and hosted deployments use separate databases by default. There is
no automatic synchronization. Keep `.env` for local work and use a separate ignored
file for hosted administration; do not accidentally point local development at
production. Environment changes require a new deployment to take effect.

## 3. Initialize the intended database

For a new empty database, apply all committed migrations and seed defaults once.
One way to load the configured Production variables privately is:

```sh
# Creates a local secret file; use a new filename if this already exists.
vercel env pull .env.vercel.local --environment=production
# POSIX: restrict permissions; on Windows use an equivalent user-only ACL.
chmod 600 .env.vercel.local
# Run in a shell without a pre-existing DATABASE_URL override.
# These variables apply to this command only and leave the local .env untouched.
DOTENV_CONFIG_PATH=.env.vercel.local pnpm db:migrate
DOTENV_CONFIG_PATH=.env.vercel.local pnpm db:seed
```

The last two commands use POSIX shell syntax. In PowerShell, set
`$env:DOTENV_CONFIG_PATH='.env.vercel.local'`, run the two pnpm commands, then remove
that temporary variable. Existing process environment variables take precedence
over dotenv files: verify the selected database identity privately before running
migrations, and clear conflicting variables first.

The migration history includes `0007_login_attempt_limits`. Login fails closed
without its table or a working database. Use `db:migrate`, not `db:push`; migrations
and seeding are intentionally separate from Vercel builds and previews.

### Optional: copy existing local data

Only copy financial data when the owner requests it. Back up the source and restore
into a **new, empty** hosted database. Use a PostgreSQL custom-format dump including
schema and migration history. Restore through the hosted direct/unpooled URL with
`pg_restore --no-owner --no-acl --exit-on-error`. Keep credentials out of command
arguments, for example through a protected PostgreSQL password file.

Compare table row counts with the source, then apply pending migrations. Do not
initialize an empty schema over restored data or reset the migration journal.
Preserve the original local database and backup. This is a one-time copy, not sync.

## 4. Deploy

After database initialization and environment configuration:

```sh
vercel --prod
```

For a Git-connected project, configure the production branch as `main` and deploy
that branch after setup. Keep `mobile-version` for testing; any preview needs its
own test database. Confirm the deployment reaches Ready and record the HTTPS URL.
The free `vercel.app` hostname is sufficient; a custom domain is optional.

## 5. Verify login and price refresh

Check an unauthenticated dashboard redirect, successful application sign-in,
Overview, Settings, Portfolio, and sign-out. Confirm seed defaults for a fresh
installation, or imported record counts for a restored one. If login is throttled,
wait for its 15-minute window: all attempts share a 10-attempt limit, including
successful attempts. Repeated probes can lock out the legitimate user temporarily.

`vercel.json` schedules `/api/cron/prices` at `0 22 * * *` (22:00 UTC). The route
requires `Authorization: Bearer <CRON_SECRET>` and rejects missing or incorrect
credentials. Vercel supplies the configured secret for scheduled requests. The
route has a 60-second maximum duration; verify provider results in deployment logs.
See [cron authorization](https://vercel.com/docs/cron-jobs/manage-cron-jobs).

Hobby cron jobs run at most daily and may run anywhere within the scheduled hour;
see [current cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing).
Portfolio's Refresh button remains available on demand. An empty portfolio can
successfully refresh zero quotes.

Deployment Protection is a separate Vercel project setting, not something inherited
from this repo. Inspect the new project's settings and test any enabled Vercel
sign-in gate separately from the application's login. Verify the next scheduled
refresh under the actual protection settings; a manual bearer request alone does
not prove scheduled delivery. Keep the app's login and cron checks intact.

## Updates and recovery

Back up the hosted database before schema changes, apply pending migrations to the
intended database, then deploy. Keep database backups and recovery credentials in
your own storage, and test restores against a disposable database. Historical notes
about another owner's backup job or deployment protection do not configure either
for your copy.

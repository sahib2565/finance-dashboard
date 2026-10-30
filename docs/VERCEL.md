# Vercel Hobby deployment

Use a Vercel **Hobby** project and a Neon **Free** PostgreSQL project. Select a European database region close to Vercel's Frankfurt (`fra1`) region. Use the free `vercel.app` domain. This setup requires no paid subscription.

## Runtime configuration

Import `sahib2565/finance-dashboard` in Vercel as a Next.js project. The repository pins Node 22 and pnpm 10.14.0. `vercel.json` defines the build and the daily price-refresh job.

Configure these as server-only Production environment variables before deployment:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon's pooled PostgreSQL URL with TLS enabled |
| `AUTH_USERNAME` | Your dashboard login name |
| `AUTH_PASSWORD` | A unique private password with at least 12 characters |
| `AUTH_SECRET` | A newly generated random secret with at least 32 characters |
| `AUTH_COOKIE_SECURE` | Optional; Vercel and production cookies are always Secure |
| `CRON_SECRET` | A separate random secret, at least 32 characters |
| `MARKET_DATA_PROVIDER` | `yahoo`, or the existing configured provider |
| `MARKET_DATA_API_KEY` | Only if required by the configured provider |

Keep database credentials, passwords, and signing secrets out of Git. Preview deployments should use a separate test database and separate secrets.

The security update requires migration `0007_login_attempt_limits` **before** deploying the new app. Run `pnpm db:migrate` against the intended database using its configured connection; this adds only the login-attempt table. The app refuses sign-in when the limiter database or table is unavailable.

Login permits at most 10 attempts per 15-minute window across all instances, IPs, and supplied usernames. Successful attempts also count. A shared single-user bucket keeps storage bounded and prevents rotating usernames or IPs from bypassing throttling. A burst can temporarily block even the correct password until the window expires.

There are no fallback credentials in any environment. Verify the password and signing secret meet the lengths above before deployment. The new token format signs everyone out once; changing the username, password, or signing secret also invalidates existing cookies. Production self-hosting now requires HTTPS; use the development server for local plain HTTP.

Vercel Authentication is configured for **All Deployments** as requested, including production aliases. Test from a signed-out browser to confirm the Vercel sign-in gate. Keep the separate application login and cron bearer checks. Verify the next scheduled price refresh after changing deployment protection; do not add a public exemption or weaken the cron secret to bypass it.

Regular-expression categorization rules now use RE2, with 512-character patterns and 10,000-character descriptions. Backreferences and lookaround are unsupported; existing incompatible rules stop matching and need rewriting. Projection horizons are limited to integer values from 0 to 100 years.

## Copying existing local data

Create a fresh hosted database. Take a PostgreSQL custom-format dump of the local database including its schema and migration history. Restore it using Neon's direct (unpooled) connection, with ownership and grants omitted. Compare table row counts between the local database and the restored copy before switching the hosted app to it. Preserve the local database.

After restoring, run any pending migrations against the hosted database. Do not initialize an empty schema over the restored data. Do not run migrations during every Vercel build or preview deployment.

For a genuinely new empty deployment, initialize the hosted database with `pnpm db:migrate` and `pnpm db:seed` instead.

## Price refresh on the free plan

Vercel does not run `pnpm worker` as part of this deployment. The authenticated `/api/cron/prices` route replaces that worker with a daily scheduled refresh at `0 22 * * *` (22:00 UTC). Hobby cron jobs may run at any point within the scheduled hour. The existing Portfolio Refresh button remains available for on-demand updates. `PRICE_REFRESH_MINUTES` affects only the standalone local/Docker worker.

The cron route requires `Authorization: Bearer <CRON_SECRET>`, which Vercel supplies automatically. Requests fail closed if the secret is absent or incorrect. Its function duration is capped at 60 seconds. Confirm refresh results after deployment; market providers can impose network or rate limits independently of Vercel.

## Deployment checks

Verify the login page, rejection of unauthenticated dashboard access, successful login, restored transaction counts, portfolio display, and authorized price refresh. Confirm the project remains on Hobby and the database on Free.

References: [Vercel Hobby](https://vercel.com/docs/plans/hobby), [cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing), [cron authorization](https://vercel.com/docs/cron-jobs/manage-cron-jobs), [Neon Free](https://neon.com/pricing).

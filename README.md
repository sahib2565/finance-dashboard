# Finance Dashboard

A self-hostable, single-user personal finance dashboard for transactions, spending,
investments, cash accounts, assets, debts, and financial goals. Import your own CSVs,
manage records in the app, and keep your data in PostgreSQL. The interface supports
light and dark themes; the initial base currency is EUR.

## Set up with an AI agent

Clone or download the repository into your own project folder and open it in your
coding agent. Give it this prompt:

> Set up this Finance Dashboard as my own project. Read AGENTS.md and follow
> docs/AGENT_SETUP.md. Ask whether I want local Docker only or local Docker plus
> Vercel. Install missing prerequisites for my choice, generate fresh credentials,
> initialize my database, and verify that I can sign in.

The [agent setup guide](docs/AGENT_SETUP.md) walks the agent through installation,
configuration, and verification. It asks for your hosting choice before making
changes. Missing Docker and Vercel CLI installations are attempted automatically
when needed. Account sign-in, administrator prompts, and any required reboot still
need your participation. Vercel also needs a hosted PostgreSQL database.

Use a clean clone for a new owner. Copying an existing working folder can also copy
private `.env` files, deployment links, and someone else's credentials.

## Features

| Area | What it does |
| --- | --- |
| Overview | Net worth, cash, portfolio, assets, debt, spending, and yearly/lifetime goals for Net worth, Portfolio, Cash, or Debt. |
| Transactions | Search, filter, add, edit, and delete transactions; distinguish personal/family spending and link expenses to debt payments. |
| Spending | Monthly and yearly category breakdowns, top merchants, trends, and rule-based categorization. Transfers are excluded; family transactions are included. |
| Portfolio | Manage holdings, cost basis, exchange and purchase currency; refresh market quotes and view allocation and gains in the base currency. |
| Assets | Track property, vehicles, and other valuables with dated valuations and annual appreciation or depreciation. |
| Debt | Track remaining balances, fixed payments, opening progress, linked payments, and estimated payoff. |
| Projections | Freedom Date Calculator: model retirement spending, dividends, share sales, inflation, and a 35% retirement crash; compare income and portfolio value in nominal or today's money, inspect annual cash flows, and save plans. Also compare compound-growth scenarios. |
| Import | Map CSV headers, preview rows, and import transactions or holdings with duplicate detection. |
| Settings | Set base currency, theme, projection defaults, and cash/bank account balances. |

### How balances and estimates work

- Net worth combines cash accounts, portfolio value, and estimated asset values,
  minus remaining debt. The historical net-worth chart uses cumulative transaction
  cash flow as a proxy; it is not a historical valuation of every holding and asset.
- Portfolio and asset valuations use reference FX rates. Stock purchase currency
  is separate from quote currency; changing Settings does not re-denominate stored
  costs. Foreign-currency gains use current FX, not historical tax-accounting FX.
  Missing, invalid, or more than seven-day-old FX rates make valuations unavailable.
  Cash and debt totals currently sum stored amounts without FX conversion: keep
  those records in your base currency for meaningful Overview totals.
- Assets compound from their valuation date. They contribute to net worth, but do
  not change spending or portfolio projections. Avoid counting bank balances and
  stocks again as assets.
- Debt balances decrease through linked payments, including partial payments.
  Time passing alone does not pay down a debt. Editing or deleting a payment
  recalculates the balance; deleting a debt keeps its transactions. Payments must
  match the debt currency and fall between its tracking start and today.
- Goals are balance targets. Overview records completion when it observes an
  eligible balance; yearly goals track during the selected UTC calendar year.
  Completed goals retain their recorded achievement after balances change.
- Freedom Date starts with the live portfolio balance, which can be overridden.
  Ages, spending, dividend yield, and returns are editable assumptions; yield is
  not fetched from holdings. Total return already includes dividends. The model
  reinvests dividends and adds fixed monthly savings before retirement, then pays
  spending from dividends, other income, and share sales. Inflation changes spending
  annually; optional healthcare rises two percentage points faster, while mortgage
  payments stay fixed until their payoff age. The optional crash happens once at
  retirement. The freedom date is the earliest whole retirement age that funds
  spending through the selected end age, not a guarantee of perpetual income.
  Taxes, fees, and variable market returns are excluded. Saved freedom plans keep
  their starting balance and currency separately from growth scenarios; use
  **Use current portfolio value** to update a loaded plan to the live balance.

## Local Docker

Requires a running Docker engine and Compose **2.24.4 or newer** for the override
below. Host Node.js and pnpm are unnecessary for this path. See the
[agent installation steps](docs/AGENT_SETUP.md#2-install-missing-prerequisites) if
Docker is missing.

1. Copy `.env.example` to `.env` **only if `.env` does not already exist**.
2. Set `AUTH_USERNAME`, a unique `AUTH_PASSWORD` of at least 12 characters, and a
   random `AUTH_SECRET` of at least 32 characters. For example, generate the secret
   with `openssl rand -hex 32`. Keep `AUTH_COOKIE_SECURE=false` for local HTTP.
3. Create `compose.local.yaml` in the repository root with the following contents:

```yaml
services:
  app:
    build:
      target: worker
    command: ["pnpm", "dev", "--hostname", "0.0.0.0"]
    environment:
      NODE_ENV: development
      AUTH_COOKIE_SECURE: "false"
    ports: !override
      - "127.0.0.1:3000:3000"
```

This uses the existing full-source Docker stage to run the development server,
with the app accessible only on this computer. The base Compose file supplies
PostgreSQL, migrations, seeding, and the background price worker. The
[`!override` tag](https://docs.docker.com/reference/compose-file/merge/#replace-value)
replaces the base port mapping instead of adding another one.

```sh
docker compose -f docker-compose.yml -f compose.local.yaml config --quiet
docker compose -f docker-compose.yml -f compose.local.yaml up --build -d
docker compose -f docker-compose.yml -f compose.local.yaml ps -a
```

Wait for `migrate` to exit successfully and for `app`, `db`, and `worker` to stay
running. Open [localhost:3000](http://localhost:3000) and sign in. Set your base
currency and cash accounts in Settings, then import your CSVs. Seeding adds default
categories, categorization rules, and settings; it does not import sample finances.

Rebuild after source changes: this recipe copies source into the image and does
not mount it for live editing.

```sh
# Update/rebuild after pulling changes; migrations and seeding run before startup.
docker compose -f docker-compose.yml -f compose.local.yaml up --build -d
# Inspect startup problems locally; redact secrets before sharing logs.
docker compose -f docker-compose.yml -f compose.local.yaml logs --tail=100 app migrate worker
# Stop while preserving the database volume.
docker compose -f docker-compose.yml -f compose.local.yaml down
```

PostgreSQL persists in the Compose project's `pgdata` volume. Keep the project name
stable when restarting; renaming the folder can select a different volume. Avoid
`down -v` unless you intend to delete that project's database. Back up before upgrades.
The base stack binds PostgreSQL to `127.0.0.1:5432` and uses local-only development
credentials. Its service connection URLs are defined in `docker-compose.yml`;
changing `.env`'s `DATABASE_URL` alone does not redirect these containers.

### Production self-hosting

The base stack runs the production standalone server:

```sh
docker compose -f docker-compose.yml up --build -d
```

Put it behind an HTTPS reverse proxy, restrict direct access to port 3000, and use
your HTTPS URL for sign-in. Production always uses Secure session cookies;
`AUTH_COOKIE_SECURE=false` does not disable this. TLS termination is not included
in the base Compose file. Use the local override above for local HTTP access.

## Local Node development

Use Node **22.x** and the pinned **pnpm 10.14.0**. Create and configure `.env` as
above. With PostgreSQL installed locally, use its connection URL; alternatively
start just the repository's database container:

```sh
docker compose -f docker-compose.yml up -d db
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:seed
pnpm dev
```

The example `DATABASE_URL` connects to that container through localhost. Open
[localhost:3000](http://localhost:3000). Run `pnpm worker` in another terminal for
background quotes, or use Portfolio's Refresh button. Keep this database separate
from hosted production while developing.

## Vercel

Follow [docs/VERCEL.md](docs/VERCEL.md) for a fresh deployment in **your own** Vercel
project with hosted PostgreSQL, or let the agent handle it as part of setup.
Local Docker and Vercel use separate databases by default; there is no automatic
synchronization. The deployment guide also covers an intentional copy of local data.

Vercel runs the Next.js app and the daily `/api/cron/prices` job. It does not run
Docker Compose or the standalone worker. The configured cron is `0 22 * * *`
(22:00 UTC); Portfolio also supports on-demand refresh.

## Environment variables

Keep all values server-side and out of Git. `.env.example` is the template. Local
Node tools read `.env`; configure hosted values separately in Vercel.

| Variable | Required / default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Required for Node/Vercel; supplied by Compose | PostgreSQL connection string. Use a TLS-enabled hosted URL for Vercel. |
| `AUTH_USERNAME` | Required | Single-user login name. |
| `AUTH_PASSWORD` | Required, 12+ characters | Unique login password; there is no fallback. |
| `AUTH_SECRET` | Required, 32+ characters | Random session-signing secret. |
| `AUTH_COOKIE_SECURE` | `false` in local development | `true` requires HTTPS in development; production/Vercel always require HTTPS. |
| `MARKET_DATA_PROVIDER` | `yahoo` | `yahoo`, `finnhub`, or `twelvedata`. |
| `MARKET_DATA_API_KEY` | Required for Finnhub/Twelve Data | Market provider credential; leave empty for Yahoo. |
| `PRICE_REFRESH_MINUTES` | `15` | Standalone worker cadence; values of 60 or more schedule hourly. Does not control Vercel cron. |
| `CRON_SECRET` | Required for Vercel cron | Separate random secret; use at least 32 characters. |

Changing any login credential invalidates existing sessions. Sign-in uses a shared
PostgreSQL limit of 10 attempts per 15 minutes, including successful attempts;
apply migrations before starting the app. A missing limiter table or unavailable
database prevents login.

## CSV imports

The Import page maps your headers to canonical fields. Examples are in
[`samples/`](samples/); import them only if you want demonstration records.

| Import | Required | Optional |
| --- | --- | --- |
| Transactions | `date`, `description`, `amount` | `type` (`debit`/`credit`), `currency`, `account`, `category` |
| Stocks | `ticker`, `quantity`, average price per share (`medium price` / `unit_cost`) **or** total `cost_basis` | `exchange`/`market`, `purchase_date`, `account`, `currency` |

```csv
ticker,quantity,medium price,market,currency
AAPL,12,150.00,US,USD
NVDA,10,90.00,US,USD
```

Stock `currency` is the purchase-cost currency; omitted values use the configured
base currency. Quotes retain their trading currency. Re-importing identical rows
is deduplicated; changing an imported row can change its identity. Existing linked
debt payments preserve their edited financial fields and debt link on re-import.

## Development reference

Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Drizzle ORM,
PostgreSQL 16, Recharts, Zod, decimal.js, Vitest, and a node-cron quote worker.
Exact versions and scripts live in [`package.json`](package.json).

| Command | Purpose |
| --- | --- |
| `pnpm dev` / `pnpm build` / `pnpm start` | Development server / production build / production server |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | ESLint / TypeScript / Vitest |
| `pnpm db:generate` / `pnpm db:migrate` / `pnpm db:seed` | Generate migrations / apply migrations / seed defaults |
| `pnpm worker` | Background quote refresh |

CI runs lint, type checking, unit tests, a PostgreSQL-backed login-limit integration
check, the Next.js build, and a Docker app image build. Use committed migrations for
setup and upgrades; `db:push` is not the deployment workflow.

```text
app/(dashboard)/   Feature pages
app/actions/       Authenticated server actions
app/api/cron/      Hosted price-refresh endpoint
components/        UI, navigation, charts, and state components
lib/db/            Database schema, client, and seed
lib/server/        Financial calculations and persistence
lib/market/        Quote providers, exchange mapping, and FX
lib/schema/        CSV contracts and column mapping
drizzle/           Committed database migrations
worker/            Standalone scheduled quote refresh
samples/           Example imports
tests/             Unit and integration checks
docs/              Setup, deployment, design, and historical notes
```

[`AGENTS.md`](AGENTS.md) is the agent entry point; `CLAUDE.md` references it too.
[`MASTER_PLAN.md`](MASTER_PLAN.md), [`docs/TASK_BOARD.md`](docs/TASK_BOARD.md), and
[`docs/AGENT_TEAM.md`](docs/AGENT_TEAM.md) describe the original build plan and
history, not prerequisites for a fresh installation.

## License

Personal project — all rights reserved by the owner.

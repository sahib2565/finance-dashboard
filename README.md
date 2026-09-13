# Finance Dashboard

A self-hostable, single-user **personal finance command center**: spending analytics, a
near-realtime investment portfolio, debt tracking, and net-worth projections — all driven by CSV
files you control. Dark-first UI inspired by the premium-minimal feel of Umbrel.

> Planning docs live in [`docs/`](docs) and [`MASTER_PLAN.md`](MASTER_PLAN.md). This README covers
> running the app; the plan covers the why/how and the multi-agent build process.

## Features

- **Overview** — net worth, monthly spend, portfolio value, total debt, with trends.
- **Spending** — spend by category, trend over time, top merchants, rule-based auto-categorization.
- **Portfolio** — holdings valued against near-realtime prices, gain/loss, allocation, on-demand refresh.
- **Debt** — balances, APR, amortization, projected payoff.
- **Projections** — compound-growth forecast with adjustable return/contribution/horizon.
- **Import** — upload CSVs, map columns, idempotent ingestion (re-importing never duplicates).

## Tech stack

Next.js 16 (App Router, Server Actions) · React 19 · TypeScript (strict) · Tailwind v4 · shadcn/ui ·
Drizzle ORM on PostgreSQL · Recharts · Zod · decimal.js · a small node-cron price worker · Docker ·
GitHub Actions · pnpm.

## Quick start (Docker — recommended)

```bash
cp .env.example .env        # edit if you want a market-data API key, etc.
docker compose up --build
```

## Refresh (Docker)

```bash
docker-compose down
docker-compose build
docker-compose up -d
```

This brings up Postgres, runs migrations + seed once, then starts the app and the price worker.
Open <http://localhost:3000>, go to **Import**, and upload your CSVs (samples in [`samples/`](samples)).

## Local development

Requires Node 20+ and pnpm. Point `DATABASE_URL` at a local Postgres or a free [Neon](https://neon.tech) database.

```bash
pnpm install
cp .env.example .env        # set DATABASE_URL
pnpm db:migrate             # apply schema
pnpm db:seed                # default categories + rules + settings
pnpm dev                    # http://localhost:3000
pnpm worker                 # (optional) background price refresh
```

## Environment variables

| Var | Required | Default | Notes |
|---|---|---|---|
| `DATABASE_URL` | ✅ | — | postgres.js connection string (container or Neon pooled URL). |
| `MARKET_DATA_PROVIDER` | — | `yahoo` | `yahoo` (no key) · `finnhub` · `twelvedata`. |
| `MARKET_DATA_API_KEY` | for finnhub/twelvedata | — | Provider API key. |
| `PRICE_REFRESH_MINUTES` | — | `15` | Worker refresh cadence. |
| `AUTH_PASSWORD` / `AUTH_SECRET` | — | — | Optional single-user gate. |

## CSV formats

The import UI maps your real headers to these canonical fields, so exact names don't have to match.

**Transactions** — required: `date`, `description`, `amount`; optional: `type` (debit/credit),
`currency`, `account`, `category`.

**Stocks (portfolio)** — required: `ticker`, `quantity`, and **`medium price`** (average price per
share; cost basis is computed as `quantity × medium price`). Optional: `purchase_date`, `account`,
`currency`. A precomputed total `cost basis` column is accepted as an alternative to medium price.

```csv
ticker,quantity,medium price,market
AAPL,12,150.00,US
NVDA,10,90.00,EXTR
```

## Scripts

| Script | What it does |
|---|---|
| `pnpm dev` / `pnpm build` / `pnpm start` | Next.js dev / production build / serve |
| `pnpm typecheck` · `pnpm lint` · `pnpm test` | TypeScript · ESLint · Vitest |
| `pnpm db:generate` · `pnpm db:migrate` · `pnpm db:seed` | Drizzle migration generate / apply / seed |
| `pnpm worker` | Run the price-refresh cron worker |

## Project structure

```
app/
  (dashboard)/        # feature pages (overview, spending, portfolio, debt, projections, …)
  actions/            # server actions (the typed API surface)
lib/
  db/                 # Drizzle schema, client, seed
  server/             # engines: ingestion, categorize, portfolio, debt, projection, analytics
  market/             # market-data providers (yahoo/finnhub/twelvedata) + refresh
  schema/             # CSV contracts (Zod)
  money.ts env.ts types.ts
components/            # ui (shadcn + primitives), shell, charts, states
worker/               # standalone cron worker
drizzle/              # generated migrations
samples/              # example CSVs
docs/                 # MASTER_PLAN companion docs
```

## Deployment

- **Self-host:** `docker compose up` (described above).
- **Vercel:** deploy the app, set `DATABASE_URL` to a Neon database, run migrations, and use Vercel
  Cron (or the worker container) for price refresh.

## License

Personal project — all rights reserved by the owner.


### Portfolio FX and yearly spending

Portfolio valuation retains each quote's currency and converts position market values into the configured base currency before summing. Cost basis stays stored in its original purchase currency for editing; its reporting equivalent uses the same current FX rates. Gains for foreign-currency costs are therefore a current-rate estimate, not tax-accounting or historical-FX gains. Quotes remain displayed in their trading currency. Daily reference rates come from [Frankfurter v1](https://frankfurter.dev/v1/), are cached for one hour, and show their reference date. Missing/invalid rates or rates over seven days old make valuation unavailable rather than assuming parity. No financial amounts are sent to the FX provider. GBp/GBX quotes are normalized to GBP at ingestion.

Stock CSV `currency` means **purchase-cost currency**, independent of exchange and quote currency; omitted values use Settings' base currency (EUR by default). Existing rows are never re-denominated automatically. Manual position editing includes a purchase-cost currency field.

Spending supports Monthly and Yearly views. `?year=2026` selects January 1 through December 31 for By category, Category breakdown, Top merchants, and the twelve monthly trend buckets. `?month=2026-08` keeps the monthly breakdown and existing trailing trend. Transfers remain excluded and family transactions remain included in Spending, matching the existing scope. Years without spending show an empty breakdown.

### Assets

The **Assets** navigation page tracks property, vehicles, and other valuables. Add, edit, or delete an asset with its name, value, currency, annual percentage change, valuation date, and optional notes. Negative percentages represent depreciation. Record a new value and date when you get an updated appraisal. Avoid adding bank balances or stocks already tracked elsewhere.

The page shows estimated value today, value one year ahead, and annual change. Estimates compound from the valuation date using elapsed UTC calendar days divided by 365.25. A 0% rate keeps the value unchanged; −100% produces zero after the valuation date. Entered values remain preserved. Totals convert to the base currency using the existing daily FX service and contribute to Overview net worth; they do not change spending, income, the spending budget, or portfolio projections. Future FX changes are not forecast.

This update adds the `assets` table through migration `0003_clean_sentinels.sql`. For a local Node setup, run `pnpm db:migrate` before starting the updated app. For Docker, run `docker compose up --build -d` so the migration service runs before the app and worker.

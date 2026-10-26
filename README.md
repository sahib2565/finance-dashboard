# Finance Dashboard

A self-hostable, single-user **personal finance command center**: spending analytics, a
near-realtime investment portfolio, debt tracking, and net-worth projections — all driven by CSV
files you control. Dark-first UI inspired by the premium-minimal feel of Umbrel.

> Planning docs live in [`docs/`](docs) and [`MASTER_PLAN.md`](MASTER_PLAN.md). This README covers
> running the app; the plan covers the why/how and the multi-agent build process.

## Features

- **Overview** — net worth, monthly spend, portfolio value, total debt, trends, and yearly/lifetime net-worth, portfolio, cash and debt objectives.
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

## Transactions search

Transactions search shows income, spending, and net totals across **all matching transactions**, including other pages. Totals are grouped by the transaction's original currency; different currencies are never added together. The summary follows the submitted search and remains tied to those results while you edit the search field. Personal and family transactions are both included, matching the table.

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

### Paying debts through transactions

When adding or editing an expense in Transactions, choose **Debt payment (optional)** and select an ongoing debt. The spending category becomes **Debt** automatically. Its amount reduces the debt's remaining total immediately; months left are the remaining total divided by the monthly payment, rounded up. Partial payments reduce the balance and progress bar even when they do not cover a full installment. Multiple payments in the same month are supported.

Editing, moving, unlinking, or deleting a payment recalculates the affected debts from the saved transactions. Fully paid debts remain selectable when editing their existing payments. Payments must use the debt's currency, be dated from its tracking start through today, and not exceed its remaining balance. The personal/family flag affects the personal budget as before, but both kinds reduce a linked debt. Re-importing a linked CSV transaction preserves its edited amount, currency, type, debt link, and category.

Migration `0004_lying_whizzer.sql` adds debt links and the Debt category. It preserves the old calendar-based progress as **Opening progress** at upgrade time. After that, time passing alone never reduces a balance; only linked payments do. Transactions before the tracking start cannot be linked because earlier progress is already included. The payoff date is an estimate assuming continued monthly payments. The existing fixed-payment total includes scheduled interest; this feature does not calculate lender-specific early-repayment interest savings or fees. Editing debt terms keeps payment history; deleting a debt retains its spending transactions and removes their link.

Run `pnpm db:migrate` for a local Node setup, or `docker compose up --build -d` to update Docker and run the migration before the app starts.

### Financial objectives

Overview includes **Yearly**, **Lifetime**, and **Completed goals**. Use Add goal to choose a name, **Goal type** (Net worth, Portfolio, Cash, or Debt), target amount, and either a calendar year or no deadline. Existing goals retain their Net worth type. Open goals can be edited, including their type.

Net worth, portfolio, and cash goals complete at or above the target. Debt goals complete when **total remaining debt** is at or below the target; zero means debt-free. Debt progress uses the starting balance saved on the first eligible Overview visit, and shows the amount still to repay. Changing an open debt goal's target, type, year or scope restarts its baseline; renaming it does not. Yearly goals are balance targets, not annual contributions.

Completion is recorded when Overview observes an eligible balance. Yearly goals track only during their selected UTC calendar year. Historical achievements are not inferred from today's balance. Completed goals retain their date and observed balance after later changes; their type, target, scope and year are locked, while renaming and deletion remain available. Targets retain their original currency when Settings changes, using reference FX for progress.

Apply migrations with `pnpm db:migrate`, or rebuild/start the Docker stack (its migrate service applies them automatically). Migration `0006_robust_human_torch.sql` adds goal types and debt baselines while preserving existing goals and completion records.

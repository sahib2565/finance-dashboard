# Data Model & CSV Contracts

> The database schema, the two CSV ingestion contracts, money representation, and the dedupe strategy.
> This is a **contract**: code conforms to it; changes happen here first (same PR). Companion to
> [../MASTER_PLAN.md](../MASTER_PLAN.md). Owner: **Data/DB agent** (CSV specs co-owned with Backend).

> ⚠️ The exact CSV columns below are a **proposed default**. They will be finalized in task
> [T0.2](TASK_BOARD.md) against the owner's *real* exports. Bring 5–10 anonymized rows of each file.

> 📝 **Implemented since v1 (not yet reconciled into the table specs below):** base currency defaults to
> **EUR**; the stocks contract uses `ticker, quantity, medium price` (avg price/share → cost basis =
> qty × price). Added a **`cash_accounts`** table (name + balance) whose combined total feeds net worth
> (`net worth = cash + portfolio − debt remaining`). **`debts`** now use the European model —
> `monthly_payment_minor`, `taeg`, `months_total`, `start_date` (completion auto-advances by elapsed
> months) — replacing the earlier balance/APR/amortization columns. Transactions gained an
> `is_personal` flag (set per-upload; family-tagged rows are excluded from the personal budget).
> `securities` gained an **`exchange`** field (e.g. `XETR`, `MILANO BORSA`); identity is now
> (ticker, exchange) and the market client resolves the provider symbol from it (Yahoo suffixes:
> XETRA→`.DE`, Borsa Italiana/Milano→`.MI`, LSE→`.L`, US→none, …). The stocks CSV gains an
> optional `exchange` column. Transactions and holdings also support **manual add/edit/delete**
> (dialogs on their pages): manual transactions get a random `manual:` dedupe key (never merged
> with CSV rows), manual holdings reuse the (ticker, exchange, account) identity (merged with
> imports), and `is_personal` is editable per row via a Personal/Family toggle.

---

## 1. Core principles for the data layer

1. **Money = integer minor units.** Every monetary column stores an integer in the currency's smallest
   unit (e.g. cents for USD) as `bigint`, plus a `currency` (ISO‑4217) where relevant. No floats, ever.
   Display formatting and decimal math happen in code via a decimal/money library.
2. **Dates are dates.** Store `date` for calendar events (transaction date) and `timestamptz` for
   machine events (price capture, created/updated). Persist the original raw string when parsing is lossy.
3. **Idempotent ingestion.** Every importable row has a deterministic **dedupe key**; ingestion upserts
   on that key so re-uploading a file never duplicates.
4. **Preserve the source.** Keep `raw_description` / `source_file` / `imported_at` so we can re-derive,
   audit, and debug categorization without re-uploading.
5. **Human overrides win.** A manual category override on a transaction is flagged and never overwritten
   by the rules engine on re-import.

---

## 2. Entity-relationship overview

```mermaid
erDiagram
    CATEGORIES ||--o{ CATEGORIES : "parent_of"
    CATEGORIES ||--o{ TRANSACTIONS : "categorizes"
    CATEGORIES ||--o{ CATEGORIZATION_RULES : "targets"
    SECURITIES ||--o{ HOLDINGS : "held_as"
    SECURITIES ||--o{ PRICE_SNAPSHOTS : "priced_by"
    DEBTS ||--o{ DEBT_PAYMENTS : "receives"
    SETTINGS ||..|| SETTINGS : "singleton"

    TRANSACTIONS {
        uuid id PK
        date txn_date
        text description
        text raw_description
        bigint amount_minor
        char currency
        text type "debit|credit"
        uuid category_id FK
        boolean category_locked
        text account
        text dedupe_key UK
        text source_file
        timestamptz imported_at
    }
    CATEGORIES {
        uuid id PK
        text name
        uuid parent_id FK
        text color
        text icon
        boolean is_income
    }
    CATEGORIZATION_RULES {
        uuid id PK
        text match_type "contains|equals|regex"
        text pattern
        text amount_sign "any|debit|credit"
        uuid category_id FK
        int priority
        boolean enabled
    }
    SECURITIES {
        uuid id PK
        text ticker UK
        text name
        text asset_type "equity|etf|crypto|other"
        char currency
    }
    HOLDINGS {
        uuid id PK
        uuid security_id FK
        numeric quantity
        bigint cost_basis_minor
        char currency
        date purchase_date
        text account
        text dedupe_key UK
        text source_file
        timestamptz imported_at
    }
    PRICE_SNAPSHOTS {
        uuid id PK
        uuid security_id FK
        bigint price_minor
        char currency
        timestamptz captured_at
        text source
    }
    DEBTS {
        uuid id PK
        text name
        text type "credit_card|loan|mortgage|other"
        bigint balance_minor
        char currency
        numeric apr
        bigint min_payment_minor
        int due_day
        date opened_on
    }
    DEBT_PAYMENTS {
        uuid id PK
        uuid debt_id FK
        date paid_on
        bigint amount_minor
        bigint principal_minor
        bigint interest_minor
    }
    PROJECTION_SCENARIOS {
        uuid id PK
        text name
        numeric annual_return_pct
        bigint monthly_contribution_minor
        int horizon_years
        numeric volatility_pct
        jsonb extra
    }
    SETTINGS {
        uuid id PK
        char base_currency
        numeric default_return_pct
        bigint default_contribution_minor
        int price_refresh_minutes
        text theme
        timestamptz updated_at
    }
```

> If A1 (single-user) changes to multi-user, add a `users` table and a `user_id` FK on every owned
> table, plus row-level scoping in every query. Designed to be additive.

---

## 3. Table specifications

### `transactions`
The spine of spending analytics.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `txn_date` | date | Calendar date of the transaction. |
| `description` | text | Cleaned/normalized merchant or memo. |
| `raw_description` | text | Original string from CSV (for re-categorization). |
| `amount_minor` | bigint | Integer minor units. Sign convention below. |
| `currency` | char(3) | ISO‑4217; defaults to base currency if absent. |
| `type` | text | `debit` (spend) or `credit` (income/refund). |
| `category_id` | uuid FK → categories | Nullable until categorized. |
| `category_locked` | boolean | `true` = manual override; rules won't touch it. |
| `account` | text | Optional source account label. |
| `dedupe_key` | text **unique** | See §6. |
| `source_file` | text | Filename of the import. |
| `imported_at` | timestamptz | |

**Sign convention:** store `amount_minor` as a **positive magnitude** and use `type` for direction
(`debit` reduces, `credit` increases). Aggregations interpret sign from `type`. (Document this once and
keep it consistent — mixing signed amounts and a type column is the classic finance-data bug.)

Indexes: `(txn_date)`, `(category_id)`, `unique(dedupe_key)`, optional `(account, txn_date)`.

### `categories`
Hierarchical (parent/child) so e.g. *Food → Groceries / Dining*.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `name` | text | |
| `parent_id` | uuid FK → categories | Null for top-level. |
| `color` | text | Token-aligned chart color. |
| `icon` | text | Icon name. |
| `is_income` | boolean | Distinguishes income categories from spend. |

### `categorization_rules`
Ordered rules applied to uncategorized (or unlocked) transactions.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `match_type` | text | `contains` \| `equals` \| `regex`. |
| `pattern` | text | Matched against `raw_description`/`description`. |
| `amount_sign` | text | `any` \| `debit` \| `credit`. |
| `category_id` | uuid FK | Target category. |
| `priority` | int | Lower runs first; first match wins. |
| `enabled` | boolean | |

### `securities`
One row per distinct instrument.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `ticker` | text **unique** | Normalized (uppercase). |
| `name` | text | Resolved from provider when possible. |
| `asset_type` | text | `equity` \| `etf` \| `crypto` \| `other`. |
| `currency` | char(3) | Quote currency. |

### `holdings`
The owner's positions (from `stocks.csv`).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `security_id` | uuid FK → securities | |
| `quantity` | numeric | Fractional shares allowed. |
| `cost_basis_minor` | bigint | Total cost basis in minor units (or per-share — pick one, document it). |
| `currency` | char(3) | |
| `purchase_date` | date | Optional. |
| `account` | text | Optional brokerage label. |
| `dedupe_key` | text **unique** | See §6. |
| `source_file` / `imported_at` | text / timestamptz | |

> Decision to lock in T0.2: is `stocks.csv` **per-lot** (one row per purchase) or **per-position**
> (one aggregated row per ticker)? This sets the dedupe key and whether `purchase_date` is required.

### `price_snapshots`
Time series of fetched prices (the cache the worker writes and valuation reads).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `security_id` | uuid FK | |
| `price_minor` | bigint | Latest quote in minor units. |
| `currency` | char(3) | |
| `captured_at` | timestamptz | Powers the "as of" stamp. |
| `source` | text | Provider name (for debugging/fallbacks). |

Index: `(security_id, captured_at desc)` — fast "latest price per security".

### `debts`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `name` | text | |
| `type` | text | `credit_card` \| `loan` \| `mortgage` \| `other`. |
| `balance_minor` | bigint | Current principal outstanding. |
| `currency` | char(3) | |
| `apr` | numeric | Annual percentage rate (e.g. 19.99). |
| `min_payment_minor` | bigint | |
| `due_day` | int | Day of month (1–31). |
| `opened_on` | date | Optional. |

### `debt_payments`
Optional history feeding amortization accuracy.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `debt_id` | uuid FK | |
| `paid_on` | date | |
| `amount_minor` | bigint | |
| `principal_minor` / `interest_minor` | bigint | Split for reporting. |

### `projection_scenarios`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `name` | text | |
| `annual_return_pct` | numeric | e.g. 7.0 |
| `monthly_contribution_minor` | bigint | |
| `horizon_years` | int | |
| `volatility_pct` | numeric | For Monte Carlo (stretch). |
| `extra` | jsonb | Future-proofing for extra knobs. |

### `settings`
Single-row config (one per user if A1 changes).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `base_currency` | char(3) | Default USD. |
| `default_return_pct` | numeric | Projection default. |
| `default_contribution_minor` | bigint | Projection default. |
| `price_refresh_minutes` | int | Worker cadence. |
| `theme` | text | `dark` (default) / `light`. |
| `updated_at` | timestamptz | |

> The market-data **API key** lives in **env vars**, not this table — secrets are never stored in the DB.

---

## 4. CSV contract — `transactions.csv`

**Canonical fields** (header names are mapped via the upload UI, so the owner's real headers don't have
to match exactly):

| Canonical field | Required | Example | Notes |
|---|---|---|---|
| `date` | ✅ | `2026-03-14` | ISO preferred; mapper accepts common formats and normalizes. |
| `description` | ✅ | `WHOLE FOODS #123` | Becomes `raw_description`; cleaned into `description`. |
| `amount` | ✅ | `54.20` or `-54.20` | Parsed to minor units; see sign handling below. |
| `type` | ⬜ | `debit` / `credit` | If absent, inferred from amount sign or a "debit/credit" column. |
| `currency` | ⬜ | `USD` | Defaults to `base_currency`. |
| `account` | ⬜ | `Chase Checking` | Optional grouping. |
| `category` | ⬜ | `Groceries` | If present, used as the initial category (still overridable). |

**Sign handling (decide in T0.2):** either (a) a signed `amount` (negative = spend) or (b) a separate
`type`/`debit`/`credit` column. The mapper supports both and normalizes to *positive magnitude + type*.

Example (illustrative header + rows):

```
date,description,amount,account,category
2026-03-14,WHOLE FOODS #123,-54.20,Chase Checking,Groceries
2026-03-15,ACME PAYROLL,2200.00,Chase Checking,Income
2026-03-16,UBER TRIP,-18.75,Amex,Transport
```

---

## 5. CSV contract — `stocks.csv`

| Canonical field | Required | Example | Notes |
|---|---|---|---|
| `ticker` | ✅ | `AAPL` | Normalized to uppercase; creates a `securities` row if new. |
| `quantity` | ✅ | `12` or `12.5` | Fractional allowed. |
| `cost_basis` | ✅ | `1800.00` | Total or per-share — fix the convention in T0.2 and document. |
| `purchase_date` | ⬜ | `2024-06-01` | Required if `stocks.csv` is per-lot. |
| `account` | ⬜ | `Fidelity` | Optional brokerage label. |
| `currency` | ⬜ | `USD` | Quote currency; defaults to base. |

Example (illustrative):

```
ticker,quantity,cost_basis,purchase_date,account
AAPL,12,1800.00,2024-06-01,Fidelity
VTI,30,7200.00,2023-11-15,Fidelity
MSFT,5,1500.00,2025-02-20,Schwab
```

Live prices are **not** in this file — they come from the market-data provider into `price_snapshots`.

---

## 6. Dedupe strategy (idempotency)

The dedupe key makes re-imports safe. Proposed defaults (finalize in T0.2 once we see real data):

- **Transactions:** `dedupe_key = hash(txn_date, normalized_raw_description, amount_minor, account)`.
  Re-importing the same export updates the existing row (e.g. a later category) instead of inserting.
  - Edge case: true duplicate transactions on the same day (two identical coffees). Mitigation: include
    a per-(day,key) ordinal *or* trust the bank's transaction id if the export provides one (preferred —
    if a unique id column exists, use it as the key).
- **Holdings (per-position):** `dedupe_key = hash(ticker, account)` → re-import overwrites quantity/cost.
- **Holdings (per-lot):** `dedupe_key = hash(ticker, account, purchase_date, quantity, cost_basis_minor)`.

Ingestion always **upserts** on `dedupe_key`. Manual category overrides (`category_locked = true`) are
preserved across upserts.

---

## 7. Derived values (computed, not stored unless cached)

| Value | How it's derived | Where |
|---|---|---|
| Transaction signed effect | `+amount` if `credit`, `−amount` if `debit` | analytics aggregations (T3.8) |
| Holding market value | `quantity × latest price_minor` | valuation (T3.5) |
| Unrealized gain/loss | `market_value − cost_basis` (abs + %) | valuation (T3.5) |
| Net worth | `Σ portfolio value + known balances − Σ debt balance` | analytics (T3.8) |
| Debt payoff date | amortization from balance/APR/min payment | debt engine (T3.6) |
| Projected value | `FV = PV·(1+r)^n + contributions annuity` | projection engine (T3.7) |

Net-worth-over-time may be **snapshotted** (a daily/periodic row) so the chart has history; decide
whether to add a small `net_worth_snapshots` table in T0.3 if historical net worth is wanted from day one.


### Portfolio FX and yearly spending

Portfolio valuation retains each quote's currency and converts position market values into the configured base currency before summing. Cost basis stays stored in its original purchase currency for editing; its reporting equivalent uses the same current FX rates. Gains for foreign-currency costs are therefore a current-rate estimate, not tax-accounting or historical-FX gains. Quotes remain displayed in their trading currency. Daily reference rates come from [Frankfurter v1](https://frankfurter.dev/v1/), are cached for one hour, and show their reference date. Missing/invalid rates or rates over seven days old make valuation unavailable rather than assuming parity. No financial amounts are sent to the FX provider. GBp/GBX quotes are normalized to GBP at ingestion.

Stock CSV `currency` means **purchase-cost currency**, independent of exchange and quote currency; omitted values use Settings' base currency (EUR by default). Existing rows are never re-denominated automatically. Manual position editing includes a purchase-cost currency field.

Spending supports Monthly and Yearly views. `?year=2026` selects January 1 through December 31 for By category, Category breakdown, Top merchants, and the twelve monthly trend buckets. `?month=2026-08` keeps the monthly breakdown and existing trailing trend. Transfers remain excluded and family transactions remain included in Spending, matching the existing scope. Years without spending show an empty breakdown.

### Manually valued assets

Migration `0003_clean_sentinels.sql` adds `assets`: UUID id, name, bigint value_minor (hundredths), ISO currency, numeric(7,3) annual_change_pct, valuation_date, optional notes, created_at and updated_at. These are independent valuations, with no transaction or holding linkage. Update/delete targets an exact UUID; editing a deleted row fails instead of recreating it. Server actions authenticate the session and invalidate Assets and Overview after mutations.

Input limits: name 1–120 characters, value 0–100,000,000,000,000 minor units, annual rate −100 to 1,000% with up to three decimals, valid valuation date on/before today, notes up to 2,000 characters. Database checks also enforce value/rate ranges. The formula is `stored value × (1 + annual rate / 100) ^ (elapsed UTC days / 365.25)`. Negative elapsed time is clamped to zero; −100% means zero after the valuation date. Estimates exceeding safe integer range are rejected. Stored values never accrue in-place.

Summary totals convert native estimates using daily reference FX. Missing FX is explicit; the stored list and editing remain available independently. Net worth is cash + portfolio + estimated assets − debt. Spending/budget calculations and the portfolio projection engine do not consume assets. One-year asset estimates hold FX rates constant. `tests/integration/assets.ts` verifies CRUD persistence and net-worth integration only against a disposable database named `assetstest`.

### Transaction-linked debt ledger

Migration `0004_lying_whizzer.sql` adds `transactions.debt_id` (nullable indexed FK, ON DELETE SET NULL), `debts.opening_paid_minor`, and `debts.payment_tracking_start_date`. It snapshots the old elapsed-installment calculation into opening progress once and inserts the Debt category if missing. No transaction expense is created for this opening progress.

The transaction is the payment record; the legacy `debt_payments` table is not duplicated or populated by this flow. Debt totals are derived in one query: paid = opening progress + linked debit amounts; remaining = total scheduled payments − paid; months remaining = ceil(remaining / monthly payment). Progress uses paid/total, including partial installments. Future time does not add payments. The TAEG principal/interest split remains an estimate of the original schedule, not a lender-specific early-settlement calculation.

Manual debt/transaction edits acquire a transaction-scoped advisory lock for the single-user ledger. A save excludes its own previous amount from the balance check, supports reassignment/unlinking atomically, and rejects overpayment, foreign-currency mismatches, income entries, future dates, and dates before tracking began. A linked expense is locked to category Debt. Direct recategorization rejects linked rows, and rule updates recheck the lock and debt link at write time. CSV conflict updates preserve a linked payment's financial fields and category. Deleting a payment restores the balance; deleting a debt keeps the expense with its Debt category and nulls the link.

Debt editing keeps its start date, total installment count and opening progress; terms cannot lower the total below recorded payments, and currency cannot change after progress/payments exist. Transaction actions authenticate and invalidate Transactions, Debt, Spending and Overview. `tests/integration/debt-payments.ts` exercises the upgrade from schema 0003, idempotent migrations, CRUD, spending integration, re-imports and concurrent payments in a fresh disposable `debttest` database.

### Net-worth objectives

Migration `0005_equal_oracle.sql` adds `net_worth_objectives`: UUID, name, scope (yearly/lifetime), nullable calendar year, positive target in minor units, original currency, nullable completion timestamp and observed net worth, version, and timestamps. Constraints enforce the scope/year pairing, supported target range, and paired completion evidence at or above the target. Creation uses the configured base currency; edits never relabel stored currencies.

Overview supplies its authenticated, server-computed net worth to the objectives service. Completion is observed on Overview evaluation, not continuously in a worker. Current-year and lifetime goals can complete; future goals preview current progress, while expired goals show no inferred historical progress. FX converts the snapshot into each goal's currency. Failed valuations never mark goals complete. Completion persists independently of current prices and is written only once with a version guard against concurrent target changes. Editing uses row locking; completed scope/year/target are immutable, while name and deletion remain available. No objective changes actual balances.

`tests/objectives.test.ts` covers thresholds, UTC year boundaries, negative/missing valuations and validation. `tests/integration/objectives.ts` requires a disposable `objectivestest` database and verifies persistence, real Overview integration, concurrent completion, edit locks, currency changes, FX failure and deletion.


### Goal types and debt progress

Migration `0006_robust_human_torch.sql` extends objectives with `metric` (netWorth/portfolio/cash/debt, default netWorth) and nullable `starting_value_minor`. Existing rows and completion evidence are preserved. The legacy `completed_net_worth_minor` column now holds the observed balance of the selected metric; DTOs expose it as `completedValueMinor`. Current values come from the corresponding Overview field, converted into the saved goal currency.

Growth goals require positive targets and complete at >= target. Debt targets allow zero and complete at <= target, rejecting negative balances. Debt progress is `(starting - current) / (starting - target)`, clamped to 0–100%; the remaining amount is max(0, current - target). The baseline is captured on the first eligible Overview observation, guarded by version and null checks. Future yearly goals wait until their year to capture a baseline. Editing target/type/year/scope resets the baseline, while renaming preserves it. Completed types and targets remain immutable. Database checks enforce direction-aware completion evidence. Authentication and observed-completion timing are unchanged.

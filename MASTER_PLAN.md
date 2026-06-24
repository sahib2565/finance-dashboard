# Personal Finance Dashboard — Master Plan

> A self-hostable, single-user personal finance command center: spending analytics, a
> near‑realtime investment portfolio, debt tracking, and net‑worth projections — built from
> two CSV files you control, styled after the premium, minimal feel of Umbrel Pro.

**Status:** Planning (v0 — no code yet)
**Author:** Planning pass, 2026-06-23
**Owner:** @sahibsingh

---

## 0. How to read this plan

This is the **entry document**. It defines the vision, architecture, stack, phases, and the
rules everyone (human or agent) operates by. Four companion documents go deeper:

| Document | Purpose |
|---|---|
| [docs/AGENT_TEAM.md](docs/AGENT_TEAM.md) | The agent roster, what each owns, and exactly how they coordinate, hand off, and review. |
| [docs/TASK_BOARD.md](docs/TASK_BOARD.md) | Every task, by phase, with owner, dependencies, deliverables, and acceptance criteria. |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md) | Database schema, the two CSV contracts, money representation, and dedupe strategy. |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | The Umbrel-inspired visual language: tokens, components, motion. |

**Golden rule for this repo:** the documents above are *contracts*. Code conforms to the
docs; when reality forces a change, the doc is updated **in the same pull request** as the code.

---

## 1. Vision & success criteria

### What we are building
A single, beautiful dashboard the owner runs for themselves that answers four questions at a glance:

1. **Where is my money going?** — spending broken down by category, over time, with trends and top merchants.
2. **What is my portfolio worth right now?** — holdings valued against near‑realtime market prices.
3. **How much do I owe, and when am I free of it?** — debt balances, interest, and payoff timelines.
4. **Where am I headed?** — projected future value of the portfolio / net worth under adjustable assumptions.

All input data comes from **two CSV files the owner uploads**: `transactions.csv` and `stocks.csv`
(formats defined in [docs/DATA_MODEL.md](docs/DATA_MODEL.md)). Live market prices are the only data
fetched from the outside world.

### Definition of "done" for v1.0 (the demo that proves it works)
- [ ] Owner uploads `transactions.csv` and `stocks.csv` → the dashboard populates with no manual SQL.
- [ ] **Overview** shows net worth, this month's spend, portfolio value, and total debt, with trend sparklines.
- [ ] **Spending** shows spend-by-category, a monthly trend, and the ability to re-categorize a transaction.
- [ ] **Portfolio** shows each holding's live value, gain/loss, and allocation; a "Refresh prices" action updates values with an "as of" timestamp.
- [ ] **Debt** shows each debt's balance, interest, and a projected payoff date.
- [ ] **Projections** lets the owner drag assumptions (return %, monthly contribution, years) and see the projected curve update.
- [ ] The whole thing starts with `docker compose up` against a free Postgres, and the repo is on GitHub with green CI.

### Explicitly out of scope for v1.0 (candidates for later)
Bank/brokerage API sync (Plaid etc.), multi-user/households, mobile native apps, tax reporting,
budgeting envelopes, bill reminders, crypto exchange sync, ML-based auto-categorization. We keep v1 lean.

---

## 2. Guiding principles

1. **Contract-first.** DB schema, CSV formats, and API shapes are agreed and written down *before*
   parallel work begins. This is what lets multiple agents build at once without colliding.
2. **Server-first.** Next.js App Router with Server Components and Server Actions; ship minimal client JS.
3. **Money is never a float.** All amounts are stored as **integer minor units** (e.g. cents) and
   computed with a decimal library. Currency math correctness is a hard requirement, covered by unit tests.
4. **Idempotent ingestion.** Re-uploading the same CSV must not create duplicates (see dedupe keys in DATA_MODEL).
5. **Type-safe end to end.** TypeScript strict, a typed ORM, and Zod validation at every boundary
   (env vars, CSV rows, API inputs). A single shared schema/types module is the source of truth.
6. **Your data stays yours.** No third-party analytics, no telemetry; financial data lives only in
   the owner's own Postgres. The only outbound calls are to the market-data provider for prices.
7. **Self-hostable by default.** Everything runs from `docker compose`; cloud (Vercel + Neon) is a
   supported convenience, not a requirement.
8. **MVP, then polish.** Ship the four core questions first; enhancements (Monte Carlo, payoff
   strategies, etc.) are layered on once the spine works.

---

## 3. Assumptions & open decisions

These are sensible defaults chosen so work can start now. Each is cheap to change early — flag any you disagree with.

| # | Decision | Default chosen | Why / how it would pivot |
|---|---|---|---|
| A1 | Users | **Single user, personal** | Simplest. Auth is a single-credential gate (Auth.js Credentials). Multi-user would add a `users` table FK across data and row-level scoping. |
| A2 | "Realtime" portfolio | **Near-realtime: on-demand refresh + scheduled polling** (e.g. every 15 min during market hours) | Free APIs don't offer free tick streaming. We cache prices and show an "as of HH:MM" stamp. True streaming (websockets) is a later upgrade. |
| A3 | Deployment | **Docker-first self-host, Vercel-compatible** | Matches the Umbrel self-hosting ethos. Code avoids Vercel-only APIs so it runs in a plain container *and* on Vercel. |
| A4 | Backend shape | **Full-stack Next.js (Route Handlers + Server Actions) + one small cron worker** for price refresh | Cohesive, one language, nothing extra to host. The worker is the only separate process, and only because scheduled jobs need it when self-hosting. |
| A5 | Database host | **Neon (free tier) for cloud; Postgres container for self-host** | Both are plain Postgres, so one schema serves both. Supabase is the documented alternative. |
| A6 | Market-data provider | **Finnhub or Twelve Data (free tier, API key) with a `yahoo-finance2` no-key fallback** | Free, generous-enough quotas for a personal portfolio. Provider sits behind one interface so it's swappable. |
| A7 | Base currency | **USD, configurable in Settings** | Multi-currency transactions are normalized to base currency; FX handling beyond a single base is a later enhancement. |
| A8 | Asset classes | **Equities/ETFs (tickers) for v1** | Crypto/funds/bonds can reuse the same `securities`/`holdings` model later via `asset_type`. |

If you want to change A1, A2, or A3, tell me before Phase 1 — they ripple the most. The rest are low-cost to revisit.

---

## 4. Technology stack

| Layer | Choice | Rationale |
|---|---|---|
| Language | **TypeScript** (strict) | One language across UI, server, and worker; end-to-end types. |
| Framework | **Next.js (App Router)** | Required; full-stack with RSC + Server Actions removes a separate API tier. |
| UI kit | **shadcn/ui + Tailwind CSS + Radix** | Required; owned, themeable components — ideal for matching the Umbrel look. |
| Charts | **Recharts via shadcn charts** (alt: Tremor) | First-class shadcn integration; themeable to our tokens. |
| Backend | **Next.js Route Handlers + Server Actions** | "Most appropriate" for this scope: cohesive, no extra service to deploy. |
| Scheduled jobs | **Small Node cron worker** (self-host) / **Vercel Cron** (cloud) | Refreshes prices on a schedule; the one process that must run outside a request. |
| Database | **PostgreSQL** — Neon (cloud free tier) / Postgres container (self-host) | Required free Postgres; relational fit for transactions/holdings/debts. |
| ORM + migrations | **Drizzle ORM + drizzle-kit** (alt: Prisma) | Typed, SQL-first, lightweight, great DX with serverless Postgres. |
| Validation | **Zod** | One schema language for env, CSV rows, and API I/O; infers TS types. |
| CSV parsing | **PapaParse** (client preview) + **csv-parse** (server commit) | Robust parsing; client preview, authoritative server-side ingest. |
| Money | **dinero.js** or **decimal.js**; amounts stored as integer minor units | No float drift in financial math. |
| Auth | **Auth.js (NextAuth) — Credentials** (single user) | Minimal, self-host friendly; no external IdP needed. |
| Client data | **RSC by default + TanStack Query** for interactive islands | Fetch on the server; use Query only where the UI is interactive (e.g. projections). |
| Testing | **Vitest** (unit), **Testing Library** (components), **Playwright** (E2E) | Fast unit loop + one real end-to-end happy path. |
| Quality | **ESLint + Prettier + tsc --noEmit** | Enforced in CI. |
| Container | **Docker (multi-stage) + docker-compose** (app + db + worker) | Required Dockerfile; one command to run the whole stack. |
| CI/CD | **GitHub Actions** | Lint, typecheck, test, build, and Docker build on every PR. |
| Package mgr / runtime | **pnpm**, **Node 20+** (Node 24 verified locally) | Fast, disk-efficient; modern runtime. |

> Why not a separate backend (NestJS/FastAPI)? For a single-user dashboard, a second service doubles
> the hosting/ops surface for no benefit. Next.js server features cover ingestion, calculations, and
> APIs; the only thing they can't do is run on a timer, which the small cron worker handles.

---

## 5. System architecture

```mermaid
flowchart TB
    subgraph Client["Browser"]
        UI["Next.js UI (RSC + shadcn/ui)\nDashboard · Spending · Portfolio · Debt · Projections"]
        UP["CSV Upload + column mapping"]
    end

    subgraph App["Next.js Server (container or Vercel)"]
        SA["Server Actions / Route Handlers"]
        ING["CSV ingestion pipeline\n(parse → Zod validate → idempotent upsert)"]
        CAT["Categorization engine (rules + overrides)"]
        VAL["Portfolio valuation"]
        DEBT["Debt / amortization engine"]
        PROJ["Projection engine"]
        AGG["Analytics aggregations"]
        AUTH["Auth.js (single user)"]
    end

    subgraph Worker["Cron Worker"]
        CRON["Scheduled price refresh"]
    end

    subgraph Data["PostgreSQL (Neon / container)"]
        DB[("transactions · categories · rules\nsecurities · holdings · price_snapshots\ndebts · payments · scenarios · settings")]
    end

    EXT["Market Data API\n(Finnhub / Twelve Data / yahoo fallback)"]

    UP -->|upload| SA
    UI --> SA
    SA --> ING --> DB
    SA --> CAT --> DB
    SA --> AGG --> DB
    SA --> VAL --> DB
    SA --> DEBT --> DB
    SA --> PROJ --> DB
    AUTH --- SA
    CRON -->|fetch quotes| EXT
    CRON -->|write prices| DB
    VAL -->|read latest prices| DB
    UI -->|"as of" timestamp| Client
```

**Read path:** pages are Server Components that read aggregated data straight from Postgres — fast,
no client waterfalls. **Write path:** uploads and edits go through Server Actions → validated →
persisted. **Prices:** the worker polls the market API on a schedule and writes `price_snapshots`;
valuation always reads the latest cached price, and the UI shows when it was captured. An on-demand
"Refresh prices" button triggers the same fetch path immediately.

---

## 6. Feature specifications

Each feature is specified in full (inputs, logic, UI, acceptance) and broken into tasks in
[docs/TASK_BOARD.md](docs/TASK_BOARD.md). Summary here:

### 6.1 CSV import & column mapping
Upload `transactions.csv` / `stocks.csv`; client previews and lets the owner map columns to canonical
fields; server re-validates with Zod and performs an **idempotent** upsert (dedupe key per row).
Shows a result summary (added / updated / skipped / errored with row numbers).

### 6.2 Spending analytics
Spend by category (donut + ranked list), spend trend over time (area/line), top merchants,
month-over-month comparison, and filters (date range, category, account). Drill from a category to its transactions.

### 6.3 Categorization engine
Rule-based: ordered rules match merchant/description substrings (and optional amount sign) → category.
Defaults seeded; owner can add rules and **manually override** any transaction's category (override
sticks and is never clobbered by re-import).

### 6.4 Portfolio
Holdings table (ticker, qty, cost basis, current price, market value, unrealized gain/loss, %),
total value with day change, allocation donut by holding/asset class, and a value-over-time view.
Prices are near-realtime via the worker + manual refresh.

### 6.5 Debt tracking
Each debt: name, type, balance, APR, minimum payment, due date. Computes monthly interest, an
amortization schedule, projected payoff date, and total interest remaining. (Stretch: snowball vs
avalanche comparison.) Debt feeds net worth as a negative.

### 6.6 Projections
Projects portfolio/net-worth forward from current value using expected annual return + recurring
contribution + horizon. Deterministic compound-growth curve in v1; **stretch:** Monte Carlo fan chart
(p10/p50/p90) using a volatility input. Interactive controls update the chart live; scenarios can be saved.

### 6.7 Net worth (overview)
`net worth = cash/known balances + portfolio market value − total debt`. The Overview page is the
landing surface: KPI stat cards with sparklines + a net-worth-over-time chart + recent activity.

### 6.8 Settings
Base currency, expected-return/contribution defaults, market-data API key, price-refresh interval,
theme, and data management (re-import, wipe). Secrets are env-backed, never committed.

---

## 7. Data model & CSV contracts (summary)

Full schema, column-by-column CSV specs, money representation, and dedupe keys are in
[docs/DATA_MODEL.md](docs/DATA_MODEL.md). Core tables:

`transactions`, `categories`, `categorization_rules`, `securities`, `holdings`, `price_snapshots`,
`debts`, `debt_payments`, `projection_scenarios`, `settings` (and `users` only if A1 changes).

The two ingestion contracts:
- **`transactions.csv`** — at minimum: date, description, amount (+ optional account, category, type).
- **`stocks.csv`** — at minimum: ticker, quantity, cost basis (+ optional purchase date, account).

---

## 8. Design direction (summary)

Full tokens and component specs in [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md). In short: a
**dark-first "command center"** that borrows Umbrel's premium-minimal language — matte near-black
surfaces, generous whitespace, **bold display typography with quiet body text**, refined hairline
borders, subtle depth (soft shadow + faint glass blur on elevated cards), restrained color with a
**warm walnut accent**, and green/red reserved strictly for financial positive/negative. Numbers use
**tabular figures**. Motion is smooth and quick (150–250ms ease-out), never flashy.

> Note: we recreate the *aesthetic*, not Umbrel's assets — original copy, icons, and imagery only; no
> logos, screenshots, or trademarked content copied from their site.

---

## 9. Phases & milestones

```mermaid
gantt
    title Build phases (relative, not calendar-bound)
    dateFormat X
    axisFormat %s
    section Foundations
    P0 Contracts & design tokens      :p0, 0, 2
    section Infra
    P1 Repo · scaffold · Docker · CI  :p1, 2, 3
    section Data
    P2 Schema · migrations · seed     :p2, 5, 2
    section Backend
    P3 Ingestion · engines · APIs     :p3, 7, 5
    section Frontend
    P4 App shell · theme · primitives :p4, 7, 4
    P5 Feature pages                  :p5, 11, 4
    P6 Charts & viz                   :p6, 11, 3
    section Hardening
    P7 QA · security · perf           :p7, 15, 3
    P8 Docs · deploy · release        :p8, 18, 2
```

| Phase | Goal | Exit criteria (gate to next phase) |
|---|---|---|
| **P0 — Foundations & contracts** | Agree the contracts everything depends on | DATA_MODEL, API contract, CSV specs, and design tokens are written and approved; market-data provider chosen. |
| **P1 — Infrastructure** | A running, empty, deployable skeleton | `pnpm dev` runs; shadcn installed; Dockerfile + compose bring up app+db; GitHub repo with green CI; env validated. |
| **P2 — Data layer** | Schema is real | Migrations apply cleanly; categories + default rules seeded; shared types/zod module published. |
| **P3 — Backend core** | The brains work, headless | Ingestion is idempotent; valuation, debt, projection, and analytics return correct results (unit-tested); APIs/actions exist for every page. |
| **P4 — Frontend shell & design** | The skin exists | App shell + nav + theme match tokens; reusable primitives (stat card, table, empty/skeleton states) ready; upload UI works. |
| **P5 — Feature pages** | The four questions are answered in UI | Overview, Spending, Portfolio, Debt, Projections, Transactions pages wired to real data. |
| **P6 — Charts & viz** | Data is legible | All charts themed and reading live data (runs alongside P5). |
| **P7 — Quality & hardening** | It's trustworthy | Unit/integration/E2E green; a11y + responsive pass; security review clean; perf acceptable. |
| **P8 — Release & docs** | Anyone can run it | README + setup + deploy guide; sample CSV fixtures; v1.0 tagged. |

Critical path: **P0 → P1 → P2 → P3 → P5**. P4/P6 parallelize against P3 once contracts (P0) exist.

---

## 10. The agent team (summary)

Full roster, ownership boundaries, RACI, and the operating protocol are in
[docs/AGENT_TEAM.md](docs/AGENT_TEAM.md). The team:

| Agent | One-line mission |
|---|---|
| **Orchestrator (Tech Lead)** | Decompose, assign, sequence, integrate, and guard the contracts. |
| **Design System Agent** | Turn the Umbrel feel into tokens + themed shadcn primitives. |
| **DevOps / Platform Agent** | Repo, scaffold, Docker, CI, env, deploy. |
| **Data / DB Agent** | Schema, migrations, seeds, shared types. |
| **Backend / API Agent** | Ingestion, categorization, valuation, debt, projections, analytics, APIs, auth. |
| **Frontend / UI Agent** | App shell, pages, forms, wiring to data. |
| **Data-Viz / Charts Agent** | Themed, correct charts for every metric. |
| **QA / Test Agent** | Unit, integration, and E2E coverage; quality gates. |
| **Security & Review Agent** | Code review + security review on every PR. |
| **Docs Agent** | README, setup, architecture, deploy, sample data. |

**How they act (in one paragraph):** the Orchestrator owns the [TASK_BOARD](docs/TASK_BOARD.md).
Work flows contract-first — nothing parallel starts until P0 contracts are signed off. Each agent owns
a clear slice of the filesystem (no two agents edit the same area), works on a feature branch, and
opens a PR that maps changes to acceptance criteria. Every PR passes the **Security & Review** read and
the **QA** gate before the Orchestrator merges. Cross-agent dependencies are mediated by the written
contracts, never by reaching into another agent's code.

---

## 11. Risks & mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Free market-data API rate limits / downtime | High | Med | Cache aggressively, batch symbols, refresh on a schedule (not per request), and keep a no-key fallback provider behind one interface. |
| Floating-point money errors | Med | High | Integer minor units + decimal lib; dedicated unit tests on every money path. |
| Messy / inconsistent CSV formats | High | Med | Column-mapping UI + strict Zod validation + a row-level error report; never silently drop rows. |
| Re-import duplicates data | Med | High | Deterministic dedupe key per row; upsert, not insert (see DATA_MODEL). |
| "Realtime" expectation mismatch | Med | Low | Set a clear refresh interval, expose manual refresh, and always show an "as of" timestamp. |
| Neon free-tier cold starts / connection caps | Med | Med | Use the serverless/pooled driver; or self-host Postgres via compose to sidestep entirely. |
| Multi-agent file collisions | Med | Med | Strict ownership boundaries + contract-first + small PRs + the Orchestrator as sole merger. |
| Security of financial data | Low | High | Auth gate, env-only secrets, no PII in logs, HTTPS in deploy guide, dependency audit in CI. |
| Scope creep | High | Med | v1.0 "done" list (§1) is fixed; everything else is explicitly deferred (§1 out-of-scope). |

---

## 12. Global Definition of Done

A task/PR is **Done** only when **all** hold:

- [ ] Meets the task's acceptance criteria in [TASK_BOARD](docs/TASK_BOARD.md).
- [ ] `pnpm lint`, `pnpm typecheck`, and `pnpm test` pass locally and in CI.
- [ ] Any new logic (especially money/calculation) has tests.
- [ ] Inputs validated with Zod at the boundary; errors handled, not swallowed.
- [ ] UI matches design tokens, is responsive, and is keyboard-accessible.
- [ ] No secrets committed; `.env.example` updated if config changed.
- [ ] Relevant docs/contracts updated in the **same PR**.
- [ ] Reviewed by the Security & Review agent and passed the QA gate.

---

## 13. Immediate next steps

1. **Confirm assumptions** in §3 (especially A1 users, A2 realtime, A3 deploy).
2. **Provide a sample of each CSV** (even 5–10 anonymized rows) so the Data Agent can lock the
   [CSV contracts](docs/DATA_MODEL.md) to your actual exports.
3. Approve P0 → the Orchestrator kicks off [TASK_BOARD](docs/TASK_BOARD.md) Phase 0.

> Nothing in this plan is code — it is the blueprint. Implementation begins only after P0 contracts are approved.

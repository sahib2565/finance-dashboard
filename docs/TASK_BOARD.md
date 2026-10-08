# Task Board — Detailed Work Breakdown

> Every task to build the dashboard, grouped by phase. Each task has an **owner** (see
> [AGENT_TEAM.md](AGENT_TEAM.md)), **dependencies**, **deliverables**, and **acceptance criteria**.
> Companion to [../MASTER_PLAN.md](../MASTER_PLAN.md).

**Legend** — Owner codes: `ORCH` Orchestrator · `DSGN` Design System · `DEVO` DevOps · `DATA` Data/DB ·
`BACK` Backend · `FE` Frontend · `VIZ` Data-Viz · `QA` QA/Test · `SEC` Security/Review · `DOCS` Docs.
Effort: `S` ≤ half-day · `M` ~1–2 days · `L` ~3–5 days (rough, relative).

Status keys (fill in as you go): ☐ To do · ◐ In progress · ⊚ In review · ☑ Done.

---

## ▶ Execution status (updated 2026-06-23)

Build has started. Foundation + infrastructure + data layer are complete; backend and design are
being built in parallel by subagents; frontend pages come next.

| Phase | Status | Notes |
|---|---|---|
| P0 Foundations & contracts | ☑ Done | Contracts authored as the docs in this repo. |
| P1 Infrastructure | ☑ Done | Next.js 16 + TS + Tailwind v4 scaffold, shadcn (18 components), env validation, multi-stage Dockerfile, docker-compose (db+migrate+app+worker), GitHub Actions CI. |
| P2 Data layer | ☑ Done | Drizzle schema (10 tables) + generated migration, shared Zod types + DTO contract, frozen server-action stubs, idempotent seed. |
| P3 Backend engines + APIs | ☑ Done | Ingestion (idempotent), categorization, valuation, debt, projection, analytics, market client (yahoo/finnhub/twelvedata) + cron worker. 82 unit tests pass; typecheck clean. |
| P4 Design system + app shell | ☑ Done | Umbrel dark tokens, app shell (sidebar/topbar/page-header), primitives (StatCard/DeltaBadge/SectionCard), chart theme, empty/loading/error states. |
| P5/P6 Feature pages + charts | ☑ Done | All 8 pages + 5 charts wired to actions; renders cleanly (verified in-browser). |
| P7 Quality & hardening | ☑ Done | typecheck + lint + 82 tests + production build all green; runtime verified (empty-DB resilient, no console errors). |
| P8 Release & docs | ☑ Done | README + deploy guide + sample CSVs. |

**Open follow-ups (not blocking v1 skeleton):** FX conversion in valuation (EUR base vs USD/GBP holdings); single-user auth gate (env exists, not wired).

---

## Phase 0 — Foundations & Contracts
*Goal: freeze the contracts everything depends on. Nothing parallel starts until these are approved.*

### T0.1 — Confirm requirements & assumptions
- **Owner:** ORCH · **Effort:** S · **Depends on:** —
- **Deliverable:** Sign-off on MASTER_PLAN §3 assumptions (A1–A8); record any overrides.
- **Acceptance:** Each of A1 (users), A2 (realtime), A3 (deploy) explicitly confirmed or changed in writing.

### T0.2 — Lock the CSV contracts
- **Owner:** DATA (with BACK) · **Effort:** M · **Depends on:** real CSV samples from owner
- **Deliverable:** Final column specs for `transactions.csv` and `stocks.csv` in [DATA_MODEL.md](DATA_MODEL.md),
  matched to the owner's actual exports; canonical field mapping + required/optional + formats + examples.
- **Acceptance:** Owner's real (anonymized) sample rows validate against the documented schema; every
  column has a type, required/optional flag, and dedupe role noted.

### T0.3 — Design the database schema & ER diagram
- **Owner:** DATA · **Effort:** M · **Depends on:** T0.2
- **Deliverable:** Full table specs + ER diagram in [DATA_MODEL.md](DATA_MODEL.md) (transactions,
  categories, rules, securities, holdings, price_snapshots, debts, debt_payments, scenarios, settings).
- **Acceptance:** Every feature in MASTER_PLAN §6 is satisfiable by the schema; money fields are integer
  minor units; dedupe keys defined; relationships and indexes noted.

### T0.4 — Define the API / Server Action contract
- **Owner:** BACK (with FE) · **Effort:** M · **Depends on:** T0.3
- **Deliverable:** A written contract listing every action/endpoint the UI needs: name, inputs (Zod),
  outputs (typed shape), and errors — for ingestion, analytics, portfolio, debt, projections, settings.
- **Acceptance:** Each page in MASTER_PLAN §6 maps to ≥1 contract entry; FE can build against it with mocks.

### T0.5 — Establish design tokens & Umbrel style guide
- **Owner:** DSGN · **Effort:** M · **Depends on:** —
- **Deliverable:** [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) tokens (color/type/space/radius/shadow/motion),
  component styling rules, and the chart-theme spec.
- **Acceptance:** Tokens cover dark theme + positive/negative + chart palette; a primitive inventory is listed.

### T0.6 — Choose & document the market-data provider
- **Owner:** BACK · **Effort:** S · **Depends on:** —
- **Deliverable:** Decision (Finnhub / Twelve Data + `yahoo-finance2` fallback) with quota notes, the
  symbols/fields used, refresh cadence, and the provider-interface shape (so it's swappable).
- **Acceptance:** Free-tier quota confirmed sufficient for the owner's holdings count + chosen refresh interval.

**Phase 0 exit gate:** T0.2–T0.5 approved by ORCH; provider chosen. → unlocks P1 and parallel design work.

---

## Phase 1 — Infrastructure
*Goal: a running, empty, deployable skeleton with green CI.*

### T1.1 — Repo, pnpm, Next.js + TypeScript scaffold
- **Owner:** DEVO · **Effort:** M · **Depends on:** T0.1
- **Deliverable:** Next.js (App Router) + TS strict project, pnpm workspace, base folder structure
  matching the ownership map in [AGENT_TEAM.md §4](AGENT_TEAM.md).
- **Acceptance:** `pnpm install && pnpm dev` serves a placeholder page; TS strict on; folder skeleton exists.

### T1.2 — Tailwind + shadcn/ui initialization
- **Owner:** DEVO (with DSGN) · **Effort:** S · **Depends on:** T1.1, T0.5
- **Deliverable:** Tailwind configured with the design tokens; shadcn/ui initialized; base CSS variables wired.
- **Acceptance:** A sample shadcn Button renders with the dark theme tokens applied.

### T1.3 — Lint, format, strict TS config
- **Owner:** DEVO · **Effort:** S · **Depends on:** T1.1
- **Deliverable:** ESLint + Prettier + `tsconfig` strict; `pnpm lint`, `pnpm typecheck`, `pnpm format` scripts.
- **Acceptance:** All three scripts pass on the scaffold.

### T1.4 — Env management + validation
- **Owner:** DEVO (with BACK) · **Effort:** S · **Depends on:** T1.1
- **Deliverable:** `.env.example`, a Zod-validated env module (DB URL, market API key, auth secret, refresh interval).
- **Acceptance:** App refuses to boot with a clear error if a required env var is missing/invalid; no secrets committed.

### T1.5 — Dockerfile + docker-compose
- **Owner:** DEVO · **Effort:** M · **Depends on:** T1.1
- **Deliverable:** Multi-stage `Dockerfile` (small runtime image) + `docker-compose.yml` for **app + postgres + worker**.
- **Acceptance:** `docker compose up` builds and serves the app against the Postgres container; worker container starts.

### T1.6 — GitHub repo + Actions CI
- **Owner:** DEVO · **Effort:** M · **Depends on:** T1.3
- **Deliverable:** GitHub repo, branch protection on `main`, CI workflow: install → lint → typecheck → test → build → docker build.
- **Acceptance:** CI is green on an empty PR; merge to `main` blocked unless CI + reviews pass.

### T1.7 — Provision free Postgres
- **Owner:** DEVO (with DATA) · **Effort:** S · **Depends on:** T1.4
- **Deliverable:** Neon (cloud) project + connection string in env, and the compose Postgres for local; pooled/serverless driver configured.
- **Acceptance:** App connects to both targets via the same `DATABASE_URL` config; a trivial query succeeds.

**Phase 1 exit gate:** local + Docker run; CI green; DB reachable. → unlocks P2.

---

## Phase 2 — Data Layer
*Goal: the schema is real and the shared type layer exists.*

### T2.1 — ORM setup (Drizzle + drizzle-kit)
- **Owner:** DATA · **Effort:** S · **Depends on:** T1.7
- **Deliverable:** Drizzle config, client, and migration tooling wired to `DATABASE_URL`.
- **Acceptance:** `pnpm db:generate` and `pnpm db:migrate` run against local + Neon.

### T2.2 — Implement schema & migrations
- **Owner:** DATA · **Effort:** L · **Depends on:** T2.1, T0.3
- **Deliverable:** All tables from [DATA_MODEL.md](DATA_MODEL.md) as Drizzle schema + generated migrations + indexes.
- **Acceptance:** Migrations apply cleanly to an empty DB; schema matches DATA_MODEL exactly; rollback path documented.

### T2.3 — Seed categories & default rules
- **Owner:** DATA · **Effort:** S · **Depends on:** T2.2
- **Deliverable:** Idempotent seed: default category tree (e.g. Groceries, Dining, Transport, Housing,
  Utilities, Income, …) + starter categorization rules.
- **Acceptance:** Running seed twice yields the same state (no duplicates); categories + rules present.

### T2.4 — Shared types / Zod module
- **Owner:** DATA (with BACK) · **Effort:** M · **Depends on:** T2.2, T0.2, T0.4
- **Deliverable:** `lib/schema` exporting canonical TS types + Zod validators for CSV rows and API I/O,
  imported by Backend and Frontend.
- **Acceptance:** Types compile, are importable from both server and client, and match the API contract.

**Phase 2 exit gate:** migrate + seed idempotent; shared types importable. → unlocks P3 and P4 data wiring.

---

## Phase 3 — Backend Core (engines & APIs)
*Goal: all logic works headlessly and is exposed via the API contract. Each engine is a pure, tested function set.*

### T3.1 — Transactions ingestion (idempotent)
- **Owner:** BACK · **Effort:** L · **Depends on:** T2.4
- **Deliverable:** Pipeline: parse → Zod validate → normalize (money→minor units, date, sign) → dedupe → upsert; returns a row-level result report.
- **Acceptance:** Re-uploading the same file adds 0 duplicates; invalid rows are reported with row numbers, not silently dropped; covered by integration tests.

### T3.2 — Holdings ingestion
- **Owner:** BACK · **Effort:** M · **Depends on:** T2.4
- **Deliverable:** Same pipeline for `stocks.csv` → `securities` + `holdings`; auto-creates `securities` rows for new tickers.
- **Acceptance:** Holdings upsert idempotently; unknown tickers flagged for the valuation step; tested.

### T3.3 — Categorization engine
- **Owner:** BACK · **Effort:** M · **Depends on:** T3.1, T2.3
- **Deliverable:** Ordered rule matcher (substring + optional amount sign) → category; manual override that
  is preserved across re-imports; API to add/edit rules and to recategorize a transaction.
- **Acceptance:** A new rule recategorizes matching uncategorized txns; manual overrides survive re-import; unit-tested.

### T3.4 — Market-data client + price worker
- **Owner:** BACK · **Effort:** L · **Depends on:** T0.6, T2.2
- **Deliverable:** Provider interface + concrete client (with fallback), a caching read path, and a cron
  **worker** that refreshes `price_snapshots` on the configured interval; plus an on-demand refresh action.
- **Acceptance:** Worker writes fresh snapshots on schedule; valuation reads latest; rate-limit/backoff handled; "as of" timestamp exposed.

### T3.5 — Portfolio valuation service
- **Owner:** BACK · **Effort:** M · **Depends on:** T3.2, T3.4
- **Deliverable:** Pure functions: market value, unrealized gain/loss (abs + %), day change, allocation, total value — from holdings × latest prices.
- **Acceptance:** Known inputs produce known outputs in unit tests; handles missing price gracefully (stale flag).

### T3.6 — Debt engine
- **Owner:** BACK · **Effort:** M · **Depends on:** T2.2
- **Deliverable:** Monthly interest, amortization schedule, projected payoff date, total remaining interest;
  (stretch) snowball vs avalanche comparison across multiple debts.
- **Acceptance:** Amortization matches a hand-computed reference case to the cent; payoff date correct; unit-tested.

### T3.7 — Projection engine
- **Owner:** BACK · **Effort:** M · **Depends on:** T3.5
- **Deliverable:** Deterministic compound-growth projection from current value + annual return + recurring
  contribution + horizon; (stretch) Monte Carlo returning p10/p50/p90 paths from a volatility input; scenario save/load.
- **Acceptance:** Deterministic case matches the future-value formula; Monte Carlo percentiles are stable across seeds; tested.

### T3.8 — Analytics aggregations
- **Owner:** BACK · **Effort:** M · **Depends on:** T3.1, T3.3
- **Deliverable:** Queries/functions for spend-by-category, spend trend over time, top merchants,
  month-over-month, and net-worth-over-time (portfolio + balances − debt).
- **Acceptance:** Aggregations match fixture data sums exactly; date-range + category filters work; tested.

### T3.9 — APIs / Server Actions for every page
- **Owner:** BACK (with FE) · **Effort:** M · **Depends on:** T3.1–T3.8
- **Deliverable:** Every entry in the T0.4 API contract implemented as a Route Handler or Server Action, Zod-validated, typed.
- **Acceptance:** Each page's data needs are served; contract honored exactly; authz enforced on mutations.

### T3.10 — Auth (single user)
- **Owner:** BACK (with DEVO) · **Effort:** M · **Depends on:** T1.4
- **Deliverable:** Auth.js Credentials, a single-user login, route/action protection, session handling.
- **Acceptance:** Unauthenticated users are redirected to login; all mutations require a session; secret is env-backed.

**Phase 3 exit gate:** every engine unit-tested; every page has a working endpoint/action; ingestion idempotent. → unlocks P5.

---

## Phase 4 — Frontend Shell & Design
*Goal: the skin and primitives exist; the upload flow works. Runs in parallel with P3 using mocks.*

### T4.1 — App shell (nav, layout, theme provider)
- **Owner:** FE (with DSGN) · **Effort:** M · **Depends on:** T1.2, T0.5
- **Deliverable:** Sidebar nav + top bar + responsive layout + dark theme provider; routes for all pages (empty).
- **Acceptance:** Navigation works across all sections; layout responsive; matches design tokens.

### T4.2 — Themed shadcn primitives
- **Owner:** DSGN · **Effort:** L · **Depends on:** T1.2
- **Deliverable:** Button, Card, **StatCard**, Table, Badge, Tabs, Dialog, Tooltip, Skeleton, EmptyState — all themed; a demo gallery page.
- **Acceptance:** Gallery renders every primitive matching [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md); a11y roles correct.

### T4.3 — Shared UI states (loading/empty/error)
- **Owner:** FE (with DSGN) · **Effort:** S · **Depends on:** T4.2
- **Deliverable:** Reusable skeletons, empty states, and error boundaries for pages and cards.
- **Acceptance:** Each is used by at least one page; consistent across the app.

### T4.4 — CSV upload + column-mapping UI
- **Owner:** FE · **Effort:** L · **Depends on:** T4.2, T2.4 (and T3.1/T3.2 to fully commit)
- **Deliverable:** Drag-drop upload, client preview (PapaParse), column→canonical-field mapping, validation
  preview, then commit via the ingestion action; result summary (added/updated/skipped/errors).
- **Acceptance:** Owner can map and import both CSVs end-to-end; invalid rows shown clearly; idempotent commit.

### T4.5 — Settings page
- **Owner:** FE · **Effort:** M · **Depends on:** T4.2, T3.9
- **Deliverable:** Forms for base currency, projection defaults, refresh interval, API key entry, theme, and data management (re-import/wipe).
- **Acceptance:** Settings persist and take effect (e.g. changing currency/format updates displays); secrets handled via env, not stored in plaintext where avoidable.

**Phase 4 exit gate:** shell + primitives + upload working; pages routable. → feeds P5.

---

## Phase 5 — Feature Pages
*Goal: the four core questions answered in UI, wired to real data. Pairs with P6 charts.*

### T5.1 — Overview / dashboard page
- **Owner:** FE (with VIZ) · **Effort:** L · **Depends on:** T3.9, T4.x, T6.x
- **Deliverable:** KPI stat cards (net worth, month spend, portfolio value, total debt) with sparklines + net-worth-over-time chart + recent activity.
- **Acceptance:** All KPIs read live data and match aggregations; empty/loading states correct; responsive.

### T5.2 — Spending analytics page
- **Owner:** FE (with VIZ) · **Effort:** L · **Depends on:** T3.8, T6.2/T6.3
- **Deliverable:** Category breakdown + spend trend + top merchants + MoM compare + filters; drill into a category's transactions.
- **Acceptance:** Numbers match aggregations; filters update all widgets; drill-down works.

### T5.3 — Portfolio page
- **Owner:** FE (with VIZ) · **Effort:** L · **Depends on:** T3.5, T6.5
- **Deliverable:** Holdings table (value, gain/loss, %), total + day change, allocation donut, value-over-time, and a "Refresh prices" action with "as of" stamp.
- **Acceptance:** Values match valuation service; refresh updates prices and timestamp; stale prices flagged.

### T5.4 — Debt page
- **Owner:** FE (with VIZ) · **Effort:** M · **Depends on:** T3.6
- **Deliverable:** Debt list with balance/APR/min payment, per-debt amortization view, projected payoff, total interest; add/edit debt form.
- **Acceptance:** Schedules/payoff match the engine; editing a debt recomputes; feeds net worth as negative.

### T5.5 — Projections page
- **Owner:** FE (with VIZ) · **Effort:** M · **Depends on:** T3.7, T6.6
- **Deliverable:** Interactive controls (return %, contribution, horizon) driving a live projection chart; save/load scenarios; (stretch) Monte Carlo fan toggle.
- **Acceptance:** Dragging controls updates the curve in real time; saved scenarios reload; matches engine output.

### T5.6 — Transactions page
- **Owner:** FE · **Effort:** M · **Depends on:** T3.1, T3.3
- **Deliverable:** Searchable/filterable/paginated transactions table with inline recategorize and rule creation.
- **Acceptance:** Search/filter/sort work; recategorize persists and respects override rules; performant on large lists.

**Phase 5 exit gate:** all pages render real data and meet their acceptance criteria. → feeds P7.

---

## Phase 6 — Charts & Visualization
*Goal: every metric has a correct, themed, legible chart. Runs alongside P5.*

### T6.1 — Chart theme wrapper & format helpers
- **Owner:** VIZ (with DSGN) · **Effort:** M · **Depends on:** T0.5
- **Deliverable:** Shared chart theme (palette, grid, axes, tooltip) + currency/percent/compact + tabular-number formatters.
- **Acceptance:** A reference chart matches the design chart spec; formatters handle negatives/currency/locale.

### T6.2 — Category breakdown (donut + ranked bars)
- **Owner:** VIZ · **Effort:** S · **Depends on:** T6.1 · **Acceptance:** Reads category aggregation; segments labeled + % correct.
### T6.3 — Spend trend (area/line over time)
- **Owner:** VIZ · **Effort:** S · **Depends on:** T6.1 · **Acceptance:** Time buckets correct; handles gaps; tooltip shows period totals.
### T6.4 — Net-worth-over-time
- **Owner:** VIZ · **Effort:** S · **Depends on:** T6.1 · **Acceptance:** Combines portfolio + balances − debt; matches aggregation.
### T6.5 — Portfolio allocation + performance
- **Owner:** VIZ · **Effort:** M · **Depends on:** T6.1 · **Acceptance:** Allocation sums to 100%; performance series matches valuation; positive/negative colored.
### T6.6 — Projection curve / fan chart
- **Owner:** VIZ · **Effort:** M · **Depends on:** T6.1 · **Acceptance:** Deterministic curve matches engine; (stretch) p10/p50/p90 bands render correctly.

**Phase 6 exit gate:** all feature charts themed and reading live shapes.

---

## Phase 7 — Quality & Hardening
*Goal: it's correct, accessible, secure, and fast enough.*

### T7.1 — Unit tests for money & calculation engines
- **Owner:** QA (with BACK) · **Effort:** M · **Depends on:** T3.5–T3.8
- **Acceptance:** Valuation, debt, projection, and analytics have reference-case tests; money paths have edge-case tests (negatives, rounding, zero, missing price).

### T7.2 — Integration tests (ingestion + APIs)
- **Owner:** QA · **Effort:** M · **Depends on:** T3.1–T3.3, T3.9
- **Acceptance:** Ingestion idempotency proven; each API entry tested for valid + invalid + unauthorized input.

### T7.3 — E2E happy path (Playwright)
- **Owner:** QA · **Effort:** M · **Depends on:** P5
- **Acceptance:** Scripted run: login → upload both CSVs → see populated Overview/Spending/Portfolio/Debt/Projections → refresh prices. Passes in CI.

### T7.4 — Accessibility & responsive audit
- **Owner:** QA (with DSGN) · **Effort:** S · **Depends on:** P5/P6
- **Acceptance:** Keyboard navigation, focus states, contrast, and ARIA verified; layouts work mobile→desktop; issues filed/fixed.

### T7.5 — Security review
- **Owner:** SEC · **Effort:** M · **Depends on:** P3, T3.10
- **Acceptance:** Secrets only in env; all mutations authenticated + Zod-validated; no PII in logs; `pnpm audit`/Dependabot clean; upload size/type limits; provider key never reaches the client.

### T7.6 — Performance pass
- **Owner:** BACK + FE · **Effort:** S · **Depends on:** P5
- **Acceptance:** Hot queries indexed; price reads cached; bundle reasonable; pages render within an agreed budget on sample data.

**Phase 7 exit gate:** all suites green; a11y/security/perf signed off.

---

## Phase 8 — Release & Documentation
*Goal: anyone can run and deploy it.*

### T8.1 — README + setup/run guide
- **Owner:** DOCS · **Effort:** S · **Depends on:** P1, P7
- **Acceptance:** Clone → configure env → `docker compose up` → import sample CSVs → dashboard, all reproducible from the README.

### T8.2 — Architecture & data docs
- **Owner:** DOCS · **Effort:** S · **Depends on:** P3 · **Acceptance:** Architecture, data model, and CSV format docs current with the shipped code.
### T8.3 — Sample / anonymized CSV fixtures
- **Owner:** DOCS (with DATA/QA) · **Effort:** S · **Depends on:** T0.2 · **Acceptance:** `transactions.sample.csv` + `stocks.sample.csv` import cleanly and demo every feature.
### T8.4 — Deployment guide (Docker self-host + Vercel)
- **Owner:** DEVO (with DOCS) · **Effort:** M · **Depends on:** T1.5, T1.7 · **Acceptance:** Both paths documented incl. cron/worker setup, env, and DB provisioning; each verified once.
### T8.5 — v1.0 tag & release
- **Owner:** ORCH (with DEVO) · **Effort:** S · **Depends on:** all above · **Acceptance:** MASTER_PLAN §1 "done" checklist fully green; `v1.0.0` tagged; release notes written.

**Phase 8 exit gate:** v1.0 released; the done-list is fully satisfied.

---

## Quick reference — task count by phase

| Phase | Tasks | Primary owners |
|---|---|---|
| P0 Foundations | 6 | ORCH, DATA, BACK, DSGN |
| P1 Infrastructure | 7 | DEVO |
| P2 Data layer | 4 | DATA |
| P3 Backend core | 10 | BACK |
| P4 Frontend shell | 5 | FE, DSGN |
| P5 Feature pages | 6 | FE, VIZ |
| P6 Charts | 6 | VIZ |
| P7 Hardening | 6 | QA, SEC |
| P8 Release | 5 | DOCS, DEVO, ORCH |
| **Total** | **55** | |

> Stretch items (Monte Carlo, snowball/avalanche, value-over-time history) are marked inline and can be
> cut from v1.0 without breaking the done-list.


## FX and yearly spending update

- ☑ Keep native quote and purchase-cost currencies separate; convert portfolio totals and gains to the base currency.
- ☑ Daily FX provider, precision-preserving conversion, rate date, explicit unavailable states.
- ☑ Preserve cost currency on edit; use configured currency for stock imports without a currency column.
- ☑ Add Yearly Spending with full-year categories/merchants and twelve-month chart; keep Monthly mode.
- ☑ Verification: 111 tests passed, including currency/FX failures and calendar boundaries; typecheck, lint, and production build passed. Read-only database totals match yearly analytics; production UI verified for 2026/2027 selection and native quote/base valuation labels.

## Assets page

- ☑ Add Assets navigation, responsive summary/cards, add/edit forms and confirmed deletion.
- ☑ Add asset valuation schema, additive migration, validated and authenticated actions.
- ☑ Estimate appreciation/depreciation from a valuation date; preserve native currency and entered value; include converted estimates in net worth.
- ☑ Verify 137 unit tests, lint, typecheck and production build. Migrations applied twice successfully to a disposable PostgreSQL database; persistence, editing, invalid input, deletion and net-worth integration verified.
- ☑ Production browser verified add/edit, depreciation/growth estimates, deletion confirmation, sidebar navigation, and Overview net-worth updates.

## Transaction-linked debt payments

- ☑ Add optional debt selector to transaction create/edit and force Debt expense category.
- ☑ Derive remaining balance, installment count and completion from opening progress plus linked payments; preserve history on debt edits.
- ☑ Add migration preserving existing calendar-based progress and a nullable indexed debt foreign key (deleting a debt detaches its transactions).
- ☑ Atomic payment edits, moves, unlinking and deletion; prevent overpayment, future/pre-tracking dates and currency mismatches; preserve linked CSV payment corrections on re-import.
- ☑ Verify 144 unit tests, lint and typecheck; disposable database checks cover migration replay, payment lifecycle, category/spending integration and concurrent overpayment prevention.
- ☑ Production build passed. Browser verified selecting a loan forces Debt expense category, a €300 payment reduces €3,600/12 installments to €3,300/11 installments, and Spending shows €300 under Debt.

## Overview net-worth objectives

- ☑ Add yearly/lifetime goals with name, absolute target and optional calendar year; show progress, remaining amount and a completed-goals list on Overview.
- ☑ Authenticated add/edit/delete forms with confirmed deletion, validation, pending protection and immutable completed targets.
- ☑ Add additive migration with completion evidence, original currency and optimistic concurrency guard; retain completed milestones after market declines.
- ☑ Verify 152 unit tests, lint, typecheck and production build. Replay migrations and test CRUD, concurrent completion, real Overview integration, calendar eligibility, currency changes and FX failure against isolated PostgreSQL.
- ☑ Production browser verified yearly/lifetime creation, live progress, target edits and automatic completion records; visual layout checked. Existing financial data remained untouched.

## Goal types

- ☑ Add Net worth, Portfolio, Cash and Debt selection to yearly/lifetime goal forms and metric-aware card labels.
- ☑ Preserve existing goals as Net worth; extend migration checks to support zero-debt targets and direction-aware completion evidence.
- ☑ Track debt repayment from the first eligible observed balance; preserve baseline on rename and reset on open target/type/year/scope edits.
- ☑ Verify 156 unit tests, lint, typecheck, production build and repeated migrations. Disposable database checks cover independent metric values, zero-debt completion, repayment progress, baseline reset/preservation, and completed-type locks.
- ☑ Production browser verified all selector options and zero-debt goal creation/completion. Existing financial data was not changed.

# Agent Team — Composition & Operating Model

> How the build is staffed by specialized agents, what each one owns, and the exact rules by which
> they coordinate, hand off, and review. Companion to [../MASTER_PLAN.md](../MASTER_PLAN.md) and
> [TASK_BOARD.md](TASK_BOARD.md).

---

## 1. Operating philosophy

This project is built by a **small team of specialized agents** coordinated by an **Orchestrator**.
The model is deliberately simple and borrows from how a tight human team ships:

- **Contract-first.** Three artifacts are frozen before any parallel work: the **data model**
  ([DATA_MODEL.md](DATA_MODEL.md)), the **API contract** (produced in Phase 0), and the **design
  tokens** ([DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)). Once these exist, agents can build in parallel
  without talking to each other's code — they talk to the contracts.
- **Single ownership.** Every file/area has exactly one owning agent. Two agents never edit the same
  area in the same phase. This is the #1 mechanism that prevents merge chaos.
- **Small PRs, one merger.** Each task is a branch → a PR. Only the Orchestrator merges, and only
  after Security/Review + QA sign off.
- **The board is the truth.** [TASK_BOARD.md](TASK_BOARD.md) is the single queue. An agent works the
  task assigned to it; status lives on the board, not in anyone's head.

---

## 2. Roster at a glance

| # | Agent | Mission | Primary phases |
|---|---|---|---|
| 0 | **Orchestrator / Tech Lead** | Plan, assign, sequence, integrate, guard contracts, merge | All |
| 1 | **Design System** | Umbrel-inspired tokens + themed shadcn primitives | P0, P4, P6 |
| 2 | **DevOps / Platform** | Repo, scaffold, Docker, CI, env, deploy | P1, P7, P8 |
| 3 | **Data / DB** | Schema, migrations, seeds, shared types/zod | P0, P2 |
| 4 | **Backend / API** | Ingestion, engines (categorize/value/debt/project/analytics), APIs, auth | P0, P3 |
| 5 | **Frontend / UI** | App shell, pages, forms, data wiring | P4, P5 |
| 6 | **Data-Viz / Charts** | Themed, correct charts for every metric | P6 (with P5) |
| 7 | **QA / Test** | Unit, integration, E2E; quality gate | P3→P7 |
| 8 | **Security & Review** | Code review + security review on every PR | All PRs |
| 9 | **Docs** | README, setup, architecture, deploy, sample data | P0 (light), P8 |

> Scaling note: this is a *role* roster, not a headcount. A small build can collapse roles —
> e.g. one agent wears Frontend + Data-Viz, another wears DevOps + Docs. The ownership boundaries
> still apply per role. The Orchestrator is always its own role.

---

## 3. Agent charters

Each charter is a contract for that agent: its mission, what it owns, what it must produce, what it
must never touch, and how we know it's done.

### 3.0 Orchestrator / Tech Lead
- **Mission:** Convert this plan into assigned, sequenced, reviewed, merged work.
- **Owns:** [TASK_BOARD.md](TASK_BOARD.md), branch/merge policy, phase gates, conflict resolution,
  the final merge button, and keeping all contracts coherent.
- **Produces:** task assignments, the API contract sign-off (with Backend + Frontend), phase-gate
  decisions, and integration of merged work.
- **Inputs:** this plan, agent PRs, QA + Security verdicts.
- **Never:** writes feature code directly (delegates) or merges a PR that failed a gate.
- **Done when:** the phase's exit criteria (MASTER_PLAN §9) are met.

### 3.1 Design System Agent
- **Mission:** Translate the Umbrel feel into a reusable system.
- **Owns:** [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), the Tailwind theme config, global CSS/tokens,
  the shadcn theme layer, and the *styling* of shared primitives (not their data logic).
- **Produces:** color/spacing/type/motion tokens; themed Button, Card, StatCard, Table, Badge, Tabs,
  Dialog, Skeleton, EmptyState; a chart-theme wrapper spec for the Viz agent.
- **Inputs:** MASTER_PLAN §8, the grounded Umbrel analysis in DESIGN_SYSTEM.
- **Never:** wires components to data, fetches, or writes business logic.
- **Done when:** a Storybook-style demo page renders every primitive in the dark theme matching tokens.

### 3.2 DevOps / Platform Agent
- **Mission:** A reproducible, deployable skeleton and a green pipeline.
- **Owns:** repo init, `package.json`/`pnpm`, Next.js scaffold, `tsconfig`, ESLint/Prettier,
  `Dockerfile`, `docker-compose.yml`, `.github/workflows/*`, `.env.example`, deploy config.
- **Produces:** runnable `pnpm dev`; `docker compose up` bringing up app+db(+worker); CI running
  lint/typecheck/test/build + docker build; GitHub repo with branch protection.
- **Inputs:** stack decisions (MASTER_PLAN §4).
- **Never:** writes feature logic, schema, or UI beyond scaffolding.
- **Done when:** a fresh clone runs locally and via Docker, and CI is green on an empty PR.

### 3.3 Data / DB Agent
- **Mission:** A correct, migrated schema and the shared type layer everyone imports.
- **Owns:** Drizzle schema, `drizzle-kit` migrations, seed scripts, and the **shared
  `schema`/`zod` module** (canonical TypeScript types + validators) consumed by Backend and Frontend.
- **Produces:** all tables ([DATA_MODEL.md](DATA_MODEL.md)), migrations that apply cleanly, seeded
  categories + default categorization rules, and exported Zod schemas for CSV rows and API I/O.
- **Inputs:** DATA_MODEL.md (which this agent authors in P0 with Backend).
- **Never:** writes UI or HTTP handlers; owns *data shape*, not data *transport*.
- **Done when:** `migrate` + `seed` run idempotently and the shared types compile and are importable.

### 3.4 Backend / API Agent
- **Mission:** The brains — ingestion and every calculation — exposed through clean APIs.
- **Owns:** Server Actions + Route Handlers, the CSV ingestion pipeline, categorization engine,
  portfolio valuation, debt/amortization engine, projection engine, analytics aggregations, the
  market-data client (+ cron worker), and auth.
- **Produces:** idempotent ingestion; pure, tested calculation functions; APIs/actions for every page
  per the API contract; the price-refresh worker; the auth gate.
- **Inputs:** shared types from Data agent; API contract; provider choice (A6).
- **Never:** styles UI; never stores money as float; never bypasses Zod validation at a boundary.
- **Done when:** every engine is unit-tested and every page's data need has a working endpoint/action.

### 3.5 Frontend / UI Agent
- **Mission:** Assemble pages from primitives and wire them to real data.
- **Owns:** the App Router tree (`app/**`), page composition, the upload + column-mapping flow,
  forms (settings, rules, debts), loading/empty/error states, and client interactivity (e.g. projection sliders).
- **Produces:** Overview, Spending, Portfolio, Debt, Projections, Transactions, Settings pages,
  wired to Backend actions/APIs and using Design System primitives + Viz charts.
- **Inputs:** Design System primitives, API contract, Viz chart components.
- **Never:** re-implements primitives or chart internals; never invents new tokens (requests them from Design).
- **Done when:** each page renders real data, is responsive, accessible, and matches the design.

### 3.6 Data-Viz / Charts Agent
- **Mission:** Make the numbers legible and on-brand.
- **Owns:** all chart components (category breakdown, spend trend, net-worth-over-time, allocation,
  portfolio performance, projection curve/fan), and the shared chart theming/tooltip/format helpers.
- **Produces:** reusable, typed chart components reading the data shapes the Backend returns, themed
  per the Design System chart spec, with tabular-number formatting and empty/loading states.
- **Inputs:** Design System chart tokens, Backend data shapes.
- **Never:** fetches data itself (receives props) or defines page layout.
- **Done when:** every metric in the feature specs has a correct, themed chart with formatted axes/tooltips.

### 3.7 QA / Test Agent
- **Mission:** Prove it works and keep it working.
- **Owns:** Vitest unit suites (esp. money/calc engines), integration tests (ingestion + APIs),
  Playwright E2E (upload → dashboard happy path), test fixtures, and the a11y/responsive audit checklist.
- **Produces:** the test suites, fixtures (anonymized sample CSVs), and a per-PR QA verdict.
- **Inputs:** acceptance criteria from the board; engines and pages as they land.
- **Never:** approves a PR that lowers coverage on critical paths or skips money tests.
- **Done when:** the v1.0 acceptance checklist (MASTER_PLAN §1) is fully green end-to-end.

### 3.8 Security & Review Agent
- **Mission:** Every line gets a second set of eyes for correctness and safety.
- **Owns:** the PR review process — code review (clarity, contract adherence, no dead code) and
  security review (secrets handling, input validation, authz on every action, dependency audit, no PII in logs).
- **Produces:** an approve/request-changes verdict on each PR with specific, actionable notes.
- **Inputs:** the PR diff + the contracts it must conform to.
- **Never:** rubber-stamps; never lets secrets, unvalidated input, or unauthenticated mutations through.
- **Done when:** the PR meets the Global Definition of Done (MASTER_PLAN §12).

### 3.9 Docs Agent
- **Mission:** Anyone can understand, run, and deploy this.
- **Owns:** `README.md`, setup/run guide, architecture overview, the Docker + Vercel deploy guide,
  CSV format docs for end users, and the sample/anonymized CSV fixtures (with Data).
- **Produces:** clear, current docs; keeps this plan's contracts in sync when they change.
- **Inputs:** the shipped system and its contracts.
- **Never:** lets docs drift from code (docs change in the same PR as the behavior they describe).
- **Done when:** a new person can clone → configure → run → upload sample CSVs → see the dashboard, using only the docs.

---

## 4. Ownership map (collision-avoidance)

The boundary that keeps parallel work safe. One owner per area.

| Filesystem area (illustrative) | Owner |
|---|---|
| `app/(dashboard)/**` page composition | Frontend |
| `components/ui/**` (primitives) + theme | Design System |
| `components/charts/**` | Data-Viz |
| `lib/db/**`, `drizzle/**`, `lib/schema/**` (shared types/zod) | Data / DB |
| `lib/server/**` (ingestion, engines), `app/api/**`, server actions | Backend |
| `lib/market/**` + `worker/**` | Backend |
| `Dockerfile`, `docker-compose.yml`, `.github/**`, configs, `.env.example` | DevOps |
| `tests/**`, `e2e/**`, fixtures | QA |
| `README.md`, `docs/**` | Docs (contracts co-owned with their authoring agent) |

**Shared-edit rule:** if a task genuinely needs two owners' areas, it is split into two tasks (one per
owner) with a dependency, *or* the Orchestrator brokers a short-lived pairing. No silent cross-edits.

---

## 5. RACI matrix

**R**esponsible (does it) · **A**ccountable (owns outcome) · **C**onsulted · **I**nformed.

| Activity | Orch | Design | DevOps | Data | Backend | Frontend | Viz | QA | Security | Docs |
|---|---|---|---|---|---|---|---|---|---|---|
| Contracts (data/API/tokens) | A | C | I | R | R | C | I | I | C | C |
| Repo / scaffold / CI / Docker | A | I | R | I | I | I | I | I | C | C |
| DB schema & migrations | A | I | I | R | C | I | I | C | C | I |
| Ingestion & engines | A | I | I | C | R | I | I | C | C | I |
| APIs / Server Actions | A | I | I | C | R | C | I | C | C | I |
| Design system & theme | A | R | I | I | I | C | C | I | I | I |
| Pages & wiring | A | C | I | I | C | R | C | C | I | I |
| Charts | A | C | I | I | C | C | R | C | I | I |
| Testing & QA gate | A | I | C | C | C | C | C | R | C | I |
| Security review | A | I | C | C | C | C | I | C | R | I |
| Docs & deploy guide | A | I | C | C | C | C | I | I | C | R |
| Release (v1.0) | R/A | I | R | I | I | I | I | C | C | C |

---

## 6. How work flows (lifecycle of a task)

```mermaid
sequenceDiagram
    participant O as Orchestrator
    participant Dev as Owning Agent
    participant Sec as Security/Review
    participant QA as QA/Test
    participant Repo as Main branch

    O->>Dev: Assign task (id, acceptance criteria, contract refs)
    Note over Dev: Reads contracts first<br/>(DATA_MODEL / API / tokens)
    Dev->>Dev: Branch feat/<id>, implement + tests
    Dev->>O: Open PR (maps changes → acceptance criteria)
    par Review gate
        O->>Sec: Request review
        O->>QA: Request QA
    end
    Sec-->>O: Approve / request changes
    QA-->>O: Pass / fail (acceptance)
    alt Both pass
        O->>Repo: Merge
        O->>Dev: Close task, update board
    else Changes requested
        O->>Dev: Return with notes
    end
```

**Branching & PR conventions**
- Branch names: `feat/<task-id>-slug`, `fix/<task-id>-slug`, `chore/...`, `docs/...`.
- Commits: **Conventional Commits** (`feat:`, `fix:`, `test:`, `docs:`, `chore:`, `refactor:`).
- PR description template: *what changed · which task · acceptance criteria checklist · how tested · contract docs touched*.
- Branch protection on `main`: CI green + Security approve + QA pass required to merge.
- Only the Orchestrator merges.

**Definition of Ready (before a task starts)**
- Acceptance criteria are written, dependencies are merged, and the relevant contract exists.

**Definition of Done** — see MASTER_PLAN §12 (global).

---

## 7. Sequencing & parallelism

```mermaid
flowchart LR
    P0["P0 Contracts + tokens<br/>(Data + Backend + Design + Orch)"] --> P1["P1 Infra<br/>(DevOps)"]
    P0 --> P4a["Design primitives<br/>(Design)"]
    P1 --> P2["P2 Schema + types<br/>(Data)"]
    P2 --> P3["P3 Engines + APIs<br/>(Backend)"]
    P2 --> P4["P4 App shell + upload<br/>(Frontend)"]
    P4a --> P4
    P3 --> P5["P5 Feature pages<br/>(Frontend)"]
    P4 --> P5
    P3 --> P6["P6 Charts<br/>(Viz)"]
    P5 --> P7["P7 QA + Security + Perf"]
    P6 --> P7
    P7 --> P8["P8 Docs + Deploy + Release"]
    QA["QA + Security"] -.reviews every PR.-> P1 & P2 & P3 & P4 & P5 & P6
```

**What runs in parallel once P0 is signed off:**
- **Backend (P3)** builds engines/APIs against the shared types.
- **Frontend (P4)** builds the shell + upload UI against the API contract (mocking until P3 lands).
- **Design (P4a)** delivers primitives that both Frontend and Viz consume.
- **Viz (P6)** builds charts against the documented data shapes.
- **QA + Security** review continuously; **Docs** drafts as features stabilize.

**Hard dependencies (cannot start until upstream merged):** P2 needs P1; P3 & P4 need P2 (+ contracts);
P5 needs P3 + P4; P7 needs P5 + P6; P8 needs P7.

---

## 8. Communication protocol

- **Source of truth = the docs in this repo.** Agents read contracts, not each other's intentions.
- **Contract change procedure:** propose the change in the PR that needs it → update the contract doc
  in the *same* PR → Orchestrator confirms no downstream owner is broken (or files follow-up tasks for them).
- **Status:** lives on [TASK_BOARD.md](TASK_BOARD.md) (To do / In progress / In review / Done + blockers).
- **Blockers:** an agent that's blocked records the blocker on its task and pings the Orchestrator;
  the Orchestrator reorders or unblocks. Agents do not work around a blocked contract by guessing.
- **Phase gates:** at each phase boundary the Orchestrator verifies exit criteria (MASTER_PLAN §9)
  before opening the next phase's tasks.

---

## 9. Mapping to real execution (how to actually run this team)

This plan is tool-agnostic, but concretely the team can be operated as:

- **Sub-agents:** the Orchestrator (you, or the main session) spins up a sub-agent per charter,
  handing it (a) its charter from §3, (b) its current task from [TASK_BOARD.md](TASK_BOARD.md), and
  (c) links to the contracts it must obey. Each sub-agent returns a PR/diff for review.
- **Isolation:** give Backend/Frontend/Data agents their own git worktrees so parallel branches don't
  stomp the working tree; the Orchestrator integrates.
- **Gates as agents:** Security & Review and QA are themselves agents the Orchestrator invokes on each
  diff before merging — the same review loop in §6, automated.
- **Humans-in-the-loop:** the owner approves P0 contracts, supplies real CSV samples, and approves the
  v1.0 release. Everything between is agent-driven under the Orchestrator.

> The point isn't ceremony — it's that **contract-first + single-ownership + one merger** are what make
> a multi-agent build converge instead of thrash.

# Agent setup playbook

Use this playbook when a user asks you to set up their own copy of Finance Dashboard.
Execute the selected path through verification; do not stop at a list of commands.
For documentation-only requests, update the documents without running setup.

## 1. Establish the target

Ask this first, unless the user already answered:

> Do you want **local Docker only**, or **local Docker plus a Vercel deployment**?
> I will install missing tools needed for your choice and configure your own login
> and database. Installation or account sign-in may need your interaction.

Honor Vercel-only if explicitly requested; skip local Docker in that case. Continue
read-only inspection while waiting, but wait for the hosting choice before installing
or creating resources. Ask only unresolved questions, such as the login username
and, for cloud setup, the Vercel account/team and project name.

Read `README.md`, `.env.example`, `package.json`, `Dockerfile`,
`docker-compose.yml`, and `vercel.json`. Inspect the OS, architecture, shell,
installed tools, Git status, branch, and worktrees. Complete this step when the
hosting choice and intended checkout are known.

- Work on `main` for normal project changes. `mobile-version` is strictly for
  testing. Preserve dirty mobile work; use an existing clean `main` worktree or
  create a separate checkout instead of switching a dirty tree.
- Start a new owner's setup from tracked source. Treat copied `.env*`, `.vercel`,
  local backup jobs, and Docker volumes as belonging to the previous installation
  until ownership is established. Never reuse their credentials or deployment IDs.
- Preserve existing configuration and data when the user is setting up their own
  existing installation. Inspect variable names and presence without dumping values.
- Use a stable, unique Compose project name for multiple copies, and record it with
  every command. Identify occupied ports and choose an available local port rather
  than stopping someone else's services.

## 2. Install missing prerequisites

Attempt installation, rather than merely telling the user what is missing. Reuse
working tools and install only what the selected path needs. Read current official
instructions for the detected OS before running an installer. Use the agent's
normal permission mechanism for privileged actions. If installation requires an
administrator password, license acceptance, reboot, or unavailable permissions,
explain the exact manual step, complete independent work, and resume verification
when the user returns. Never claim installation succeeded from download alone.

### Docker: needed for either local option

Check `docker --version`, `docker compose version`, and `docker info`. A present
CLI with an unavailable daemon usually needs Docker started, not reinstalled.
Use Compose 2.24.4+ for the README's `!override` port mapping.

- **macOS:** if Homebrew exists, use
  `brew install --cask docker-desktop`, then `open -a Docker`. Otherwise use the
  [official Docker Desktop installer](https://docs.docker.com/desktop/setup/install/mac-install/)
  for the machine's architecture. Let the user complete any first-run system prompts.
  The [Homebrew cask](https://formulae.brew.sh/cask/docker-desktop) provides Docker
  Desktop, including the engine and Compose; installing only the CLI is insufficient.
- **Windows:** install Docker Desktop using the
  [official Windows instructions](https://docs.docker.com/desktop/setup/install/windows-install/).
  Check WSL 2/virtualization requirements and resume after any required restart.
  In WSL, check Desktop integration before attempting a second engine installation.
- **Linux:** use Docker's [distribution-specific Engine installation](https://docs.docker.com/engine/install/),
  including the Compose plugin, and start the service. Prefer a working rootless
  setup or authorized `sudo` commands; do not silently change group membership or
  replace an existing runtime. Explain any required privileged change.

Completion: `docker info` reaches the intended local daemon and `docker compose
version` meets the recipe's requirement. If installation is blocked, report the
actual error and next action rather than switching hosting choices silently.

### Node, pnpm, and Vercel CLI: needed for cloud or host Node commands

Use Node 22.x and the `packageManager` pin from `package.json`. Prefer an existing
version manager; otherwise install Node through its official distribution or the
machine's package manager. Install the pinned pnpm version, for example
`npm install --global pnpm@10.14.0`, using a user-writable prefix if needed. Verify
`node --version` and `pnpm --version`, then `pnpm install --frozen-lockfile`.
Do not rewrite the lockfile to work around a missing tool.

For a selected Vercel deployment, check `vercel --version`. If missing, attempt
`npm install --global vercel`. If global installation is unavailable, use
`pnpm dlx vercel` as a temporary CLI and consistently substitute it in later
commands. Follow [Vercel's CLI instructions](https://vercel.com/docs/cli); run
`vercel login` when necessary and let the user complete account authentication.
Check `vercel whoami` before linking a project. Vercel is a hosted service: installing
the CLI does not create an account, database, or deployment.

## 3. Create private configuration

For a fresh local setup, copy `.env.example` to `.env` only if absent. Populate the
username and generate a unique password of at least 12 characters and an independent
random signing secret of at least 32 characters with a cryptographic generator.
For example, 24 random bytes encoded as hex make a suitable generated password;
32 random bytes encoded as hex make a suitable signing secret. Generate a separate
`CRON_SECRET` for hosted setup. Honor an existing valid user-supplied password.

Write values directly to the appropriate ignored environment file or secret input;
avoid command-line arguments, logs, chat, and committed files containing secrets.
Restrict local file permissions to the user (mode 600 on POSIX, equivalent ACL on
Windows). Tell the user where to retrieve their generated credentials privately.
Use environment-file parsing/quoting that preserves special characters; do not
source an untrusted environment file as shell code.

Use Yahoo by default; only request a market-data key if another provider is chosen.
Leave the initial database empty except for migrations and seed defaults. Let the
user choose their base currency in Settings before importing financial data.

Completion: required values are present and valid, ignored by Git, and separate
from any previous owner's configuration. For Docker, remember the base Compose
file supplies its own internal `DATABASE_URL`; `.env` does not override it.

## 4. Start local Docker

Follow the **Local Docker** recipe in `README.md`: create or carefully merge
`compose.local.yaml`, then validate with `config --quiet` and run the documented
Compose command. Use explicit `-f` arguments and the same project name throughout.
Do not print resolved Compose configuration, which contains secrets.

The local override runs the development server on loopback for HTTP login. The
base stack is production and requires HTTPS; `AUTH_COOKIE_SECURE=false` cannot
turn off Secure cookies there. For an explicitly requested production self-host,
configure HTTPS and verify it instead of weakening authentication.

Wait for PostgreSQL health, successful migration/seed exit, and running app and
worker services. Inspect errors with redacted logs. Apply committed migrations,
not `db:push`; keep existing volumes and never use `down -v` as a repair shortcut.
Do not import samples unless requested. If Docker uses a remote context, stop and
resolve the intended local context before launching this loopback-only setup.

Completion: the login page loads at the chosen local URL and the database has all
committed migrations. Continue to step 6 after cloud setup, or immediately for
local-only setup.

## 5. Set up Vercel when selected

Read and execute `docs/VERCEL.md`. Use the user's own project and a hosted PostgreSQL
database. Prefer available connected tools for resource provisioning and environment
configuration; otherwise use the installed CLI and provider UI. Ask for account or
project choices only when they cannot be inferred from the user's instructions.

Default to independent local and hosted databases. Explain that they do not sync.
Create a fresh hosted database unless the user explicitly wants to copy existing
financial data; use the deployment guide's restore path for that case. Keep the
local `.env` pointed at the local database. Configure production variables in
Vercel, migrate and seed the intended hosted database once, then deploy.

Choosing Vercel authorizes setting up and deploying the user's selected project;
continue without repeated confirmation. Account authentication, unresolved project
ownership, paid resources, destructive database replacement, or transfer of existing
financial data need the user's specific input/authorization. Prefer free resources
where eligible and do not silently select a paid plan.

Completion: the intended project has a Ready deployment, its HTTPS URL is recorded,
and its environment points to the intended hosted database. Finish verification
rather than treating a successful build as a working app.

## 6. Verify and hand over

For each selected environment:

1. Confirm unauthenticated dashboard access redirects to login. Sign in with the
   new credentials, load Overview, navigate to Settings and the other feature
   pages, then sign out and confirm access is protected again. If browser control
   is unavailable, ask the user to perform sign-in and report it as pending until
   confirmed. A `200` login page alone is not proof that login works.
2. Verify migrations, seed defaults, and persistence. For a fresh disposable setup,
   create a clearly labeled temporary cash account, restart the local app (or
   reload hosted pages), confirm it remains, then delete only that test record.
   Preserve all existing user records.
3. Verify the local worker starts, or the hosted cron route rejects missing
   authorization and accepts the configured secret. A refresh may update zero
   prices on an empty portfolio; do not import holdings just to obtain a quote.
   Report provider/network errors separately from successful app startup.
4. Confirm secrets and local deployment metadata are excluded from the proposed
   Git changes. Run code checks if you changed application code; setup-only work
   needs operational verification, not gratuitous formatting or lockfile changes.

Hand over the local and/or hosted URL, credential file location (no secret values),
Compose project name and exact start/stop/update commands, database locations,
backup guidance, installed tool versions, verification results, and any remaining
manual step. State explicitly that local and hosted data are independent. Report
blocked parts accurately and finish every unblocked part of the selected setup.

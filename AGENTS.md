<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Setting up a personal copy

When asked to set up, install, bootstrap, or deploy a personal copy of this repo,
read and follow [docs/AGENT_SETUP.md](docs/AGENT_SETUP.md). Start by asking whether
the user wants local Docker only or local Docker plus Vercel, unless they already
chose. The guide covers automatic installation of missing tools, fresh credentials,
database initialization, deployment, and verification. For documentation-only
requests, edit the guide without starting setup or installing tools.

## Project reference

Work on `main` for normal project changes. `mobile-version` is strictly for testing.
If a checkout contains unfinished mobile work, preserve it and use a separate
`main` worktree rather than switching the dirty checkout.

Use [README.md](README.md) for supported features and local commands. For Vercel
work, also read [docs/VERCEL.md](docs/VERCEL.md). Treat manifests and runtime code as
the source of truth; planning and historical deployment notes are not setup state
for a new owner. Preserve unrelated working-tree changes.

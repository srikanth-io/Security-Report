# Security Report Manager

Self-hosted tool that turns a pentest engagement into structured data and generates the initial report and every retest report from it.

See [CLAUDE.md](./CLAUDE.md) for the full product knowledge.

To connect an AI agent (Claude, Cursor, your own) through MCP, see [docs/mcp.md](./docs/mcp.md).

## Branches

| Branch | Purpose |
|---|---|
| `main` | Merged, released state only |
| `backend` | API (NestJS + Prisma + SQLite), report renderer, shared types |
| `frontend` | React + Vite SPA |

## One-command start

```bash
pnpm install
pnpm dev      # starts backend on :3010 AND frontend on :3011
```

Then open <http://127.0.0.1:3011>.

Other handy scripts:

```bash
pnpm dev:backend         # backend only (NestJS, :3010)
pnpm dev:frontend        # frontend only (Vite, :3011)
pnpm build               # type-checks and builds every workspace
pnpm lint                # fails on literal user-facing strings in report components
```

## Layout

```
security-report/
  backend/       NestJS: modules per resource, Prisma + SQLite, Playwright renderer
  frontend/      React + Vite SPA (one page per screen, shadcn-styled)
  packages/
    content/     labels, messages, report boilerplate, enums
    shared/      zod schemas, ReportViewModel types, CVSS scoring, enums
    report/      report sections as React components + print CSS
  data/          SQLite file, evidence, issued PDFs, backups (git-ignored)
  scripts/       pre-commit secret scanner, pnpm audit, git-hook installer
```

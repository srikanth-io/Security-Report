# VAPT Report Manager

Local, single-user tool that turns a pentest engagement into structured data and generates the initial report and every retest report from it.

See [CLAUDE.md](./CLAUDE.md) for the full product knowledge.

## Branches

| Branch | Purpose |
|---|---|
| `main` | Merged, released state only |
| `backend` | API (NestJS + Prisma + SQLite), report renderer, shared types |
| `frontend` | React + Vite SPA |

## Phase 0 — Report Spike

The first milestone. Proves the report design and the two-pass Chromium TOC render before any schema or UI work.

```bash
pnpm install
pnpm --filter @vapt/api report:spike   # renders a sample DMVIC Motor R2 PDF to apps/api/out/
pnpm dev:api                           # starts the API on http://127.0.0.1:3010
# then:
#   GET http://127.0.0.1:3010/api/rounds/sample/report.html
#   GET http://127.0.0.1:3010/api/rounds/sample/report.pdf
```

## Layout

```
vapt-suite/
  apps/
    api/        NestJS: modules per resource, Playwright renderer
  packages/
    shared/     zod schemas, ReportViewModel types, CVSS scoring, enums
    report/     report sections as React components + print CSS
  data/         SQLite file, evidence, issued PDFs (git-ignored)
```

# CLAUDE.md — Security Report Manager

This file gives Claude Code the working knowledge it needs to help build and maintain the **Security Report Manager**. Read it before suggesting code, schema, UI or report changes.

The product is spec'd in full across four source files in this folder:

- `Security Report Manager product guide and business logic.docx` — product spec, workflow, screens, lifecycle, release plan
- `Security Report Tool technical spec.docx` — architecture, data model, API list, report engine, phases
- `Security-report-template.html` — final A4 report design (118 pages, version B, self-contained CSS)
- `Security Report Manager app UI - Light.html` — bundled mockup board, 50 light-theme screen frames (1440 px)

Treat the two `.docx` specs as the source of truth for behaviour, the report `.html` as the source of truth for the PDF layout, and the UI `.html` board as the source of truth for screen design.

---

## 1. What the product is

A **private, self-hosted** tool for penetration testers, on one PC or on a private server for several companies. It turns a security engagement into structured data and generates the initial report and every retest report from that data.

- Not a scanner, not an exploit tool — it records and reports what the tester found.
- Local use binds to `127.0.0.1`. The live site is the Docker group `security-report` (backend `deploy/`, `docker-compose.yml`: api, web/Caddy) next to the Supabase group, whose data it shares with development (step 6 of the Supabase move, 2026-12-31): the API reaches Postgres through the Connection-Pooler in transaction mode (`DATABASE_URL`), and migrations and pg_dump directly (`DATABASE_DIRECT_URL`). Its settings are one file on the PC (`deploy/env.example`, repository variable `LIVE_ENV_FILE`), never GitHub secrets. It is reached online through Tailscale Funnel (no domain; user decision 2026-12-23): `web` is published only on 127.0.0.1:8080 and `tailscale funnel --bg 8080` makes it https://srikanth-lap-1.tail3bb3e1.ts.net (`/` app, `/api` API); with a Cloudflare domain the `cloudflare` profile adds a tunnel instead. The running copy is built from `D:\Security Report Manager\Server\app\{backend,frontend}` (git archives) with its own `.env`. GitHub Actions: `ci.yml` checks on every push/PR of both branches; `deploy.yml` (backend branch, self-hosted runner `security-report-deploy`) runs once `DEPLOY_ENABLED` is true.
- Several companies can share one instance, each with its own people and data (user decision 2026-12-22). Two roles, owner and member. No review workflow, no billing. Anyone may ask for an account on the sign-in page, but it opens nothing until an owner approves it (user decision 2026-12-31).

### Why it exists
Hand-written security reports duplicate the same facts across TOC, counts, tables and appendices. Every retest re-edits all of them. After several retests nobody can say when a finding was fixed, when it came back, or which screenshot belongs to which round. The tool fixes this by generating everything derivable (counts, tables, TOC, severity tiles, OWASP coverage, evidence register, retest matrix) from the finding data.

---

## 2. Repository

**Remote:** https://github.com/srikanth-io/Security-Report.git

**Branch layout (3 branches):**

| Branch | Purpose |
|---|---|
| `main` | Final merged repo only — do not push WIP here. Merge into `main` only when a feature is complete, reviewed and the acceptance test passes. |
| `backend` | NestJS + Prisma + SQLite + Playwright renderer. Work on the API, schema, migrations, report HTML→PDF pipeline here. |
| `frontend` | React + Vite SPA. Work on screens, UI kit, forms, tables, live preview here. |

**Working rules Claude should follow:**

- When the user asks for backend work, check out / create branches off `backend`. When they ask for frontend work, use `frontend`. Never mix a backend-only change into a frontend commit (or vice-versa).
- `main` is for merged, complete work only. Do not push feature commits directly to `main`, do not force-push `main`, and never merge into `main` without the user's explicit yes.
- When checking the repo out for the first time, clone and `git fetch --all`, then switch to the appropriate side branch. If the branch doesn't exist yet, ask before creating it.
- Local working dir: `D:\Security Report Manager\` (currently holds specs and mockups only — no code yet).

---

## 3. Stack (locked decisions)

| Area | Choice |
|---|---|
| Language | TypeScript, both sides |
| Backend | NestJS + Prisma |
| Database | SQLite, one file under `data/` |
| Frontend | React + Vite SPA |
| UI kit | shadcn/ui (Tailwind + Radix), themed via CSS variables |
| Report render | Static HTML from a typed `ReportViewModel` → headless Chromium (Playwright) → PDF |
| Packaging | pnpm monorepo |
| Hosting | Local only, bound to `127.0.0.1` |

### Monorepo layout (target)

```
security-report/
  apps/
    api/        NestJS — modules per resource, Prisma, Playwright renderer
    web/        React + Vite — pages built only from packages/ui
  packages/
    content/    labels, messages, validation text, report boilerplate, enums
    shared/     zod schemas, types, CVSS 3.1 scoring, status rules
    ui/         reusable components (shadcn re-exports + SeverityBadge, StatusBadge, CvssCalculator, HistoryStrip, EvidenceTile)
    report/     report sections as React components + the print CSS from Security-report-template.html
  data/         backups only — git-ignored. Every stored file (evidence images, profile photos, issued PDFs) is in the private Supabase Storage bucket `files`, encrypted by the API with `FILE_ENCRYPTION_KEY` before upload; the `FileBlob` row names it. Never a plain file on disk (user decisions 2026-12-22 and 2026-12-31, `modules/files/file-blob.service.ts`); files older versions left in data/ are moved in at startup and wiped.
```

`packages/shared` is imported by both apps so a field's type and validation rule exist once.
`packages/report` renders to a typed view model → static HTML, which the API feeds to Chromium for the PDF and the web app shows as live preview.
`data/` never enters Git.

**Not in v1:** scanner imports (Burp/Nuclei/Nmap), ticketing integration, Word output, cloud sync.

**Companies** (user decision 2026-12-22): every company-owned table has `organizationId`, filled in and enforced by Postgres row-level security (migration `companies`). `PrismaService` runs each query as the role `security_report_app` for the signed-in company and throws without one; `SystemPrisma` sees everything and is only for accounts, startup jobs, backups and the audit log. A new company-owned table needs the column, a policy and an entry in `src/prisma/company-tables.ts`; `pnpm --filter @security-report/api test:isolation` (empty throwaway database) fails if one is missing. Routes are limited with `@Access('owner' | 'host' | 'hostOwner')`. The host company runs the instance: it alone has backups, running enumeration tools on the server, and inviting companies. People join by one-time links (`/join#token`, 7 days, only a hash stored) or by asking on `/signup` (`AccountRequest`, no access and no `User` row until an owner approves; 30 days, at most 50 waiting): both in Settings → People (owners) and Settings → Companies (host owners). API: backend `modules/organizations/`. **Overview data**: the dashboard, clients, engagements and search screens load `GET dashboard/getPortfolio`, `getDraftAlerts` and `searchFindings`; never add a request per engagement.

**AI agents (MCP)** (user decision 2026-12-29): `/api/mcp` (`modules/mcp/`) lets an AI agent work as a user with an API token (`ApiToken`, hash only, scope read or write). Tools call the normal routes over loopback, so validation, locking, company isolation and the audit log apply. A token reaches only the routes in `TOKEN_ROUTES` (`modules/auth/api-token.ts`): never accounts, settings, backups, the audit log, issuing or any delete. A new tool needs its route there and a call in `test/mcp.test.ts`. Setup: `docs/mcp.md`.

**Report templates** (user decision 2026-12-29): `swiftant` (default), `lines` (Fine Lines) and `halftone`, chosen in Settings → Report templates. All three are drawn by `SwiftAntReport` from the same data; `components/looks/` holds only the drawings and the CSS laid over it. A new one needs its id in `packages/report/src/templates.ts`, its CSS in `LOOK_CSS` and its name in the frontend `ui/settings.ts`.

**Report details** (completed 2026-12-22 from the product guide): Settings → Report text (`reportText/getReportText`, `PUT reportText/updateReportText`; one `AppSetting` row `report.text`; empty = built-in wording; length limits in `packages/shared` `REPORT_TEXT_LIMITS`), client contacts and private notes (`Client.contacts`, `Client.notes`, never printed), sub-findings (`parentId`, one level, F-031-A to -Z, always listed and printed right after the parent) and related findings (`PUT findings/setRelatedFindings/:id`, shown from both sides), narrative count tokens (`{{live}}`, `{{critical}}`… list in `packages/shared/src/narrative-tokens.ts`; filled at render, `GET rounds/:id/getNarrativeCounts` gives the values now, an unknown name is a warning before issue), search by evidence caption, and the theme saved on the account (`User.theme`). **Page numbers of the fixed-sheet templates**: a section longer than one A4 sheet runs on to the next; the renderer prints once, reads where each section starts and writes the real numbers into the contents page and footers (`packages/report/src/sheets.ts`). Never type a page number in a component.

---

## 4. Core concepts (8 terms that describe everything)

| Term | Meaning |
|---|---|
| **Client** | The organisation the test is for |
| **Engagement** | One test of one target for one client, with scope / window / rules |
| **Round** | One version of the report — `v1.0` initial, then `R1`, `R2`… retests, or `v1.1` correction |
| **Finding** | One vulnerability with a permanent code (e.g. `F-017`); identity never changes |
| **Snapshot** | The state of a finding in one round: status, score, text, steps, evidence, remediation, note |
| **Evidence** | A screenshot/capture attached to a snapshot, tagged **before** or **after** |
| **Coverage** | The checklist of test cases run in the engagement, each with a result |
| **Library** | Reusable finding text for issues that recur across engagements |

**The invariant:** a finding is created once and never changes identity; a new snapshot is written for it in every round where it is still relevant. Issued rounds are **immutable** — writes return `ROUND_LOCKED`.

---

## 5. Finding lifecycle

Statuses (match report §4.2): `Potential`, `Confirmed`, `Not Confirmed`, `Retest Required`, `Retest Failed`, `Closed`, `False Positive`, `Informational`.

**Open decision:** add `Risk Accepted` as a 9th status (still in the product guide's open-decisions list).

Transitions allowed only inside a draft round:

- `New → Potential` once logged
- `New → Not Confirmed` third-party report not reproducible
- `Potential | Not Confirmed → Confirmed` reproduced + ≥1 evidence file
- `Potential | Not Confirmed → False Positive` reason recorded in note
- `Any → Informational` no direct exploitability; score = 0.0
- `Confirmed → Retest Required` client reports a fix; selected for retest
- `Retest Required → Closed` original PoC no longer reproduces + after-evidence this round
- `Retest Required → Retest Failed` original behaviour still reproduces + evidence
- `Retest Failed → Retest Required` client reports another fix; selected again later
- `Confirmed | Retest Failed → Risk Accepted` client accepts in writing; reference in note
- `Closed → Confirmed` reproduces again in a later round — flagged **reopened**

**Live findings** = Potential, Confirmed, Retest Required or Retest Failed. Only live findings count in severity totals. Closed / False Positive / Risk Accepted stay in the register with their full trail.

---

## 6. Rounds & retests

- Only **one draft** round at a time.
- Round types: **Initial** (`v1.0`), **Retest** (`R1`, `R2`, …), **Correction** (`v1.1` — no new testing, fixes writing errors only).
- Starting a retest: copy the latest snapshot of every non-closed / non-FP finding into the new round with status `Retest Required`, carry previous evidence as **before** evidence (new uploads default to **after**), record the tested build version and date.
- A new vulnerability found during a retest gets the next free `F-###` code and its first snapshot in that round.
- Severity/vector changes allowed when the fix is partial; previous score stays in history.
- Issuing: validation checks → render PDF → store `pdfPath` + `pdfSha256` → lock the round. All writes to the round return `ROUND_LOCKED` after.

### Retest display (default, still open)
Status history strip on each finding **plus** an auto-filled retest results table (Appendix D).

---

## 7. Calculated rules (never typed, always derived)

| Value | Rule | Override? |
|---|---|---|
| CVSS score | Computed from the CVSS v3.1 vector | No — change the vector |
| Severity | Score bands: **9.0–10.0 Critical · 7.0–8.9 High · 4.0–6.9 Medium · 0.1–3.9 Low · 0.0 Informational** | No |
| Finding code | Next number in engagement; sub-findings add a letter (`F-031-A`); codes never reused | No |
| Finding order | Severity, then score descending; sub-findings directly after parent | No |
| Severity totals | Count of live findings per severity in the round | No |
| Overall risk posture | Suggested from highest live severity | Yes (reason written in narrative) |
| Roadmap bucket | Critical/High → **P0 (7 days)**, Medium → **P1 (30 days)**, Low/Info → **P2 (90 days)** | Yes (move finding) |
| OWASP coverage tables | Built from categories on each finding + coverage checklist | No |
| Evidence register + figure numbers | Numbered in report order at render time | No |
| Coverage figure | Test cases run vs total, per phase and per OWASP category | No |
| Round summary | Closed, failed, reopened, new, not-retested counts | No |

**Narrative counts are inserted as tokens** — a typed number cannot drift from the register.

---

## 8. Data model (Prisma tables)

### Engagement level
`Client(name, shortCode, contacts, notes)` · `Engagement(clientId, title, clientReference, platformOperator, preparedBy, targetName, environment, approach, frameworks, classification, windowStart, windowEnd, nextFindingSeq)` · `ScopeAsset` · `ScopeNote(kind: exclusion|constraint)` · `ToolUsed` · `MethodPhase(order, name, status)` · `TestCase(code, phaseId, owaspRef, result: pass|fail|not tested|n/a, findingId)` · `TestAccount(role, tenant, maskedIdentifier)` · `IncidentLog(date, description, cleanupStatus)`

### Round level
`Round(engagementId, seq, label, kind: initial|retest|correction, testedAppVersion, reportDate, status: draft|issued, issuedAt, notes, pdfPath, pdfSha256)` · `RoundNarrative(executiveSummary, riskRating, riskPostureText, rootCauses, businessConsequences, strategicRecommendations, conclusion)` · `RoadmapBucket(priority: P0|P1|P2, timeline)` · `RoadmapItem(findingIds, actionText, order)`

### Finding level
`Finding(engagementId, code, parentId, title, shortTitle, owaspTop10, owaspApi, cweIds, closureCriterion, firstSeenRoundId)` · `FindingSnapshot(findingId, roundId, status, severity, cvssVector, cvssScore, description, impact, evidenceIntro, roundNote)` **unique on `(findingId, roundId)`** · `Step(order, text, command)` · `RemediationItem(order, priority: immediate|short-term|long-term, text)` · `Evidence(order, filePath, caption, phase: before|after, sha256, capturedAt)` · `FindingLink(fromFindingId, toFindingId)`

### Global
`LibraryFinding` · `GlossaryTerm` · `Reference(label, url)` · `AuditLog(at, action, entity, entityId, diff)` · `User(username, passwordHash, fullName, displayName, email, jobTitle, organisation, phone, timeZone, reportSignature, avatarPath, theme, totpSecret, totpEnabledAt)` · `Passkey(name, credentialId, publicKey, createdAt, lastUsedAt)` · `RecoveryCode(codeHash, usedAt)`

**Never stored, always derived at render time:** finding counts, severity tiles, findings summary table, OWASP coverage tables, evidence register, figure numbers, table of contents, retest results table.

---

## 9. REST API (all under `/api`, session cookie except login)

| Area | Routes |
|---|---|
| Auth | `POST /auth/login`, `/auth/logout`, `GET /auth/me`, plus `/auth/2fa/{setup,verify,disable}`, `/auth/recovery-codes`, `/auth/passkeys` + `/auth/passkeys/login` |
| Profile | `GET, PATCH /profile`, `POST /profile/avatar` |
| Clients | `GET, POST /clients`; `PATCH, DELETE /clients/:id` |
| Engagements | `GET, POST /engagements`; `GET, PATCH /engagements/:id` |
| Engagement details | CRUD under `/engagements/:id/` for `assets`, `scope-notes`, `tools`, `phases`, `test-cases`, `test-accounts`, `incidents` |
| Rounds | `GET, POST /engagements/:id/rounds`; `GET, PATCH /rounds/:id`; `PUT /rounds/:id/narrative`; `PUT /rounds/:id/roadmap` |
| Issue | `POST /rounds/:id/validate`; `POST /rounds/:id/issue` |
| Report | `GET /rounds/:id/report.html` (preview); `GET /rounds/:id/report.pdf` (draft render or issued file) |
| Findings | `GET, POST /engagements/:id/findings`; `GET, PATCH /findings/:id`; `GET /findings/:id/history` |
| Snapshots | `GET /rounds/:id/snapshots`; `GET, PUT /rounds/:roundId/findings/:findingId` (steps & remediation saved with the snapshot) |
| Evidence | `POST /snapshots/:id/evidence` (multipart); `PATCH, DELETE /evidence/:id`; `GET /evidence/:id/file` |
| Compare | `GET /engagements/:id/matrix`; `GET /engagements/:id/compare?from=&to=` |
| Library | CRUD `/library/findings`; `POST /engagements/:id/findings/from-library/:libraryId` |
| Reference data | CRUD `/glossary`, `/references` |
| Utility | `POST /cvss/score`; `GET /audit`; `POST /backup` |

**Error contract:** the API returns codes (e.g. `ROUND_LOCKED`), never display text. The frontend maps codes to text from `packages/content/messages.json`.

---

## 10. Screens (17 top-level + 27 sub-views = 50 UI frames)

All frames exist in `Security Report Manager app UI - Light.html` at 1440 px width, light theme. Group them by sidebar section:

**Global (sidebar):**
1. Login (+ Locked out, First-run setup, 2FA code, Recovery code, Passkey)
2. Dashboard (+ Empty, Search results, Profile menu)
3. Clients (+ Client detail)
4. New engagement (+ Client & target, Frameworks, Review)
5. Library (+ Template editor)
6. Settings (+ Report text, Glossary, References, Backup, Account, Audit log, Set up 2FA dialog, Recovery codes dialog, Add passkey dialog)

**Engagement tabs:**
7. Engagement overview (+ Start correction dialog)
8. Scope and methodology (+ Exclusions & tools, Incidents & test data)
9. Coverage checklist (+ Import test cases dialog)
10. Status matrix
11. Compare

**Round tabs:**
12. Findings list (+ Add from library dialog, Issued read-only)
13. Finding editor (+ Details, Evidence, Remediation, Evidence viewer)
14. Start retest
15. Narrative (+ Root causes)
16. Roadmap
17. Preview and issue (+ Round issued)

**Navigation:** left sidebar for the global group; inside an engagement, a round selector at the top plus tabs for engagement and round screens. An issued round opens every round screen in **read-only** with a clear locked marker.

---

## 11. Report engine

The report is **static HTML from a typed view model**, printed to PDF by headless Chromium.

1. API loads one round → builds `ReportViewModel` (engagement fields, narrative, ordered snapshots, derived tables).
2. `packages/report` renders it to an HTML string with React's static renderer, one component per section.
3. Playwright opens the HTML with **JavaScript disabled and network blocked**, prints A4 PDF with running header/footer.
4. On issue, PDF is saved under `data/`, hashed (SHA-256), and attached to the round.

### Report sections (DMVIC Motor v1.0 as the reference template)
| Section | Source |
|---|---|
| Cover, document control | Engagement + round fields |
| Table of contents | Derived from headings |
| Executive summary, conclusion | Round narrative with count tokens |
| Scope & methodology | Scope / phase / tool tables |
| Risk rating framework | Fixed text in `packages/content` |
| Findings summary | Derived from snapshots |
| Detailed findings | Snapshots, steps, evidence, remediation |
| Remediation roadmap | Roadmap buckets |
| Appendix A | Test accounts, glossary, derived OWASP coverage, references |
| Appendix B | Incident log |
| Appendix C | Derived evidence register |
| Appendix D | Derived retest results + each finding's closure criterion |

### Two-pass TOC render
Chromium's print engine does not support CSS `target-counter`. So: **print once → read the page each heading lands on → fill the contents pages → print again.** Contents pages keep the same length between passes so page numbers stay correct. Confirm this in the Phase 0 spike.

### Finding text must be escaped on output
Findings contain live attack payloads by nature. They must never execute in the preview or in the renderer.

### Conditional rendering rule
Every element is printed **only when it has content**. No empty boxes, no placeholders, no "N/A".

| Level | When content is missing |
|---|---|
| Field (affected asset, OWASP API, CWE, tested build, round note) | Both label and value left out; remaining fields close the gap |
| Block inside a finding (business impact, evidence, expected/actual, remediation, status history with one round) | Heading + block both left out |
| Step command | Step prints as text only |
| Evidence with one figure | Figure takes full width instead of half |
| Severity with zero findings | Segment left out of bar; count card stays, shows 0 |
| Table with no rows (version history, retest results, test accounts, incidents, tools) | Table + heading + intro all left out |
| Section/appendix with nothing | Left out; removed from TOC; later sections renumber |

Each report component receives its data and returns nothing when empty, so the rule lives in one place per component. **Required fields** for issue (description, steps, CVSS vector) are never hidden — the round cannot be issued without them.

---

## 12. Template corrections vs the DMVIC Motor v1.0 report

The existing report has 12 inconsistencies the tool fixes in the template:

- Section numbering starts at 2, Document Control has no number → **Document Control is section 1**
- Document control: one version → **version history table (round, date, tested build, summary)**
- Body says Confidential, footer says For Internal Use → **one classification value used in both**
- Phase count: 12 in one place, 7 in another → **derived from the phase table**
- Severity tiles missing Informational → **all five severities**
- Finding header: ID/score/vector/OWASP shown twice + client reference on every finding → **one metadata block; client reference lives in page footer**
- Affected asset buried in description → **own field (host + endpoint)**
- Single status, no trail → **status history strip across rounds + first seen + last tested**
- Informational shown with a failure mark → **neutral marker**
- Every figure tagged "after" → **before / after set per round**
- Appendix A.1, A.2, B fixed text contradicts the test → **built from test accounts + incident tables**
- Appendix D.1 empty → **filled from rounds, including dropped findings (F-009, F-016)**

The OWASP API Top 10 mapping moves onto each finding so the coverage table cannot miss a category.

---

## 13. Validation & locking

### Blocking checks (round cannot be issued while any fails)
- Every live finding has: description, impact, ≥1 step, ≥1 remediation item, valid CVSS vector.
- Every `Confirmed`, `Closed`, `Retest Failed` snapshot has ≥1 evidence file, and each file exists on disk.
- Every finding retested in this round has status other than `Retest Required`.
- Executive summary, risk posture and conclusion are written.
- Every live finding sits in exactly one roadmap bucket.
- Engagement cover + document-control fields are filled.

### Warnings (do not block, must be acknowledged)
- A caption, step or command contains something that looks like a password, token or key.
- A finding's text names another finding code that does not exist.
- A test case is marked failed with no linked finding.
- A `Closed` finding has no after-evidence from this round.

### Locking
- Issuing stores the PDF and its SHA-256 with the round.
- After issue, the round's snapshots, evidence, narrative and roadmap are read-only.
- Fix an issued round with a **correction round** (`v1.1`, `R2.1`): copies the round, allows text edits, produces a new version. Original stays available.
- Deleting a round or finding that appears in an issued round is **not possible**. A draft-only finding can be deleted. **An engagement can always be deleted** (user decision 2026-12-21), issued rounds included: the cascade removes its rows and `engagements.service.ts` unlinks its evidence files and issued PDFs.
- Every create / change / issue / delete is written to the audit log.

---

## 14. Security

The database holds unpatched client vulnerabilities, so the tool is treated as a **high-value target** even on one laptop.

- API and web app listen on `127.0.0.1` only.
- **argon2id** password hash, **HttpOnly SameSite=Strict** session cookie. Login stays on even for local use. Lockout for 15 minutes after 5 failures.
- Evidence stored **outside any static folder** under random file names, checked for type and size, served only through the authenticated endpoint.
- Finding text escaped on output. Renderer runs with JS off and no network.
- Full-disk encryption on the machine. Backups are an **encrypted archive** of SQLite + evidence + issued PDFs.
- Git holds **code only**: `data/` and `.env` are git-ignored. Secret scanner runs as pre-commit hook.
- Dependencies audited on every install.

### Sign-in methods
- **Password** (argon2id hash, lockout after 5 fails)
- **Background jobs in Supabase** (step 5 of the Supabase move, 2026-12-31, `Backend/deploy/supabase-jobs.sql`, run once per database as the superuser): an email that fails for a passing reason is kept encrypted in the pgmq queue `mail_retry` and tried again by the API for a day (`modules/mail/mail-queue.ts`, 30 s, then longer up to an hour); a refused address is not. pg_cron runs `jobs.clean_up()` every hour: expired sessions and invitations, account requests over 30 days. Never the audit log. Backups and recon runs stay in the API (they need the passphrase and the tools), and Edge Functions are not used: no job is small enough to gain from one.
- **Kept drafts** (user decision 2026-12-31): every form keeps what is typed through a refresh, the back button or an ended session, until Save or Discard (`frontend/src/lib/kept-draft.ts`, `useKeptDraft`; `components/kept-input.tsx` for texts saved on leaving the field). In sessionStorage only, per person and tab, cleared at sign-out. The record changes only on Save. A new form must use it; never for a password or a code.
- **Live updates** (step 4 of the Supabase move, 2026-12-31): after every write that worked, `modules/live/` sends a notice ("company X changed", never what changed) over one private Supabase Realtime channel, and `GET /api/live/listenForChanges` (server-sent events, browser sessions only) passes it to that company's open tabs. `lib/live-updates.ts` then loads the open screen again through the normal routes. Browsers never connect to Supabase. A query that refills a form each time it loads must be listed in `FORMS` there, or fill its form only once. If Realtime is down, notices still reach the browsers of the same API process. Test: `test:live`.
- **Supabase Auth** (user decision 2026-12-31, backend `modules/identity/`, `SUPABASE_AUTH=on`) checks passwords and keeps passkeys. Only the API talks to it, and it signs people in by email, so every account has one. `User.passwordHash` is always current and is the fallback for an outage, a restored backup or an account not linked yet (`User.authId` empty). Lockout, two-factor codes, recovery codes and sessions stay in this app. Its open sign-up stays off (`DISABLE_SIGNUP=true`). `test:auth` needs an empty database and a throwaway Supabase Auth, never the real one.
- **TOTP** (authenticator app, 6-digit, 30s window, secret encrypted at rest)
- **Recovery codes** (10 single-use, hashes only stored)
- **Passkey / WebAuthn** (fingerprint / face / security key; works on localhost; stores public key + credentialId)

---

## 15. Centralised content & reusable UI

Every label, message, validation string and piece of report boilerplate lives in `packages/content`:

| File | Holds |
|---|---|
| `labels.json` | Screen titles, field labels, button text, table headers |
| `messages.json` | Toasts, confirmations, empty states, API error-code text |
| `validation.json` | Validation messages, referenced by key from zod schemas |
| `report-text.json` | Distribution + retention notices, severity band definitions, status meanings, closure criteria paragraph, disclaimer |
| `enums.ts` | Severity, status, remediation priority, round kind: value + labelKey + colour token |

**Keys are typed — a wrong key is a compile error.** A lint rule fails the build when a literal user-facing string appears in a component.

Forms and tables are rendered from config objects: `{ fieldName, controlType, labelKey, validationKey }`. Adding a field is one config entry.

Pages import only from `packages/ui`: `DataTable`, `FormField`, `TextInput`, `MarkdownEditor`, `Select`, `DatePicker`, `Card`, `Tabs`, `Modal`, `ConfirmDialog`, `Badge`, `FileDrop`, `Toast`. Plus product-specific wrappers: `SeverityBadge`, `StatusBadge`, `CvssCalculator`, `HistoryStrip`, `EvidenceTile`. Loading uses `Skeleton` + button spinner; feedback uses `Alert` + toast; confirmations use `Dialog` + `AlertDialog`.

---

## 16. Design system (from `Security-report-template.html`)

**Brand accent:** `#2F5BFF` (change `--accent`)

**Severity palette** (used in pills, bars, score fills):
- Critical `#C81E4A` · High `#F08A3C` · Medium `#F4CC4A` · Low `#7FB2EC` · Informational `#B8BFCA`

**Status pill tokens:** `st-confirmed`, `st-failed`, `st-closed`, `st-reopened`, `st-none`

**Semantic:** `--ok: #1E7F4F`, `--reopen: #7A3FD1`

**Neutrals:** `--ink`, `--ink-2`, `--muted`, `--line`, `--panel`, `--soft`, `--grey`, `--paper`

**Fonts:**
- Body — Inter 400/500/600
- Display — Space Grotesk 500/600/700
- Mono — JetBrains Mono 400/500 (commands, labels, CVSS vectors)

**Layout tokens:** A4 page = 794 × 1123 px at 96 dpi. Grid utilities `.grid-2`, `.grid-3`, `.grid-5`. Panels `.panel` (radius 16), cards `.card` (1px line + radius 16), soft blocks `.soft`. Pills `.pill` (radius 999).

When porting the template CSS into `packages/report`, keep the token names (`--accent`, severity vars, `sev-*` + `st-*` classes) — they're already referenced across the report.

---

## 17. Build phases (≈12 weeks part-time, solo)

| Phase | Scope | Est |
|---|---|---|
| **0. Report spike** | Port the HTML + CSS into `packages/report` with sample data; prove header, footer, page numbers and two-pass TOC | 1 week |
| **1. Foundation** | Monorepo, Prisma schema, auth (password + TOTP + passkeys + recovery), content package, UI kit, lint rules | 1.5 weeks |
| **2. Engagements & findings** | Engagement screens, finding editor, evidence upload, CVSS calculator | 3 weeks |
| **3. Report from live data** | View model, preview, validation checks, issue & lock | 2 weeks |
| **4. Retests** | Start retest, carry-forward, status history, matrix, diff | 2.5 weeks |
| **5. Supporting modules** | Coverage checklist, library, roadmap editor, audit log, backup | 2 weeks |

**Acceptance test for Phase 3:** regenerate the DMVIC Motor v1.0 report from the tool and compare it page-by-page with the existing PDF.

### Release plan
- **v1** — all 17 screens, full finding lifecycle, rounds + locking, history + matrix + compare, PDF report in the new design
- **v2** — finding + coverage import/export, correction rounds with change notes, backup scheduling
- **v3** — scanner imports (Burp, Nuclei, Nmap), evidence redaction, CVSS v4.0, local LLM drafting help

---

## 18. Open decisions (do not assume these are settled)

- Add `Risk Accepted` as a 9th status
- Add `Partially Fixed`, or keep partial fixes as `Retest Failed` with a lower score
- Retest report format: full report regenerated each round (default) or short retest-only report
- Version labels on the report: `R1, R2` or `1.1, 1.2`
- Default roadmap timelines: 7 / 30 / 90 days
- Ownership: employer tool (SwiftAnt) or personal product (demo data only)
- Visual direction for the new report design and the application UI
- Is the 162-case checklist imported from a sheet or entered in the tool?
- Confirm the two-pass TOC render in the Phase 0 spike

When the user's request bumps into any of these, **ask** rather than picking silently.

---

## 19. Working conventions for Claude

- **Do not invent features** beyond the specs. If something is not in the two `.docx` files or this CLAUDE.md, ask.
- **Backend edits go on the `backend` branch, frontend on `frontend`, nothing to `main` without the user's yes.** Confirm which branch you're on before you start a change.
- **Follow the conditional-rendering rule** in every report component: no empty boxes, no "N/A".
- **Never hardcode user-facing strings** in components — put them in `packages/content` with a typed key.
- **Never return display text from the API** — return codes, map them on the frontend.
- **Never store derived values** (counts, tiles, coverage tables, evidence register, figure numbers, TOC, retest table). Derive at render.
- **Escape all finding text on output.** Treat snapshots as potentially-live payloads.
- **Keep `data/` out of Git**, and anything that could carry client data too.
- **Treat issued rounds as read-only** — writes must return `ROUND_LOCKED`.
- **CVSS score is always computed from the vector**; never let a user type the score directly.

---

## 20. Quick reference — files in this folder

| File | Use when |
|---|---|
| `Security Report Manager product guide and business logic.docx` | You need the business rule, workflow stage, screen list, release plan |
| `Security Report Tool technical spec.docx` | You need the exact table/field, API route, phase scope, security control |
| `Security-report-template.html` | You need the report structure, class names, CSS tokens, or the exact 118-page layout |
| `Security Report Manager app UI - Light.html` | You need to see a specific screen frame — open in a browser; 1440 px light-theme mockups for all 50 views |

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

- It is growing into the tester's whole workbench (user decision 2026-12-30): intake, planning, API testing, terminal, scans, findings, report and retests, release by release in `Docs/master-plan.md`. Not included for now: a proxy that replaces Burp Suite, denial-of-service, phishing, malware or evasion tools, and automatic exploitation without a person.
- Local use binds to `127.0.0.1`. The live site is the Docker group `security-report` (backend `deploy/`, `docker-compose.yml`: api, web/Caddy) next to the Supabase group, whose data it shares with development (step 6 of the Supabase move, 2026-12-31): the API reaches Postgres through the Connection-Pooler in transaction mode (`DATABASE_URL`), and migrations and pg_dump directly (`DATABASE_DIRECT_URL`). Its settings are one file on the PC (`deploy/env.example`, repository variable `LIVE_ENV_FILE`), never GitHub secrets. It is reached online through Tailscale Funnel (no domain; user decision 2026-12-23): `web` is published only on 127.0.0.1:8080 and `tailscale funnel --bg 8080` makes it https://srikanth-lap-1.tail3bb3e1.ts.net (`/` app, `/api` API); with a Cloudflare domain the `cloudflare` profile adds a tunnel instead. The running copy is built from `D:\Security Report Manager\Server\app\{backend,frontend}` (git archives) with its own `.env`. GitHub Actions: `ci.yml` checks on every push/PR of both branches; `deploy.yml` (backend branch, self-hosted runner `security-report-deploy`) runs once `DEPLOY_ENABLED` is true. **Web app on Vercel** (user decision 2026-12-23): https://securityreports.vercel.app (Vercel project `securityreports`, built from the frontend repo root by `vercel.json`); `middleware.ts` proxies `/api/*` on the same origin to the env var `API_ORIGIN` (the API behind its tunnel host), answering `API_NOT_CONFIGURED` until it is set; it also sends the visitor's address (`X-Security-Report-Client-Ip`) with the shared key `SECURITY_REPORT_PROXY_KEY` (same value in Vercel and the server stack), which Caddy trusts only with that key, so `req.ip` is the visitor; the API's `SITE_HOST` must be `securityreports.vercel.app` for passkeys. The frontend `ci.yml` `vercel` job deploys after a green push once the `VERCEL_*` secret/variables exist.
- Several companies can share one instance, each with its own people and data (user decision 2026-12-22). Two roles, owner and member. Manager approval is an optional record, never a login or a gate (user decision 2026-12-30). No billing, no open sign-up.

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
  data/         SQLite file, evidence, issued PDFs — git-ignored
```

`packages/shared` is imported by both apps so a field's type and validation rule exist once.
`packages/report` renders to a typed view model → static HTML, which the API feeds to Chromium for the PDF and the web app shows as live preview. It lives in the backend repo only (the frontend repo's stale classic copy was deleted 2026-12-23); the web app shows the report through `GET rounds/:id/getReportHtml`, never by importing it.
`data/` never enters Git.

**Not in v1:** scanner imports (Burp/Nuclei/Nmap), ticketing integration, Word output, cloud sync.

**Companies** (user decision 2026-12-22): every company-owned table has `organizationId`, filled in and enforced by Postgres row-level security (migration `companies`). `PrismaService` runs each query as the role `security_report_app` for the signed-in company and throws without one; `SystemPrisma` sees everything and is only for accounts, startup jobs, backups and the audit log. A new company-owned table needs the column, a policy and an entry in `src/prisma/company-tables.ts`; `pnpm --filter @security-report/api test:isolation` (empty throwaway database) fails if one is missing. Routes are limited with `@Access('owner' | 'host' | 'hostOwner')`. The host company runs the instance: it alone has backups, running enumeration tools on the server, and inviting companies. People join by one-time links (`/join#token`, 7 days, only a hash stored) or by asking on `/signup` (`AccountRequest`, no access and no `User` row until an owner approves; 30 days, at most 50 waiting): both in Settings → People (owners) and Settings → Companies (host owners). API: backend `modules/organizations/`. **Overview data**: the dashboard, clients, engagements and search screens load `GET dashboard/getPortfolio`, `getDraftAlerts` and `searchFindings`; never add a request per engagement.

**Added (user decision, 2026-12-20):** an engagement **Enumeration** tab (record, import nmap/nuclei/httpx/subfinder/Burp output, and run built-in DNS/HTTP/TLS/path checks or installed tools against scope assets only — exclusion notes block a target) and a **Checklists** builder (`/checklists`; only the company's own checklists: the built-in OWASP Top 10, API Top 10 and PTES checklists were removed, user decision 2026-12-23) that applies test cases to Coverage, one per enumerated item where an item says so. API: backend `modules/recon/`. **Evidence redaction** (v3 item, built 2026-12-20): Redact on an editable image tile opens `components/finding/redact-dialog.tsx` (black box or pixelate, burned into a new PNG/JPEG); `POST /evidence/redactEvidence/:id` replaces the file, sets `redactedAt`, and overwrites + deletes the original. **Scanner findings import** (v3, built 2026-12-20): Findings tab → Import from scanner (`pages/engagement/scan-import-dialog.tsx`); `POST /rounds/:roundId/previewScanImport` (multipart, writes nothing) then `POST /rounds/:roundId/importScanFindings` creates kept candidates as **Potential** — scanner severity is never the report severity: the nuclei CVSS vector is used when present, otherwise the score is 0.0 until the tester sets a vector. API: backend `modules/scan-import/`. **Backup** (simplified 2026-12-21 at the user's request): Settings → Backup is one card (save-to folder path + passphrase + Back up now) and a history list of the archives in that folder; the folder is remembered (`BackupSchedule.directory`, null = the user Downloads folder (else `<root>/data/backups`); a Browse button opens a native Windows folder dialog via `POST backup/pickBackupFolder`). The schedule / automatic-backup UI and the due banner were removed; the backend schedule and DPAPI auto mode still exist but are off by default and have no UI. API: `POST backup/createBackup {passphrase, directory}`, `GET backup/getBackupSchedule` (gives `directory`, `defaultDirectory`), `GET backup/listBackups`. **Finding + coverage import/export** (v2, built 2026-12-20): Coverage tab → Export CSV / Import CSV (`pages/engagement/test-case-import-dialog.tsx`, loose header matching, formula-guarded cells — this answers the 162-case-sheet open decision as "import from a sheet"); Findings tab → Export findings (JSON bundle of each finding's latest snapshot text, no evidence) / Import findings (as Potential, new codes). API: backend `modules/transfer/`. **Roadmap board** (user decision 2026-12-21): the Roadmap tab is a Jira-style board under a title card — one card per bucket column (sized to its content, stretched only while dragging), horizontal scroll, drag action cards and findings between columns, named actions (`RoadmapItem.title`), Fix within dropdown. Besides P0–P2 (suggested from severity) the tester can add columns P3–P9 with a name (`RoadmapBucket.label`); the PDF roadmap page prints them after P2. **Report templates** (user decision 2026-12-23: SwiftAnt only): the PDF is the SwiftAnt security report (`swiftant`: US Letter, flowing pages, components in backend `packages/report/src/components/swiftant`, text in `packages/content/src/swiftant-report.json`). The classic, executive, sidebar and swiss templates and their code (classic page components, `REPORT_CSS`, the CSS layers, fixed-sheet printing) were removed; do not bring them back. Settings → Report templates (`pages/settings/templates.tsx`) shows the one SwiftAnt card ("In use" badge with a tick); the setting and API stay (`AppSetting` `report.template`, `GET reportTemplates/getReportTemplate`, `PUT reportTemplates/setReportTemplate`, `GET reportTemplates/getTemplatePreview/:template`) so a template can be added later. An issued PDF keeps the look it was issued with. **Settings → Security** (user decision 2026-12-22): sign-in features moved out of Account into `/settings/security` (`pages/settings/security.tsx`): a security checkup (2FA, passkey, recovery codes left, other sessions), sign-in methods (a row shows Add when the method is not set up and View when it is; View opens a bottom sheet with the details and Add new / actions at the top right), active sessions (`GET auth/listSessions` gives a hashed `key`, never the session id; `DELETE auth/revokeSession/:key`, `POST auth/revokeOtherSessions`) and sign-in activity (this and the previous sign-in, `User.previousLogin*`). **Delete account** (user decision 2026-12-22) is a card in the Security masonry (with Security checkup, Sign-in activity and Sign-in methods): password, the second factor when 2FA is on (authenticator or recovery code) and the word DELETE; `POST auth/deleteAccount` removes only the account when the company has another owner or the person is a member; the only owner takes the company's data too. The host company's only owner empties every table (back to first-run setup), and is refused while other companies exist. Backup archives on disk are kept. **Correction change notes** (v2, built 2026-12-20): a correction round stores `correctsRoundId`; what changed vs that round (finding fields, narrative, roadmap) is derived on every read by backend `modules/correction/`, never stored — only the tester's per-finding `changeNote` is. Overview tab shows it for a correction round (`pages/engagement/correction-changes.card.tsx`); the report prints "Changes in this version" under Document control only when there is something to list.

**Workspace** (release 1 of the master plan, 2026-12-30): the engagement tab after Overview (`pages/engagement-workspace.tab.tsx`; API backend `modules/engagements/workspace.*`, schemas `packages/shared` `workspace.schema.ts`, in both repos): stage (`Engagement.stage`, moved by hand; issuing sets `issued`, starting a retest sets `retest`), intake list, authorizations, contacts and documents (`FileBlob` kind `document`, always served as a download). None of it is printed. Authorization is optional: without a valid one the Workspace and Enumeration tabs show a warning and nothing is blocked. A new engagement gets the standard intake items and 12 PTES phases (`STANDARD_INTAKE`, `STANDARD_PHASES`); the test window and operator may be empty until the round is issued. API tokens cannot reach these routes.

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

**Decided 2026-12-30:** `Risk Accepted` becomes the 9th status (built in release 8 of the master plan).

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

**Navigation:** floating top navbar for the global group (the older mockup's sidebar is superseded by `security-report-ui.html`); inside an engagement, a round selector at the top plus tabs for engagement and round screens. An issued round opens every round screen in **read-only** with a clear locked marker.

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
- Every `Confirmed`, `Closed`, `Retest Failed` snapshot has ≥1 evidence file, and each file is in blob storage (encrypted, never a plain file on disk) with bytes matching its hash.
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
- Deleting a round or finding that appears in an issued round is **not possible**. A draft-only finding can be deleted. **An engagement can always be deleted** (user decision 2026-12-21), issued rounds included: the cascade removes its rows and the API unlinks its evidence files and issued PDFs; delete is a red trash icon in the engagement header, shown on the Overview tab only, before the round selector (user decision 2026-12-21; the Danger zone card was removed), and its confirmation warns when issued reports will go.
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

## 16. Design system

The app and the PDF each have one palette, intentionally different:

- **App palette** — drives the on-screen chrome (dashboard, forms, tables). Lives in `frontend/src/styles/palette.css`: one palette, light and dark.
- **Print palette** — drives the generated PDF. Lives in `packages/report/.../print.css` (ported from `Security-report-template.html`). Vivid severity colours for paper.

### App palette

One palette, given by the user on 2026-12-31. It replaced the ten switchable ones: do not add another, or a picker. The report keeps its own colours: the user will give those codes.

| Name | Colour | Main use |
|---|---|---|
| Olive | `#3D4A2F` | main button, active tab, links; a step darker: header, security map, sign-in panel |
| Sage | `#7C8A5B` | lines, progress, Medium |
| Peach | `#FFD8BF` | softened: High, warnings, marks on dark panels |
| Cream | `#FFF4E9` | page (paler), text on dark |
| Earth | `#6A4C3B` | Critical (light), small accents |
| Mist | `#E1EDD5` | softened: neutral badges, Low |

**Quiet, professional, luxurious, not fancy** (user decision 2026-12-31, after a bolder version was "too much"): pages, cards, stat tiles, chips and table heads are pale neutrals; colour marks only the main action, severity and state. No background shapes, coloured tiles or decoration for its own sake.

Other values in `palette.css` are lighter or darker steps of these; dark puts them on a near-black olive. Colours are set only there, and its header lists the tokens; never write a colour code in a component. Exceptions: the favicon, the logo files and third-party logos. `.chip` is the box behind an icon, initials or a step number; `.note` is a warning or error alert. `.security-map` is a dark panel in both themes: it wears the dark tokens. `.app-header` and `.stat-tile` (`globals.css`) re-point the shared tokens to the header and stat-tile colours. Every text and fill pair is at least 4.5:1; `e2e/16-art.spec.ts` checks every screen in both themes.

### Illustrations and 3D: few, and never the same one twice

User decision 2026-12-31: an illustration or 3D scene shown on one screen is never shown on another. `e2e/16-art.spec.ts` (API mocked by `e2e/mock-api.ts`: `playwright test 16-art --no-deps`) fails on a repeat.
- **Empty states**: only a message that fills the whole page has a drawing (`art` on `EmptyState`, a name from `components/art/drawings.ts` used once): fine lines on one pale shape, still. Inside a card an empty state is text alone.
- **Sign-in screens**: each passes its own `art` to `AuthLayout` (`components/auth-art.tsx`).
- **3D** (`components/three`): `Stage` is the shared base; the scenes are `globe` (dashboard), `garden` (client), `cell` (engagement overview) and `slabs` (sign-in). A new 3D screen gets a new `Stage` subclass, matt and in muted colours.

**No text can be selected** (user decision 2026-12-31), tables, cards and code included; only fields can, for typing. A value people need elsewhere gets a copy button. **Scrollbars** never sit over other content: an area that reaches past its card uses `scrollbar-hide`. Both are checked on every screen by `e2e/18-scroll-select.spec.ts`.

A screen's main action (Button `variant="default"`) is solid primary (`.btn-primary`); every other button is card-coloured with the border. Give the default variant to one action per card.

**No rings anywhere; buttons, cards, fields, tables, menus and snackbars share one thin border** (`border-border`; user decision 2026-12-29), and a table header its own band (`bg-th`). A box inside a card is `.tile`: card-coloured with that border; the selected one of several has a primary border. Every icon-only button except the main action is the same bordered box as the back button; `bare` is only for a button inside an input field (user decision 2026-12-29). A selected tab, toggle or menu section is filled with the main button colour (`--btn`), a selected page number is solid primary, and an empty state is card-coloured with the border. Menus and toasts are `.floating` (the same border). On an engagement tab the buttons go in `HeaderActions` (title section, right end, before the round selector); search and filters stay with the table. Hover (user decision 2026-12-29): a card stays white; what is inside it (`.tile`, table rows) and every button takes a light tint (`--tint`, a lighter step in dark; the main action a darker primary), and in light the fills and fields on a hovered tile turn white. Cards stay still on hover: no 3D, no lift. Buttons are flat at rest; a hovered button, tile, table row or tab gets `--shadow-lift`.

Focus: a control is shaded, a field turns white (dark: lighter) and its border darkens, never a shadow; an outline only in forced-colors mode. After changing `tailwind.config.ts`, restart the dev server: it keeps the old colours. Severity always has its name beside its colour. Tokens are stored as RGB channels and mapped in `tailwind.config.ts`.

Charts use the severity fills, `--chart-crit/high/med/low`, with card-coloured gaps between neighbours.

Shadows: none at rest, anywhere; one soft `--shadow-hover` while the pointer is on a card, menu or toast, and the smaller `--shadow-lift` on whatever answers a hover (button, tile, table row, tab), never on the header, breadcrumb or a disabled control (user decision 2026-12-29). The rule at the end of `globals.css` adds it to `.surface`, `.floating` and `.shadow-card`; never write a one-off shadow. Badges use the severity fills, `tone-ok` for closed or passed, `tone-pur` for reopened, `--fill` for neutral states; a count of 0 is quiet (`components/ui/badge.tsx`; severity/status → tone map in `lib/status.ts`).

### Print palette (unchanged — matches `Security-report-template.html`)
- Critical `#C81E4A` · High `#F08A3C` · Medium `#F4CC4A` · Low `#7FB2EC` · Informational `#B8BFCA`
- OK `#1E7F4F` · Reopen `#7A3FD1`
- Status tokens: `st-confirmed`, `st-failed`, `st-closed`, `st-reopened`, `st-none`

### Shared across both palettes
**Fonts:** Body — Inter 400/500/600 · Display — Space Grotesk 500/600/700 · Mono — JetBrains Mono 400/500 (commands, round labels, CVSS vectors, short codes).

**App chrome** (from `security-report-ui.html`; build rules in `security-report-ui-prompt.md`): no sidebar. A floating top navbar inside the 1200px container — text wordmark `Security.Report`, grouped nav (Dashboard · Clients · Library), search (opens the Ctrl K command center — `components/command/`; add new actions and their key chords to `commands.ts`), theme toggle, avatar. Settings and Sign out live only in the profile menu. Every sub-page starts with an outline back button naming its parent, then the breadcrumb (`<Page>` in `components/page.tsx`). Engagement screens share one header card (name, round selector, tab row). Every corner is a **squircle** (user decision 2026-12-21: no circular-arc or square corners): `globals.css` sets `corner-shape: squircle` where supported and `--sq` (1.6, else 1) scales the radius tokens, so use the `rounded-*` tokens, not `rounded-[Npx]`. Base radius scale: badge 9px · button/nav link 10px · input 12px · alert 14px · navbar 16px · card/dialog 18px · hero card 22px. Controls 40px high (small 34px). Fonts are self-hosted (`@fontsource`). Icons are animated Hugeicons (`@hugeicons-animated` shadcn registry, needs `motion`) in `components/icons/animated`, re-exported by name from `components/icons/index.tsx`, which every screen imports instead of an icon package; they animate when their control is hovered/focused, an icon outside a control animates when its section (list row, table row, alert, status block, card) is hovered, and a click replays the animation (user decision 2026-12-21) and render at 1.2x (`ICON_SCALE`). Loaders are parametric curves (`components/math-loader.tsx`); toasts and the snackbar run on `sonner`. UI strings live in `packages/content/src/ui/*.ts`. `/kit` shows every shared component. Motion (every action animates; reduced-motion respected) lives in `frontend/src/styles/motion.css` — follow the `motion-system` skill in `.claude/skills/`. Wheel scrolling glides (`lib/smooth-scroll.tsx`, Lenis; user request 2026-12-28) but has no elastic / rubber-band overscroll (added then removed at the user's request, 2026-12-22); touch, keyboard and scrolling areas inside the page stay native. **3D** (user request 2026-12-28): `components/three/scene.tsx` shows an interactive three.js scene, downloaded only when first shown, that draws only while on screen; `SecurityMap` (`components/home/security-map.tsx`) puts each screen's own scene beside a headline and the most urgent items on the dashboard and the client page (one mark per engagement) and the engagement Overview (one per open finding). A mark's colour is always a severity token from real data, and everything in the scene is also there as text and links. Stat cards and empty states turn towards the pointer (`data-tilt="degrees"`, `lib/tilt.ts`; `.tilt-pop` floats a child above its card); do not tilt cards that hold tables or forms. Buttons stay flat: their 3D was removed (user decision 2026-12-29). **Page changes** cross-fade (`lib/page-transition.tsx`); register a new screen's path in `App.tsx` so its file is loaded first. **Uploads** pass `onProgress` to `api.upload` and show in the toast (`providers/upload-toast.tsx`). The profile menu shows this device (LAN IP from `GET /auth/getCurrentUser` `lanAddresses`, app address, browser, system, screen, time zone, language) and this sign-in (signed in, last active, session end, previous sign-in time and browser/IP from `User.previousLogin*`, active sessions).

Settings: the section list is sticky below the navbar while the section scrolls. The profile photo is the control: no photo → hover shows Upload, click picks a file; with a photo → click opens it in a dialog with Upload and Delete (no buttons beside it). **Page zoom**: none; the app renders at the browser zoom (the earlier 90% `html { zoom }` was removed, user decision 2026-12-22, because it broke the theme reveal and floating layers). **Fluid scale** (2026-12-21, `globals.css`): `--page-gutter` (16–32px), `--fs-hero` / `--fs-title` / `--fs-stat` are `clamp()` values; `PageHeader`, `StatCard` and the app shell use them. Every card has one inner padding (user decision 2026-12-21): `--card-pad` = 14px, Tailwind `p-card` / `px-card` (SectionCard, Card, CardHeader/Content/Footer, stat cards, engagement header, roadmap buckets, evidence tiles); the section header shares that inset. Only one loader shows at a time: on-screen loaders (spinners, page/job loaders, skeletons) register via `lib/loader-presence.ts` and the global loading line (a 2px bar along the top edge that never blocks the page, `components/api-loading-overlay.tsx`) hides while any is mounted. Body text wraps long tokens (`overflow-wrap: break-word`); headings balance. Navbar links go icon-only below `lg` (labels again on phones); dialogs use `100dvh` and 12px side margins on phones; every `Sheet` is a bottom sheet (centred, max 880px wide, max 88dvh tall, drag-handle bar, rises from the bottom; user decision 2026-12-21); a sheet has one close button, built in at the right end of its title row, with the sheet's own actions (Add, Save, Delete…) just before it, so never put a Close/Cancel button in `SheetActions` (user decision 2026-12-22); toolbar filters are `w-full sm:w-[Npx]`.

**Layout rules** (2026-12-21): the gap between cards is 12px on every screen (`--section-gap`, `gap-[var(--section-gap)]`, `CARD_GAP` in `Masonry`; user decision 2026-12-22), never a one-off gap; every card is as tall as its content, and multi-card areas leave no holes (user decision 2026-12-21, replacing the earlier stretch-to-fill rule): the dashboard is a measured masonry (`components/ui/masonry.tsx`, `minColumnWidth` 460): each card is measured and the cards are shared out so the columns end closest together and cards switch columns (animated) when their heights change; a card that renders nothing takes no space; Round status is a small card in it (2 rows of 3 stat tiles); never stretch a card or grow its tiles to fill height; a dashboard card list shows 2 rows (Coverage progress 5, OWASP heatmap 3, `CappedList max`), then the total count as a text link ("View all 12") that opens every row in a bottom sheet (`components/home/capped-list.tsx`; user decision 2026-12-21); long lists scroll inside the card (`card-scroll`, 22rem). Any group of 3+ independent cards with different heights uses `Masonry` too (Settings → Security, search results), never rows of paired cards, which leave a hole under the shorter card (user decision 2026-12-22). Side-by-side sections use a wrapping flex row with flex-basis (e.g. `flex-[3_1_520px]` + `flex-[2_1_320px]`) so a hidden card leaves no gap and its neighbour takes the width; card wrappers carry `empty:hidden`. Tile and stat grids use auto-fit columns (`grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))]`, stats `auto-fit … 190px`), not fixed column counts. A card with nothing to show is left out (read-only views especially); an editable list keeps its empty state so the tester can add. Tabs (`components/ui/tabs.tsx`) are a segmented track: card-coloured track, active tab a filled primary pill that glides between tabs (`lib/use-sliding-indicator.ts`, also the navbar line and toggle groups) (`variant="plain"` for vertical navs; the engagement header keeps its grey track). Info alerts are card-coloured with a tinted icon chip, never a grey block on the page. Table row actions (edit / delete / open / row menu in the last cell) carry `row-actions` (header `row-actions-head`): the column takes no width, so neighbouring columns use the space, and the actions float over the row's right end only on row hover or focus, or while their menu is open (a normal visible column on touch screens; user decision 2026-12-21). Buttons are icon-only everywhere (user decision 2026-12-21): `size="icon"`/`"icon-sm"` with `aria-label` (the label is the screen-reader name and the hover text); delete/destructive buttons keep a red icon where the variant is `destructive`; Save = `Check`, Edit = `Pencil`, Cancel/Close = `X`, Delete = `Trash2`, Add = `Plus`; while loading the loader replaces the icon. **Hover text** (user decision 2026-12-23): there are no tooltips and no `title` hover text anywhere. An icon-only control names itself inline: on hover / keyboard focus its name opens beside the icon as a pill over the content (`components/ui/reveal-text.tsx`; user decision 2026-12-28), so the control keeps its size and nothing moves; the pill, icon and text all follow one spring value, `--rv-p` in `globals.css`; `Button` does this for every `size="icon"`/`"icon-sm"` from its `aria-label` (`label="…"` overrides, `label={false}` opts out), and a non-`Button` icon control adds `REVEAL_GROUP`, `data-reveal` and `<RevealText>` (`direction="below"` under a picture). The pill is as wide as its text and opens on the side with room. Text longer than its room (20rem at most) ends in an ellipsis and scrolls to its end and back while hovered (`rv-marquee` in `motion.css`; reduced motion keeps the ellipsis). Reveal controls do not lift on hover. Open state is `data-rv-open`, set by one document-level controller in `reveal-text.tsx` from real pointer movement and keyboard focus, never CSS `:hover` (a growing control moved its row or card, slipped from under the pointer and flickered); style open text with `group-data-[rv-open]/rv:`, and `Masonry` keeps cards in their columns while one is open. CVSS calculator letters reveal their full value name the same way. Checked on every screen by `e2e/12-hover-text.spec.ts`. **Floating lists open below** (user decision 2026-12-23): every Select list, date-picker calendar, Popover and DropdownMenu opens under its field or trigger, never flipped above; with too little room below, `components/ui/floating.ts` first scrolls the field up, and Radix menus/popovers default to `side="bottom"` and scroll their trigger up on open (`components/ui/open-below.ts`), flipping only when even a centred trigger leaves too little room. **Select type-to-select**: typing on a closed Select picks the match, on an open one highlights it (label start, then word start, then anywhere). **Usernames** are lowercase letters, dots and hyphens only (sign-up form filters as typed, API `FirstRunSchema` regex). Exceptions that keep text: the sign-in / sign-up / password-reset forms, menu items, tabs, pagination and `variant="link"`. There is no Cancel button anywhere (user decision 2026-12-22): a page editor leaves with its Back button, a dialog or sheet with its one built-in close X at the right end of the title row (`DialogHeader` has it; `close={false}` hides it while the dialog must not be dismissed, e.g. unsaved recovery codes), and `ConfirmDialog` puts its X after the confirm button; only in-place row edits and running-job cancel keep their own control. Action buttons (save, submit, confirm, back/continue, issue) sit at the top right on the title row, never in a bottom footer (user decision 2026-12-21): `DialogFooter` and `SheetActions` render into the header via `components/ui/action-slot.tsx` (a moved submit button is linked back to its form with the `form` attribute), `ConfirmDialog` puts them beside its title, and page cards pass them as the `SectionCard` `action` / `PageHeader` `actions`. Every table is paged (user decision 2026-12-21): 10 rows by default, Settings → Audit log style footer (rows per page 10/20/50/100, "1–10 of 42", numbered pager) from `components/ui/table-pager.tsx` — wrap a table in `<PagedRows rows resetKey>` or use `usePaged` + `<TablePager>`; the footer always shows (user request 2026-12-28); only the rows-per-page select is left out while every row fits on 10. Panels inside a page are `.surface` cards (`Card`/`SectionCard`, 18px radius); `bg-muted` is only for wells inside a card.

**Phones** (user request 2026-12-22): below 640px the main menu is a row of labels under the logo; Settings sections, engagement tabs and narrative sections become one `Select`; `Table` turns every row into a block of "label value" lines (`.stack-table` in `globals.css`, labels copied from the header by `use-stack-labels.ts`; tablets up to 1023px get the same blocks, two values to a line where the table itself is 560px or wider), so use `Table` and never a bare `<table>`; stat cards are two per row; `FieldGrid` is one column; the breadcrumb is hidden where there is a back button. A card that fails to load shows its reload button at the top right of the card's title row (`ErrorState` inside a `SectionCard`; user decision 2026-12-22). `e2e/10-phone.spec.ts` checks every screen, dialog and sheet at 390px.

**Print chrome** (from `Security-report-template.html`): A4 page = 794 × 1123 px at 96 dpi. `.panel` + `.card` 16 px radius, grid utilities `.grid-2`/`.grid-3`/`.grid-5`. Keep token names intact when porting.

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
| `Security Report Manager app UI - Light.html` | Superseded for visuals by `security-report-ui.html`; still useful as the original screen inventory |
| `security-report-ui.html` + `security-report-ui-prompt.md` | **Current UI source of truth** (v2, matte black): every screen and component in light and dark, plus the frontend build rules |

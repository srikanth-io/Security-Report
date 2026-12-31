# Connect an AI agent (MCP)

The API has an MCP server at `/api/mcp` (Streamable HTTP). Any AI client that speaks MCP can read engagements and record findings, evidence, retest results, narrative and roadmap in them.

| Where | Address |
|---|---|
| Development, on this PC | `http://127.0.0.1:3001/api/mcp` |
| Docker stack, on this PC | `http://127.0.0.1:8080/api/mcp` |
| Online (Tailscale Funnel) | `https://<machine>.ts.net/api/mcp` |

## 1. Make a token

An agent signs in with an API token that belongs to one account. It is shown once; only its hash is stored. Make one in the app under Settings → API tokens, or on the machine that runs the API:

```
pnpm --filter @security-report/api account:create-token                        # development
docker exec -it security-report-api sh /app/backend/deploy/api-start.sh create-token   # Docker stack
```

- `read` can look only. `write` can also add and change.
- It expires after the days you choose (1 to 365).
- Resetting the account's password deletes its tokens. Settings → API tokens lists and revokes them.

Keep the token out of Git and out of chats.

## 2. Connect the client

**From the app**: Settings → API tokens → Connect an AI app. Pick the app (Claude, Claude Code, ChatGPT and Codex, OpenCode, Cursor, VS Code, Gemini CLI or another), and it makes a token and shows that app's setup, filled in. The same by hand:

**Claude desktop app**: open the downloaded `security-reports-mcp.mcpb`, choose Install, paste the token. The file holds the address of the app it came from, never the token.

**Claude on the web and phone**: Customize → Connectors → Add custom connector, with the online address and the token as a bearer API key. Claude connects from its own servers, so an address on this PC (127.0.0.1) does not work there.

**Claude Code**

```
claude mcp add --transport http --scope user Security-Reports-MCP http://127.0.0.1:3001/api/mcp --header "Authorization: Bearer <token>"
```

**ChatGPT desktop app and Codex** (they share `~/.codex/config.toml`; restart after the change)

```toml
[mcp_servers.Security-Reports-MCP]
url = "http://127.0.0.1:3001/api/mcp"
http_headers = { "Authorization" = "Bearer <token>" }
```

**OpenCode**

```
opencode mcp add Security-Reports-MCP --url http://127.0.0.1:3001/api/mcp --header "Authorization=Bearer <token>"
```

**Gemini CLI**

```
gemini mcp add --scope user --transport http Security-Reports-MCP http://127.0.0.1:3001/api/mcp --header "Authorization: Bearer <token>"
```

**Cursor (`~/.cursor/mcp.json`) and other clients with an MCP settings file** (the key names differ a little per client; VS Code uses `servers` instead of `mcpServers`, with `"type": "http"`)

```json
{ "mcpServers": { "Security-Reports-MCP": { "url": "http://127.0.0.1:3001/api/mcp", "headers": { "Authorization": "Bearer <token>" } } } }
```

**Clients that only start local programs** go through the `mcp-remote` bridge:

```json
{ "mcpServers": { "Security-Reports-MCP": { "command": "npx", "args": ["-y", "mcp-remote", "http://127.0.0.1:3001/api/mcp", "--header", "Authorization:${SECURITY_REPORT_AUTH}"], "env": { "SECURITY_REPORT_AUTH": "Bearer <token>" } } } }
```

**Your own agent**: any MCP SDK with a Streamable HTTP client; send the `Authorization` header with every request.

ChatGPT in the browser, and other web apps that sign in to an MCP server only through OAuth, cannot connect: the server takes tokens only.

## What an agent can do

Read: clients, engagements, findings and their history, evidence, rounds, pre-issue check, matrix, compare, coverage, recon items, library, CVSS score.
Write: clients, engagements, scope, tools, test accounts, incidents, recon items, test cases, rounds, findings, evidence, narrative, roadmap, library.

Never, with any token: issue a report, delete anything, run tools on the server, or reach accounts, people, settings, backups and the audit log. The list of allowed routes is `TOKEN_ROUTES` in `backend/src/modules/auth/api-token.ts`; a route that is not in it is refused.

Every tool calls the normal API routes, so validation, `ROUND_LOCKED`, company isolation and the audit log apply. The audit log shows `[API token: name]` before the browser field.

Evidence through the tool is text or an image up to about 350 KB. An agent with a shell can upload larger files (10 MB) to `POST /api/snapshots/:snapshotId/uploadEvidence` with the same token (multipart: `file`, `caption`, `phase`).

## Before you connect a cloud AI

What an agent reads (unpatched client findings, evidence) is sent to that AI's provider. Check that the client agreement allows it; use a `read` token, a separate account or a local model where it does not.

## Test

`pnpm --filter @security-report/api test:mcp` on an empty throwaway database.

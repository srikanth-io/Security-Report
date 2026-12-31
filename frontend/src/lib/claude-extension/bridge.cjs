// Runs inside the Claude desktop app: passes MCP messages between Claude (one
// JSON message per line on stdin and stdout) and this app's MCP server (HTTP).
// The address and token are the settings the person entered in Claude.
const { createInterface } = require('node:readline');

const url = process.env.SECURITY_REPORT_URL;
const token = (process.env.SECURITY_REPORT_TOKEN || '').trim();
let protocolVersion;

const HELP = {
  401: 'The API token is wrong, was revoked or has expired. Create a new one in Security Report Manager (Settings, API tokens) and enter it in this extension’s settings in Claude.',
  404: 'No MCP server at this address. Check the address in this extension’s settings in Claude.',
  502: 'Security Report Manager is not running.',
};

async function forward(message) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(protocolVersion ? { 'mcp-protocol-version': protocolVersion } : {}),
    },
    body: JSON.stringify(message),
  }).catch(() => {
    throw new Error(`Security Report Manager does not answer at ${url}. Is it running?`);
  });
  const text = await res.text();
  if (!res.ok) throw new Error(HELP[res.status] || `Security Report Manager answered ${res.status}.`);
  if (!text) return; // a notification has no answer
  const answer = JSON.parse(text);
  if (message.method === 'initialize' && answer.result) protocolVersion = answer.result.protocolVersion;
  process.stdout.write(JSON.stringify(answer) + '\n');
}

createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return;
  const message = JSON.parse(line);
  forward(message).catch((err) => {
    process.stderr.write(err.message + '\n');
    if (message.id === undefined) return;
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: message.id, error: { code: -32000, message: err.message } }) + '\n');
  });
});

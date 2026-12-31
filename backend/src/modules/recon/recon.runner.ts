import { spawn, type ChildProcess } from 'child_process';
import { promises as dns } from 'dns';
import * as tls from 'tls';
import type { EnumTool } from '@security-report/shared';
import {
  parseHttpxJsonl,
  parseNmapXml,
  parseNucleiJsonl,
  parseSubfinderJsonl,
  type ParsedItem,
} from './recon.parsers';

// Runs one enumeration tool against one target that the service has already
// checked against the engagement scope. External tools are spawned without
// a shell, with fixed arguments (the target is the only variable), a
// timeout, and an output cap. Built-in tools need nothing installed.

export const RUN_TIMEOUT_MS = 10 * 60_000;
const OUTPUT_CAP = 400_000;
const HTTP_TIMEOUT_MS = 10_000;
const UA = 'Security-Report-Manager/enumeration';

export type RunResult = { items: ParsedItem[]; output: string; exitCode: number | null };

export type TargetParts = { host: string; url: string };

/** Accepts a host, host:port or URL. Returns the bare host and a base URL. */
export function splitTarget(raw: string): TargetParts | null {
  const s = raw.trim();
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`);
    if (!u.hostname) return null;
    return { host: u.hostname.toLowerCase(), url: `${u.protocol}//${u.host}` };
  } catch {
    return null;
  }
}

type External = { bin: string; args: (t: TargetParts) => string[]; parse: (out: string, t: TargetParts) => ParsedItem[] };

const EXTERNAL: Partial<Record<EnumTool, External>> = {
  nmap: { bin: 'nmap', args: (t) => ['-sV', '-T3', '--top-ports', '1000', '-oX', '-', t.host], parse: parseNmapXml },
  subfinder: { bin: 'subfinder', args: (t) => ['-d', t.host, '-silent', '-oJ'], parse: parseSubfinderJsonl },
  httpx: {
    bin: 'httpx',
    args: (t) => ['-u', t.url, '-json', '-silent', '-title', '-status-code', '-tech-detect', '-web-server'],
    parse: parseHttpxJsonl,
  },
  whatweb: { bin: 'whatweb', args: (t) => ['--log-json=-', '-q', '-a', '1', t.url], parse: parseWhatweb },
  nuclei: { bin: 'nuclei', args: (t) => ['-u', t.url, '-jsonl', '-silent', '-nc'], parse: parseNucleiJsonl },
};

function parseWhatweb(out: string): ParsedItem[] {
  const items: ParsedItem[] = [];
  const rows: any[] = [];
  for (const line of out.split(/\r?\n/)) {
    const s = line.trim().replace(/^\[|\]$/g, '').replace(/,$/, '');
    if (!s.startsWith('{')) continue;
    try {
      rows.push(JSON.parse(s));
    } catch {
      /* skip */
    }
  }
  for (const r of rows) {
    for (const [name, p] of Object.entries<any>(r.plugins ?? {})) {
      if (['IP', 'Country', 'Title', 'HTTPServer', 'UncommonHeaders'].includes(name) && !p?.string) continue;
      const v = [name, ...(p?.version ?? [])].join(' ');
      items.push({ kind: 'tech', value: v, detail: [r.target, ...(p?.string ?? [])].filter(Boolean).join(' · ') });
    }
  }
  return items;
}

/** Which external tools are on PATH. Checked once per process, refreshed on demand. */
let available: Partial<Record<EnumTool, boolean>> | null = null;
export async function toolAvailability(refresh = false): Promise<Record<EnumTool, boolean>> {
  if (!available || refresh) {
    const entries = await Promise.all(
      Object.entries(EXTERNAL).map(async ([tool, def]) => [tool, await onPath(def!.bin)] as const),
    );
    available = Object.fromEntries(entries);
  }
  return {
    'builtin-dns': true,
    'builtin-http': true,
    'builtin-tls': true,
    'builtin-paths': true,
    nmap: !!available.nmap,
    subfinder: !!available.subfinder,
    httpx: !!available.httpx,
    whatweb: !!available.whatweb,
    nuclei: !!available.nuclei,
  };
}

function onPath(bin: string): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = spawn(process.platform === 'win32' ? 'where' : 'which', [bin], { stdio: 'ignore', shell: false });
    probe.on('error', () => resolve(false));
    probe.on('exit', (code) => resolve(code === 0));
  });
}

/** Handle for a run so the service can cancel it. */
export type RunHandle = { done: Promise<RunResult>; cancel: () => void };

export function startRun(tool: EnumTool, target: TargetParts): RunHandle {
  const ext = EXTERNAL[tool];
  if (ext) return runExternal(ext, target);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), RUN_TIMEOUT_MS);
  const done = runBuiltin(tool, target, ctrl.signal).finally(() => clearTimeout(timer));
  return { done, cancel: () => ctrl.abort() };
}

function runExternal(def: External, target: TargetParts): RunHandle {
  let child: ChildProcess | null = null;
  const done = new Promise<RunResult>((resolve, reject) => {
    let out = '';
    let err = '';
    child = spawn(def.bin, def.args(target), { shell: false, windowsHide: true });
    const timer = setTimeout(() => child?.kill(), RUN_TIMEOUT_MS);
    child.stdout?.on('data', (d: Buffer) => {
      if (out.length < OUTPUT_CAP) out += d.toString('utf8');
    });
    child.stderr?.on('data', (d: Buffer) => {
      if (err.length < 20_000) err += d.toString('utf8');
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const output = (out + (err ? `\n--- stderr ---\n${err}` : '')).slice(0, OUTPUT_CAP);
      let items: ParsedItem[] = [];
      try {
        items = def.parse(out, target);
      } catch {
        items = [];
      }
      resolve({ items, output, exitCode: code });
    });
  });
  return { done, cancel: () => child?.kill() };
}

// ------------------------------------------------------------- built-ins

async function runBuiltin(tool: EnumTool, t: TargetParts, signal: AbortSignal): Promise<RunResult> {
  const log: string[] = [];
  const items: ParsedItem[] = [];
  const add = (it: ParsedItem) => {
    items.push(it);
    log.push(`[${it.kind}] ${it.value}${it.detail ? `  (${it.detail})` : ''}`);
  };
  switch (tool) {
    case 'builtin-dns':
      await builtinDns(t, add, log);
      break;
    case 'builtin-http':
      await builtinHttp(t, add, log, signal);
      break;
    case 'builtin-tls':
      await builtinTls(t, add, log);
      break;
    case 'builtin-paths':
      await builtinPaths(t, add, log, signal);
      break;
    default:
      throw new Error('UNKNOWN_TOOL');
  }
  if (signal.aborted) log.push('cancelled');
  return { items, output: log.join('\n'), exitCode: signal.aborted ? null : 0 };
}

type Add = (it: ParsedItem) => void;

async function builtinDns(t: TargetParts, add: Add, log: string[]) {
  const tries: Array<[string, () => Promise<unknown>]> = [
    ['A', () => dns.resolve4(t.host)],
    ['AAAA', () => dns.resolve6(t.host)],
    ['CNAME', () => dns.resolveCname(t.host)],
    ['MX', () => dns.resolveMx(t.host)],
    ['NS', () => dns.resolveNs(t.host)],
    ['TXT', () => dns.resolveTxt(t.host)],
    ['CAA', () => dns.resolveCaa(t.host)],
  ];
  for (const [type, fn] of tries) {
    try {
      const res = (await fn()) as any[];
      for (const r of res) {
        const v =
          typeof r === 'string'
            ? r
            : Array.isArray(r)
              ? r.join('')
              : r.exchange
                ? `${r.priority} ${r.exchange}`
                : r.issue ?? r.issuewild ?? JSON.stringify(r);
        add({ kind: 'dns', value: `${t.host} ${type} ${v}` });
        if (type === 'A' || type === 'AAAA') add({ kind: 'host', value: String(v), detail: t.host });
        if (type === 'TXT' && /v=spf1|v=DMARC1|verification/i.test(String(v))) add({ kind: 'tech', value: String(v).slice(0, 120), detail: `${t.host} TXT` });
      }
    } catch (e: any) {
      log.push(`${type}: ${e?.code ?? 'no answer'}`);
    }
  }
}

const SECURITY_HEADERS = [
  'strict-transport-security',
  'content-security-policy',
  'x-frame-options',
  'x-content-type-options',
  'referrer-policy',
  'permissions-policy',
];
const TECH_HEADERS = ['server', 'x-powered-by', 'x-aspnet-version', 'x-aspnetmvc-version', 'x-generator', 'via', 'x-drupal-cache', 'x-varnish'];

async function fetchText(url: string, signal: AbortSignal) {
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  signal.addEventListener('abort', onAbort);
  const timer = setTimeout(() => ctrl.abort(), HTTP_TIMEOUT_MS);
  try {
    const res = await fetch(url, { redirect: 'manual', signal: ctrl.signal, headers: { 'user-agent': UA } });
    const text = (await res.text()).slice(0, 200_000);
    return { res, text };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', onAbort);
  }
}

async function builtinHttp(t: TargetParts, add: Add, log: string[], signal: AbortSignal) {
  for (const base of [t.url, t.url.replace(/^https:/, 'http:')]) {
    if (signal.aborted) return;
    try {
      const { res, text } = await fetchText(`${base}/`, signal);
      const title = text.match(/<title[^>]*>([^<]{0,200})<\/title>/i)?.[1]?.trim();
      add({ kind: 'endpoint', value: `${base}/`, detail: [res.status, title, res.headers.get('location') && `→ ${res.headers.get('location')}`].filter(Boolean).join(' · ') });
      for (const h of TECH_HEADERS) {
        const v = res.headers.get(h);
        if (v) add({ kind: 'tech', value: v, detail: `${h} header · ${base}` });
      }
      const gen = text.match(/<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)/i)?.[1];
      if (gen) add({ kind: 'tech', value: gen, detail: `meta generator · ${base}` });
      for (const h of SECURITY_HEADERS) {
        add({ kind: 'header', value: `${base} ${h}: ${res.headers.get(h) ?? 'MISSING'}` });
      }
      for (const c of res.headers.getSetCookie?.() ?? []) {
        const name = c.split('=')[0];
        const flags = ['Secure', 'HttpOnly', 'SameSite'].filter((f) => new RegExp(`;\\s*${f}`, 'i').test(c));
        add({ kind: 'header', value: `${base} cookie ${name}`, detail: flags.length ? flags.join(', ') : 'no Secure/HttpOnly/SameSite' });
      }
      if (/login|sign in|password/i.test(text)) add({ kind: 'auth', value: `${base}/`, detail: 'page contains a login form or password field' });
      if (/keycloak|auth0|okta|cognito|login\.microsoftonline|accounts\.google/i.test(text + (res.headers.get('location') ?? ''))) {
        add({ kind: 'auth', value: 'SSO / identity provider referenced', detail: base });
      }
    } catch (e: any) {
      log.push(`${base}: ${e?.cause?.code ?? e?.name ?? 'request failed'}`);
    }
  }
}

function builtinTls(t: TargetParts, add: Add, log: string[]): Promise<void> {
  return new Promise((resolve) => {
    const sock = tls.connect({ host: t.host, port: 443, servername: t.host, rejectUnauthorized: false, timeout: HTTP_TIMEOUT_MS }, () => {
      const cert = sock.getPeerCertificate();
      const proto = sock.getProtocol();
      const cipher = sock.getCipher();
      add({ kind: 'tech', value: `TLS ${proto ?? '?'} ${cipher?.name ?? ''}`.trim(), detail: `${t.host}:443` });
      if (cert && Object.keys(cert).length) {
        add({
          kind: 'other',
          value: `certificate ${cert.subject?.CN ?? t.host}`,
          detail: `issuer ${cert.issuer?.O ?? cert.issuer?.CN ?? '?'} · valid ${cert.valid_from} → ${cert.valid_to}${sock.authorized ? '' : ` · not trusted: ${sock.authorizationError}`}`,
        });
        for (const san of (cert.subjectaltname ?? '').split(/,\s*/)) {
          const name = san.replace(/^DNS:/, '').trim();
          if (name && san.startsWith('DNS:')) add({ kind: 'subdomain', value: name.replace(/^\*\./, ''), detail: 'certificate SAN' });
        }
      }
      sock.end();
      resolve();
    });
    sock.on('error', (e: any) => {
      log.push(`tls: ${e?.code ?? 'failed'}`);
      resolve();
    });
    sock.on('timeout', () => {
      log.push('tls: timeout');
      sock.destroy();
      resolve();
    });
  });
}

const PATHS = [
  '/robots.txt',
  '/sitemap.xml',
  '/.well-known/security.txt',
  '/.well-known/openid-configuration',
  '/swagger.json',
  '/swagger/v1/swagger.json',
  '/openapi.json',
  '/v2/api-docs',
  '/v3/api-docs',
  '/api-docs',
  '/swagger-ui/',
  '/graphql',
  '/api/',
  '/admin/',
  '/actuator',
  '/actuator/health',
  '/server-status',
  '/.git/HEAD',
  '/.env',
];

async function builtinPaths(t: TargetParts, add: Add, log: string[], signal: AbortSignal) {
  for (const p of PATHS) {
    if (signal.aborted) return;
    const url = `${t.url}${p}`;
    try {
      const { res, text } = await fetchText(url, signal);
      log.push(`${res.status} ${url}`);
      if (res.status >= 400 && res.status !== 401 && res.status !== 403) continue;
      const sensitive = p === '/.git/HEAD' || p === '/.env' || p.startsWith('/actuator') || p === '/server-status';
      add({ kind: sensitive && res.status < 300 ? 'lead' : 'endpoint', value: url, detail: `HTTP ${res.status}${sensitive && res.status < 300 ? ' · possibly exposed, verify manually' : ''}` });
      if (p === '/robots.txt' && res.status < 300) {
        for (const m of text.matchAll(/^\s*(?:dis)?allow:\s*(\S+)/gim)) add({ kind: 'endpoint', value: `${t.url}${m[1]}`, detail: 'robots.txt' });
      }
      if (p === '/.well-known/openid-configuration' && res.status < 300) add({ kind: 'auth', value: 'OpenID Connect provider', detail: url });
    } catch (e: any) {
      log.push(`ERR ${url}: ${e?.cause?.code ?? e?.name ?? 'failed'}`);
    }
  }
}

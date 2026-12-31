import type { EnumKind, ImportFormat } from '@security-report/shared';

// Parsers turn tool output into enumeration items. They are shared by file
// import and by runs the API starts, and never execute anything. Values are
// stored as text and escaped on output like every other field.

export type ParsedItem = { kind: EnumKind; value: string; detail?: string };

const MAX_ITEMS = 5000;

function cap(items: ParsedItem[]): ParsedItem[] {
  const seen = new Set<string>();
  const out: ParsedItem[] = [];
  for (const it of items) {
    const value = it.value.trim().slice(0, 500);
    if (!value) continue;
    const key = `${it.kind}\u0000${value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...it, value, detail: it.detail?.slice(0, 4000) });
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
const unxml = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

/** nmap -oX: hosts (with hostnames) and open ports with service/version. */
export function parseNmapXml(xml: string): ParsedItem[] {
  const items: ParsedItem[] = [];
  for (const host of xml.match(/<host\b[\s\S]*?<\/host>/g) ?? []) {
    const addr = attr(host.match(/<address\b[^>]*addrtype="ipv[46]"[^>]*>/)?.[0] ?? '', 'addr');
    const name = attr(host.match(/<hostname\b[^>]*>/)?.[0] ?? '', 'name');
    const label = name ?? addr;
    if (!label) continue;
    const os = attr(host.match(/<osmatch\b[^>]*>/)?.[0] ?? '', 'name');
    items.push({ kind: 'host', value: label, detail: [addr && name ? addr : null, os].filter(Boolean).join(' · ') || undefined });
    for (const port of host.match(/<port\b[\s\S]*?<\/port>/g) ?? []) {
      const state = attr(port.match(/<state\b[^>]*>/)?.[0] ?? '', 'state');
      if (state !== 'open') continue;
      const open = port.match(/<port\b[^>]*>/)?.[0] ?? '';
      const svcTag = port.match(/<service\b[^>]*>/)?.[0] ?? '';
      const svc = [attr(svcTag, 'name'), attr(svcTag, 'product'), attr(svcTag, 'version')].filter(Boolean).join(' ');
      items.push({ kind: 'port', value: `${label}:${attr(open, 'portid')}/${attr(open, 'protocol')}`, detail: svc || undefined });
      const product = attr(svcTag, 'product');
      if (product) items.push({ kind: 'tech', value: [product, attr(svcTag, 'version')].filter(Boolean).join(' '), detail: `${label}:${attr(open, 'portid')}` });
    }
  }
  return cap(items);
}

function jsonLines(text: string): any[] {
  const out: any[] = [];
  for (const line of text.split(/\r?\n/)) {
    const s = line.trim();
    if (!s.startsWith('{')) continue;
    try {
      out.push(JSON.parse(s));
    } catch {
      /* skip partial lines */
    }
  }
  return out;
}

/** nuclei -jsonl: each match is a lead to verify by hand; tech templates become tech. */
export function parseNucleiJsonl(text: string): ParsedItem[] {
  const items: ParsedItem[] = [];
  for (const r of jsonLines(text)) {
    const id = r['template-id'] ?? r.templateID ?? 'nuclei';
    const name = r.info?.name ?? id;
    const sev = r.info?.severity ?? 'info';
    const where = r['matched-at'] ?? r.matched ?? r.host ?? '';
    const tags: string[] = Array.isArray(r.info?.tags) ? r.info.tags : String(r.info?.tags ?? '').split(',');
    if (tags.includes('tech')) {
      items.push({ kind: 'tech', value: r['matcher-name'] ? `${name}: ${r['matcher-name']}` : name, detail: where });
    } else {
      items.push({ kind: 'lead', value: `[${sev}] ${name} @ ${where}`, detail: `template ${id}` });
    }
  }
  return cap(items);
}

/** httpx -json: live URLs with status, title, server and detected tech. */
export function parseHttpxJsonl(text: string): ParsedItem[] {
  const items: ParsedItem[] = [];
  for (const r of jsonLines(text)) {
    const url = r.url ?? r.input;
    if (!url) continue;
    items.push({
      kind: 'endpoint',
      value: url,
      detail: [r.status_code ?? r['status-code'], r.title, r.webserver].filter(Boolean).join(' · ') || undefined,
    });
    for (const t of r.tech ?? r.technologies ?? []) items.push({ kind: 'tech', value: String(t), detail: url });
  }
  return cap(items);
}

/** subfinder -oJ (or any JSON lines with host). */
export function parseSubfinderJsonl(text: string): ParsedItem[] {
  return cap(
    jsonLines(text)
      .filter((r) => r.host)
      .map((r) => ({ kind: 'subdomain' as const, value: String(r.host), detail: r.source ? `source ${r.source}` : undefined })),
  );
}

/** Burp "Save items" XML or issues export: every request URL becomes an endpoint. */
export function parseBurpXml(xml: string): ParsedItem[] {
  const items: ParsedItem[] = [];
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const url = unxml(m[1]).trim();
    if (url) items.push({ kind: 'endpoint', value: url });
  }
  for (const issue of xml.match(/<issue>[\s\S]*?<\/issue>/g) ?? []) {
    const name = unxml(issue.match(/<name>([\s\S]*?)<\/name>/)?.[1] ?? '').trim();
    const host = unxml(issue.match(/<host[^>]*>([\s\S]*?)<\/host>/)?.[1] ?? '').trim();
    const path = unxml(issue.match(/<path>([\s\S]*?)<\/path>/)?.[1] ?? '').trim();
    const sev = unxml(issue.match(/<severity>([\s\S]*?)<\/severity>/)?.[1] ?? '').trim();
    if (host && path) items.push({ kind: 'endpoint', value: `${host}${path}` });
    if (name) items.push({ kind: 'lead', value: `[${sev || 'info'}] ${name} @ ${host}${path}`, detail: 'burp' });
  }
  return cap(items);
}

/** One value per line, all of one kind (subdomain lists, endpoint lists, …). */
export function parseLines(text: string, kind: EnumKind): ParsedItem[] {
  return cap(
    text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
      .map((value) => ({ kind, value })),
  );
}

export function parseImport(format: ImportFormat, text: string, kind: EnumKind = 'other'): ParsedItem[] {
  switch (format) {
    case 'nmap-xml':
      return parseNmapXml(text);
    case 'nuclei-jsonl':
      return parseNucleiJsonl(text);
    case 'httpx-jsonl':
      return parseHttpxJsonl(text);
    case 'subfinder-jsonl':
      return parseSubfinderJsonl(text);
    case 'burp-xml':
      return parseBurpXml(text);
    default:
      return parseLines(text, kind);
  }
}

import { isValidVector, type ScanCandidate, type ScanFormat } from '@security-report/shared';

// Parse scanner output into finding candidates. Plain regex / JSON parsing,
// no XML library and no entity expansion, so a hostile file cannot reach out
// or blow up memory. Instances of the same issue type are grouped into one
// candidate, the way a report lists one finding with several locations.

type Sev = ScanCandidate['scannerSeverity'];
const MAX_CANDIDATES = 500;
const MAX_INSTANCES = 200;

const unxml = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&');

/** HTML fragment (Burp issue text) to paragraphs of plain text. */
function htmlToParagraphs(html: string | undefined, max = 12): string[] {
  if (!html) return [];
  const text = unxml(html)
    .replace(/<\s*(\/p|\/div|\/h\d|\/ul|\/ol)\s*>/gi, '\n\n')
    .replace(/<\s*(br|\/li)\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
  return text
    .split(/\n{2,}|\r?\n(?=• )/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim())
    .filter(Boolean)
    .slice(0, max)
    .map((p) => p.slice(0, 8000));
}

const tag = (block: string, name: string) => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? m[1] : undefined;
};

function normSev(s: string | undefined): Sev {
  const v = (s ?? '').toLowerCase();
  if (v.startsWith('crit')) return 'critical';
  if (v.startsWith('high')) return 'high';
  if (v.startsWith('med')) return 'medium';
  if (v.startsWith('low')) return 'low';
  return 'info';
}

function cwes(text: string | undefined): string[] {
  if (!text) return [];
  return [...new Set([...text.matchAll(/CWE-(\d{1,5})/gi)].map((m) => `CWE-${m[1]}`))].slice(0, 10);
}

/** Groups instances by key, keeping the first full record. */
class Grouper {
  private map = new Map<string, ScanCandidate>();
  add(c: ScanCandidate, instance: string | undefined) {
    const found = this.map.get(c.key);
    if (found) {
      if (instance && !found.instances.includes(instance) && found.instances.length < MAX_INSTANCES) found.instances.push(instance);
      return;
    }
    if (this.map.size >= MAX_CANDIDATES) return;
    this.map.set(c.key, { ...c, instances: instance ? [instance] : [] });
  }
  list(): ScanCandidate[] {
    const order: Sev[] = ['critical', 'high', 'medium', 'low', 'info'];
    return [...this.map.values()]
      .map((c) => ({ ...c, affectedAsset: assetLine(c.instances) ?? c.affectedAsset }))
      .sort((a, b) => order.indexOf(a.scannerSeverity) - order.indexOf(b.scannerSeverity) || a.title.localeCompare(b.title));
  }
}

function assetLine(instances: string[]): string | undefined {
  if (!instances.length) return undefined;
  const first = instances[0];
  const line = instances.length === 1 ? first : `${first} (+${instances.length - 1} more)`;
  return line.slice(0, 400);
}

// ---------------------------------------------------------------- Burp

/** Burp Suite "Report selected issues → XML" (<issues><issue>…). */
export function parseBurpIssues(xml: string): ScanCandidate[] {
  const g = new Grouper();
  for (const m of xml.matchAll(/<issue>([\s\S]*?)<\/issue>/g)) {
    const b = m[1];
    const name = unxml(tag(b, 'name') ?? '').trim();
    if (!name) continue;
    const type = unxml(tag(b, 'type') ?? name).trim();
    const host = unxml(tag(b, 'host') ?? '').trim();
    const path = unxml(tag(b, 'location') ?? tag(b, 'path') ?? '').trim();
    const where = `${host}${path}`.slice(0, 500);
    const sev = normSev(unxml(tag(b, 'severity') ?? ''));
    const conf = unxml(tag(b, 'confidence') ?? '').trim() || undefined;
    const classification = tag(b, 'vulnerabilityClassifications');
    const refs = [...unxml(tag(b, 'references') ?? '').matchAll(/href="([^"]+)"/g)].map((r) => r[1]);
    const req = b.match(/<request(\s[^>]*)?>([\s\S]*?)<\/request>/);
    let request: string | undefined;
    if (req) {
      const raw = unxml(req[2]).trim();
      request = (/\bbase64="true"/.test(req[1] ?? "") ? Buffer.from(raw, 'base64').toString('utf8') : raw).slice(0, 4000);
    }
    g.add(
      {
        key: `burp:${type}:${name}`.slice(0, 300),
        source: 'burp',
        title: name.slice(0, 200),
        scannerSeverity: sev,
        confidence: conf,
        instances: [],
        description: [...htmlToParagraphs(tag(b, 'issueBackground')), ...htmlToParagraphs(tag(b, 'issueDetail'), 6)].slice(0, 20),
        impact: [],
        remediation: [...htmlToParagraphs(tag(b, 'remediationBackground')), ...htmlToParagraphs(tag(b, 'remediationDetail'), 6)].slice(0, 20),
        references: refs.slice(0, 30),
        cweIds: cwes(classification),
        stepCommand: request,
      },
      where || undefined,
    );
  }
  return g.list();
}

// ---------------------------------------------------------------- nuclei

function jsonLines(text: string): any[] {
  const t = text.trim();
  if (t.startsWith('[')) {
    try {
      const arr = JSON.parse(t);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }
  const out: any[] = [];
  for (const line of t.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      /* skip a broken line */
    }
  }
  return out;
}

const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : typeof v === 'string' && v ? [v] : []);

/** nuclei -jsonl (or -json-export array). */
export function parseNucleiFindings(text: string): ScanCandidate[] {
  const g = new Grouper();
  for (const r of jsonLines(text)) {
    const id = String(r['template-id'] ?? r.templateID ?? '');
    const info = r.info ?? {};
    if (!id || !info.name) continue;
    const cls = info.classification ?? {};
    const vector = typeof cls['cvss-metrics'] === 'string' && isValidVector(cls['cvss-metrics']) ? cls['cvss-metrics'] : undefined;
    const cves = arr(cls['cve-id']).map((c) => c.toUpperCase());
    const name = String(info.name) + (r['matcher-name'] ? ` (${r['matcher-name']})` : '');
    const extracted = arr(r['extracted-results']).slice(0, 5);
    g.add(
      {
        key: `nuclei:${id}:${r['matcher-name'] ?? ''}`.slice(0, 300),
        source: 'nuclei',
        title: name.slice(0, 200),
        scannerSeverity: normSev(info.severity),
        instances: [],
        description: [
          ...(info.description ? [String(info.description).trim()] : []),
          ...(cves.length ? [`Related: ${cves.join(', ')}.`] : []),
          ...(extracted.length ? [`Extracted: ${extracted.join(', ')}`] : []),
          `Detected by nuclei template ${id}.`,
        ].map((p) => p.slice(0, 8000)),
        impact: info.impact ? [String(info.impact).slice(0, 2000)] : [],
        remediation: info.remediation ? [String(info.remediation).slice(0, 2000)] : [],
        references: arr(info.reference).slice(0, 30),
        cweIds: arr(cls['cwe-id']).map((c) => c.toUpperCase()).filter((c) => /^CWE-\d+$/.test(c)).slice(0, 10),
        cvssVector: vector,
        stepCommand: r['curl-command'] ? String(r['curl-command']).slice(0, 4000) : undefined,
      },
      String(r['matched-at'] ?? r.host ?? '').slice(0, 500) || undefined,
    );
  }
  return g.list();
}

// ---------------------------------------------------------------- nmap

/**
 * nmap -oX with NSE scripts (--script vuln / vulners). Only script output
 * that states a vulnerability becomes a candidate: open ports alone are
 * enumeration data, not findings.
 */
export function parseNmapFindings(xml: string): ScanCandidate[] {
  const g = new Grouper();
  for (const hm of xml.matchAll(/<host[\s>][\s\S]*?<\/host>/g)) {
    const h = hm[0];
    const addr = h.match(/<address addr="([^"]+)" addrtype="ipv[46]"/)?.[1] ?? '';
    const name = h.match(/<hostname name="([^"]+)"/)?.[1];
    const hostLabel = name ?? addr;
    const blocks: Array<{ where: string; body: string }> = [];
    for (const pm of h.matchAll(/<port protocol="(\w+)" portid="(\d+)">([\s\S]*?)<\/port>/g)) {
      blocks.push({ where: `${hostLabel}:${pm[2]}/${pm[1]}`, body: pm[3] });
    }
    const hostscript = h.match(/<hostscript>([\s\S]*?)<\/hostscript>/)?.[1];
    if (hostscript) blocks.push({ where: hostLabel, body: hostscript });

    for (const { where, body } of blocks) {
      for (const sm of body.matchAll(/<script id="([^"]+)" output="([^"]*)"/g)) {
        const id = sm[1];
        const output = unxml(sm[2]);
        const vulnerable = /\bVULNERABLE\b/.test(output) && !/NOT VULNERABLE/.test(output);
        const cves = [...new Set([...output.matchAll(/CVE-\d{4}-\d{4,7}/g)].map((c) => c[0]))];
        if (!vulnerable && !(id === 'vulners' && cves.length)) continue;
        const title =
          output.match(/^\s*(?:VULNERABLE:\s*)?\n?\s*([^\n]{6,160})/m)?.[1]?.replace(/^VULNERABLE:\s*/, '').trim() || `nmap ${id}`;
        const riskLine = output.match(/Risk factor:\s*(\w+)/i)?.[1];
        const scoreMax = Math.max(0, ...[...output.matchAll(/\t(\d{1,2}\.\d)\t/g)].map((m) => Number(m[1])));
        const sev: Sev = riskLine
          ? normSev(riskLine)
          : scoreMax >= 9 ? 'critical' : scoreMax >= 7 ? 'high' : scoreMax >= 4 ? 'medium' : scoreMax > 0 ? 'low' : 'medium';
        g.add(
          {
            key: `nmap:${id}:${id === 'vulners' ? where : title}`.slice(0, 300),
            source: 'nmap',
            title: (id === 'vulners' ? `Known vulnerabilities in service on ${where}` : title).slice(0, 200),
            scannerSeverity: sev,
            instances: [],
            description: [
              `nmap script ${id} reported:`,
              output.trim().slice(0, 7000),
            ],
            impact: [],
            remediation: [],
            references: cves.slice(0, 30).map((c) => `https://nvd.nist.gov/vuln/detail/${c}`),
            cweIds: [],
            stepCommand: `nmap -sV -p ${where.match(/:(\d+)\//)?.[1] ?? '-'} --script ${id} ${hostLabel}`,
          },
          where,
        );
      }
    }
  }
  return g.list();
}

export function parseScanFindings(format: ScanFormat, text: string): ScanCandidate[] {
  switch (format) {
    case 'burp-xml':
      return parseBurpIssues(text);
    case 'nuclei-jsonl':
      return parseNucleiFindings(text);
    default:
      return parseNmapFindings(text);
  }
}

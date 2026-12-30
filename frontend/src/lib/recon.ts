// Types and query helpers for enumeration and checklists (API: recon module).
import { api } from './api';
import { parseCsv, unguard } from './transfer';

export const ENUM_KINDS = ['subdomain', 'host', 'port', 'endpoint', 'tech', 'auth', 'dns', 'header', 'lead', 'other'] as const;
export type EnumKind = (typeof ENUM_KINDS)[number];

export const ENUM_TOOLS = [
  'builtin-dns',
  'builtin-http',
  'builtin-tls',
  'builtin-paths',
  'nmap',
  'subfinder',
  'httpx',
  'whatweb',
  'nuclei',
] as const;
export type EnumTool = (typeof ENUM_TOOLS)[number];

export const IMPORT_FORMATS = ['nmap-xml', 'nuclei-jsonl', 'httpx-jsonl', 'subfinder-jsonl', 'burp-xml', 'lines'] as const;
export type ImportFormat = (typeof IMPORT_FORMATS)[number];

export type EnumItem = {
  id: string;
  kind: EnumKind;
  value: string;
  detail: string | null;
  source: 'manual' | 'import' | 'run';
  tool: string | null;
  runId?: string | null;
  createdAt: string;
};

export type EnumRun = {
  id: string;
  tool: EnumTool;
  target: string;
  status: 'running' | 'done' | 'failed' | 'cancelled';
  startedAt: string;
  finishedAt: string | null;
  exitCode: number | null;
  error: string | null;
  itemCount: number;
  output?: string;
};

export type ChecklistItem = {
  id?: string;
  code: string;
  title: string;
  category?: string | null;
  owaspRef?: string | null;
  phase?: string | null;
  howTo?: string | null;
  appliesTo?: EnumKind | null;
};

export type ChecklistSummary = {
  id: string;
  name: string;
  framework: string;
  description: string | null;
  itemCount: number;
  updatedAt: string;
};

export type Checklist = Omit<ChecklistSummary, 'itemCount'> & { items: ChecklistItem[] };

export const reconApi = {
  items: (eid: string) => api.get<EnumItem[]>(`/engagements/${eid}/listEnumItems`),
  runs: (eid: string, quiet = false) => api.get<EnumRun[]>(`/engagements/${eid}/listEnumRuns`, { quiet }),
  run: (eid: string, id: string) => api.get<EnumRun>(`/engagements/${eid}/getEnumRun/${id}`),
  targets: (eid: string) => api.get<{ assets: string[]; discovered: string[] }>(`/engagements/${eid}/listEnumTargets`),
  tools: () => api.get<Record<EnumTool, boolean>>('/recon/listTools'),
  checklists: () => api.get<ChecklistSummary[]>('/checklists/listChecklists'),
  checklist: (id: string) => api.get<Checklist>(`/checklists/getChecklist/${id}`),
};

/** Strips empty optional fields so the API's zod schema accepts the item. */
export function cleanItem(it: ChecklistItem) {
  const opt = (v?: string | null) => (v && v.trim() ? v.trim() : undefined);
  return {
    code: it.code.trim(),
    title: it.title.trim(),
    category: opt(it.category),
    owaspRef: opt(it.owaspRef),
    phase: opt(it.phase),
    howTo: opt(it.howTo),
    appliesTo: it.appliesTo || undefined,
  };
}

/** Which column of an imported sheet fills which field. */
const COLUMNS = {
  code: /^(code|id|test ?id|tc ?id|case ?id|ref)$/i,
  title: /^(test ?case|title|name|description|test|check)$/i,
  phase: /^(phase|section|area)$/i,
  category: /^(category|group|sub ?category)$/i,
  owaspRef: /^(owasp|owasp ?ref|owasp ?category|mapping)$/i,
  howTo: /^(how ?to|how to test|procedure|method)$/i,
};
type Column = keyof typeof COLUMNS;

/** The API's limits (`ChecklistItemInput` in packages/shared). */
const MAX_LENGTH: Record<Column, number> = { code: 32, title: 200, phase: 80, category: 120, owaspRef: 64, howTo: 4000 };
export const CHECKLIST_MAX_ITEMS = 500;

export type ChecklistCsv = {
  items: ChecklistItem[];
  /** Required columns the sheet does not have. */
  missing: Array<'code' | 'title'>;
  /** Rows without a code or a title. */
  bad: number;
  /** Rows whose code was already used higher up. */
  repeated: number;
  /** Rows with a value longer than the API accepts, shortened to fit. */
  shortened: number;
};

/** Reads a CSV into checklist items. Results are ignored: a checklist has none. */
export function readChecklistCsv(text: string): ChecklistCsv {
  const [head = [], ...rows] = parseCsv(text);
  const names = head.map((h) => h.trim());
  const keys = Object.keys(COLUMNS) as Column[];
  const at = Object.fromEntries(keys.map((k) => [k, names.findIndex((h) => COLUMNS[k].test(h))])) as Record<Column, number>;
  const out: ChecklistCsv = { items: [], missing: (['code', 'title'] as const).filter((k) => at[k] < 0), bad: 0, repeated: 0, shortened: 0 };
  if (out.missing.length) return out;

  const seen = new Set<string>();
  for (const row of rows) {
    if (row.every((v) => !v.trim())) continue;
    let short = false;
    const get = (k: Column) => {
      const v = at[k] < 0 ? '' : unguard((row[at[k]] ?? '').trim());
      if (v.length > MAX_LENGTH[k]) short = true;
      return v.slice(0, MAX_LENGTH[k]);
    };
    const item: ChecklistItem = { code: get('code'), title: get('title'), phase: get('phase'), category: get('category'), owaspRef: get('owaspRef'), howTo: get('howTo') };
    if (!item.code || !item.title) {
      out.bad++;
      continue;
    }
    const key = item.code.toLowerCase();
    if (seen.has(key)) {
      out.repeated++;
      continue;
    }
    seen.add(key);
    if (short) out.shortened++;
    out.items.push(item);
  }
  return out;
}

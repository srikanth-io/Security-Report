// Types and query helpers for enumeration and checklists (API: recon module).
import { api } from './api';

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
  builtIn: boolean;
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

import { z } from 'zod';
import { patchOf } from './common.schema';

// Enumeration (recon) and checklist builder. Kinds and tools are codes; the
// frontend maps them to labels from packages/content.

export const ENUM_KINDS = ['subdomain', 'host', 'port', 'endpoint', 'tech', 'auth', 'dns', 'header', 'lead', 'other'] as const;
export type EnumKind = (typeof ENUM_KINDS)[number];

/** Tools the API can run. `builtin-*` need nothing installed; the rest run only when found on PATH. */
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

export const CreateEnumItem = z.object({
  kind: z.enum(ENUM_KINDS),
  value: z.string().trim().min(1).max(500),
  detail: z.string().max(4000).optional(),
});
export type CreateEnumItem = z.infer<typeof CreateEnumItem>;
export const UpdateEnumItem = patchOf(CreateEnumItem);
export type UpdateEnumItem = z.infer<typeof UpdateEnumItem>;

export const StartEnumRun = z.object({
  tool: z.enum(ENUM_TOOLS),
  target: z.string().trim().min(1).max(500),
});
export type StartEnumRun = z.infer<typeof StartEnumRun>;

export const ImportEnum = z.object({
  format: z.enum(IMPORT_FORMATS),
  /** For `lines`: the kind every line becomes. */
  kind: z.enum(ENUM_KINDS).optional(),
});
export type ImportEnum = z.infer<typeof ImportEnum>;

export const ChecklistItemInput = z.object({
  code: z.string().trim().min(1).max(32),
  title: z.string().trim().min(1).max(200),
  category: z.string().max(120).optional(),
  owaspRef: z.string().max(64).optional(),
  phase: z.string().max(80).optional(),
  howTo: z.string().max(4000).optional(),
  /** When set, applying the template makes one test case per enumerated item of this kind. */
  appliesTo: z.enum(ENUM_KINDS).optional(),
});
export type ChecklistItemInput = z.infer<typeof ChecklistItemInput>;

export const SaveChecklistTemplate = z.object({
  name: z.string().trim().min(1).max(120),
  framework: z.string().trim().min(1).max(80),
  description: z.string().max(1000).optional(),
  items: z.array(ChecklistItemInput).max(500),
});
export type SaveChecklistTemplate = z.infer<typeof SaveChecklistTemplate>;

export const ApplyChecklist = z.object({
  templateId: z.string().min(1).max(40),
  /** Make one case per enumerated item for items that have `appliesTo`. */
  perItem: z.boolean().default(true),
});
export type ApplyChecklist = z.infer<typeof ApplyChecklist>;

import { z } from 'zod';
import { patchOf } from './common.schema';

/** A person at the client: who to call about the test and who receives the report. */
export const ClientContact = z.object({
  name: z.string().trim().min(1).max(120),
  role: z.string().trim().max(120).default(''),
  email: z.union([z.literal(''), z.string().trim().email().max(254)]).default(''),
  phone: z.string().trim().max(40).default(''),
});
export type ClientContact = z.infer<typeof ClientContact>;

/** Optional text: blank is stored as no value. */
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

/** Logo uploads: the same image types and size as profile photos. */
export const CLIENT_LOGO_MAX_BYTES = 5 * 1024 * 1024;

/**
 * A client is a company the organisation holds data for (user decision
 * 2026-12-28): name and short code, its company profile (legal name, address,
 * registration, website, email, phone), contacts, and the branding its
 * reports use (accent colour, disclaimer, footer line). The logo is uploaded
 * separately (clients/uploadClientLogo).
 */
export const CreateClient = z.object({
  name: z.string().min(1).max(200),
  shortCode: z
    .string()
    .min(2)
    .max(32)
    .regex(/^[A-Z0-9][A-Z0-9_-]{1,31}$/, 'uppercase letters, digits, - or _'),
  contacts: z.array(ClientContact).max(20).optional(),
  notes: z.string().max(4000).optional(),
  legalName: text(200),
  address: text(500),
  registrationNo: text(80),
  website: z
    .union([z.literal(''), z.string().trim().max(300).regex(/^https?:\/\/\S+$/i, 'a web address starting with http:// or https://')])
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  email: z
    .union([z.literal(''), z.string().trim().email().max(254)])
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  phone: text(40),
  brandColor: z
    .union([z.literal(''), z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'a colour like #0a2540')])
    .transform((v) => (v === '' ? null : v.toLowerCase()))
    .nullable()
    .optional(),
  reportDisclaimer: text(4000),
  reportFooter: text(160),
});
export type CreateClient = z.infer<typeof CreateClient>;

export const UpdateClient = patchOf(CreateClient);
export type UpdateClient = z.infer<typeof UpdateClient>;

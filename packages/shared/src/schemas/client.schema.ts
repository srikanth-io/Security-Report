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

export const CreateClient = z.object({
  name: z.string().min(1).max(200),
  shortCode: z
    .string()
    .min(2)
    .max(32)
    .regex(/^[A-Z0-9][A-Z0-9_-]{1,31}$/, 'uppercase letters, digits, - or _'),
  contacts: z.array(ClientContact).max(20).optional(),
  notes: z.string().max(4000).optional(),
});
export type CreateClient = z.infer<typeof CreateClient>;

export const UpdateClient = patchOf(CreateClient);
export type UpdateClient = z.infer<typeof UpdateClient>;

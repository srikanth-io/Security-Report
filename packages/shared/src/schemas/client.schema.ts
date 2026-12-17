import { z } from 'zod';

export const CreateClient = z.object({
  name: z.string().min(1).max(200),
  shortCode: z
    .string()
    .min(2)
    .max(32)
    .regex(/^[A-Z0-9][A-Z0-9_-]{1,31}$/, 'uppercase letters, digits, - or _'),
});
export type CreateClient = z.infer<typeof CreateClient>;

export const UpdateClient = CreateClient.partial();
export type UpdateClient = z.infer<typeof UpdateClient>;

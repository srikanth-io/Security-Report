import { z } from 'zod';

/** A short URL-safe identifier, used wherever the route carries a :id. */
export const Cuid = z
  .string()
  .regex(/^[a-z0-9]{10,32}$/i, 'must be a cuid-like id');

/** ISO 8601 date without time, used in windowStart/windowEnd and reportDate. */
export const IsoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD');

/** ISO 8601 date-time. */
export const IsoDateTime = z.string().datetime({ offset: true });

/** List envelope for paginated endpoints. */
export interface ListEnvelope<T> {
  items: T[];
  nextCursor: string | null;
}

export const ListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  cursor: z.string().optional(),
});

export type ListQuery = z.infer<typeof ListQuery>;

type WithoutDefault<T> = T extends z.ZodDefault<infer I> ? I : T;

/**
 * The schema for changing a record: every field optional, and a field that is
 * not sent stays not sent. Plain `.partial()` must not be used for this: it
 * keeps the create defaults, so changing only the title would also reset every
 * other field that has a default.
 */
export function patchOf<S extends z.ZodRawShape>(schema: z.ZodObject<S>) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([key, field]) => [
      key,
      z.optional(field instanceof z.ZodDefault ? field.unwrap() : (field as z.ZodType)),
    ]),
  );
  return z.object(shape) as unknown as z.ZodObject<{ [K in keyof S]: z.ZodOptional<WithoutDefault<S[K]> & z.ZodType> }>;
}

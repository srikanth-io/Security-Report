import { z } from 'zod';
import { isValidVector } from '../cvss';

/**
 * POST /api/cvss/score — the tester edits a vector in the UI; the server
 * returns the authoritative score + severity. Accepts either a full vector
 * string or the metric set.
 */
export const CvssScoreRequest = z.union([
  z.object({
    vector: z.string().refine(isValidVector, 'invalid CVSS 3.1 vector'),
  }),
  z.object({
    AV: z.enum(['N', 'A', 'L', 'P']),
    AC: z.enum(['L', 'H']),
    PR: z.enum(['N', 'L', 'H']),
    UI: z.enum(['N', 'R']),
    S: z.enum(['U', 'C']),
    C: z.enum(['N', 'L', 'H']),
    I: z.enum(['N', 'L', 'H']),
    A: z.enum(['N', 'L', 'H']),
  }),
]);
export type CvssScoreRequest = z.infer<typeof CvssScoreRequest>;

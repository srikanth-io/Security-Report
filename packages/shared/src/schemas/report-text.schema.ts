import { z } from 'zod';

/**
 * Standard report wording a company can replace (Settings → Report text).
 * An empty field means "use the built-in wording". The limits keep the text
 * inside the fixed A4 boxes of the page-based templates.
 */
export const REPORT_TEXT_LIMITS = { distribution: 400, retention: 400, disclaimer: 700, closure: 600 } as const;
export type ReportTextKey = keyof typeof REPORT_TEXT_LIMITS;
export const REPORT_TEXT_KEYS = Object.keys(REPORT_TEXT_LIMITS) as ReportTextKey[];

export const SetReportText = z.object({
  distribution: z.string().trim().max(REPORT_TEXT_LIMITS.distribution).default(''),
  retention: z.string().trim().max(REPORT_TEXT_LIMITS.retention).default(''),
  disclaimer: z.string().trim().max(REPORT_TEXT_LIMITS.disclaimer).default(''),
  closure: z.string().trim().max(REPORT_TEXT_LIMITS.closure).default(''),
});
export type SetReportText = z.infer<typeof SetReportText>;

/**
 * PDF report templates, chosen in Settings → Report templates. All of them
 * print the same sections and data (components/swiftant) on flowing Letter
 * pages. "lines" (Fine Lines) and "halftone" (user decision 2026-12-29) are
 * looks laid over the SwiftAnt report: components/looks. The earlier
 * fixed-sheet templates (classic, executive, sidebar, swiss) were removed.
 */
export const REPORT_TEMPLATE_IDS = ['swiftant', 'lines', 'halftone'] as const;
export type ReportTemplateId = (typeof REPORT_TEMPLATE_IDS)[number];
export const DEFAULT_REPORT_TEMPLATE: ReportTemplateId = 'swiftant';

export function isReportTemplate(v: unknown): v is ReportTemplateId {
  return typeof v === 'string' && (REPORT_TEMPLATE_IDS as readonly string[]).includes(v);
}

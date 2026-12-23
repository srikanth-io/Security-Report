/**
 * PDF report template (user decision 2026-12-23): the SwiftAnt report is the
 * only one. Its pages flow on Letter paper, drawn by components/swiftant. The
 * earlier fixed-sheet templates (classic, executive, sidebar, swiss) were
 * removed. The id stays a setting (Settings → Report templates) so a template
 * can be added again without an API change.
 */
export const REPORT_TEMPLATE_IDS = ['swiftant'] as const;
export type ReportTemplateId = (typeof REPORT_TEMPLATE_IDS)[number];
export const DEFAULT_REPORT_TEMPLATE: ReportTemplateId = 'swiftant';

export function isReportTemplate(v: unknown): v is ReportTemplateId {
  return typeof v === 'string' && (REPORT_TEMPLATE_IDS as readonly string[]).includes(v);
}

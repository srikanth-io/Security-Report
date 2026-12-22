import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReportViewModel } from '@vapt/shared';
import { REPORT_CSS } from './styles';
import { Report } from './components/Report';
import { templateCss, type ReportTemplateId } from './templates';

export interface RenderOptions {
  tocPages?: Record<string, number>; // heading id → page number (second pass)
  pageCount?: number; // total pages, for the "NN / total" footer
  template?: ReportTemplateId; // look of the report (Settings → Report templates); classic when unset
}

/**
 * Builds the full HTML document for one round.
 *
 * Phase 0 proves this runs twice:
 *   1st pass → tocPages is undefined; the TOC rows show "—"
 *   Playwright prints, reads where each [data-heading-id] landed, and we build tocPages
 *   2nd pass → tocPages filled in, pageCount known; Playwright prints the final PDF
 */
export function renderReportHtml(
  vm: ReportViewModel,
  opts: RenderOptions = {},
): string {
  const body = renderToStaticMarkup(<Report vm={vm} opts={opts} />);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escape(vm.engagement.title)} · ${escape(vm.round.label)}</title>
<style>${REPORT_CSS}${templateCss(opts.template)}</style>
</head>
<body>
${body}
</body>
</html>`;
}

function escape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

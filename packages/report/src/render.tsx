import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReportViewModel } from '@security-report/shared';
import { swiftantPageCss } from './components/common';
import { FineLinesReport } from './components/looks/FineLines';
import { SwiftAntReport } from './components/swiftant/SwiftAntReport';
import { SWIFTANT_CSS } from './components/swiftant/styles';
import { LOOK_CSS } from './components/looks/styles';
import { DEFAULT_REPORT_TEMPLATE, type ReportTemplateId } from './templates';

export interface RenderOptions {
  template?: ReportTemplateId; // the design; the built-in default when left out
  tocPages?: Record<string, number>; // heading id → page number (second pass)
  fontCss?: string; // @font-face rules (data: URLs) for a font the machine lacks
}

/**
 * Print settings. Page size, margins and the running header and footer are
 * set by the document's @page rules, so the cover and back cover can print
 * full-bleed without them.
 */
export interface FlowPrint {
  preferCSSPageSize: true;
  displayHeaderFooter: false;
}

export function flowPrint(): FlowPrint {
  return { preferCSSPageSize: true, displayHeaderFooter: false };
}

/**
 * Builds the full HTML document for one round.
 *
 * The PDF renderer calls it twice: it prints once, reads the page every section
 * starts on, and prints again with those numbers in the contents page.
 */
export function renderReportHtml(vm: ReportViewModel, opts: RenderOptions = {}): string {
  // React must be in scope: tsx compiles this file with the classic JSX runtime.
  void React;
  const look = opts.template ?? DEFAULT_REPORT_TEMPLATE;
  const body = renderToStaticMarkup(
    look === 'lines' ? <FineLinesReport vm={vm} tocPages={opts.tocPages} /> : <SwiftAntReport vm={vm} tocPages={opts.tocPages} look={look} />,
  );
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escape(vm.engagement.title)} · ${escape(vm.round.label)}</title>
<style>${opts.fontCss ?? ''}${SWIFTANT_CSS}${LOOK_CSS[look]}${swiftantPageCss(vm)}</style>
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

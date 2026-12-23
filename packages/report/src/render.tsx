import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReportViewModel } from '@vapt/shared';
import { SwiftAntReport, swiftantHeader, swiftantFooter } from './components/swiftant/SwiftAntReport';
import { SWIFTANT_CSS } from './components/swiftant/styles';

export interface RenderOptions {
  tocPages?: Record<string, number>; // heading id → page number (second pass)
  fontCss?: string; // @font-face rules (data: URLs) for a font the machine lacks
}

/** Print settings: the report's pages flow on Letter paper with a running header and footer. */
export interface FlowPrint {
  width: string;
  height: string;
  margin: { top: string; right: string; bottom: string; left: string };
  headerTemplate: string;
  footerTemplate: string;
}

export function flowPrint(vm: ReportViewModel, opts: RenderOptions = {}): FlowPrint {
  return {
    width: '8.5in',
    height: '11in',
    margin: { top: '0.75in', right: '0.73in', bottom: '0.695in', left: '0.778in' },
    headerTemplate: `<style>${opts.fontCss ?? ''}</style>${renderToStaticMarkup(swiftantHeader(vm))}`,
    footerTemplate: renderToStaticMarkup(swiftantFooter(vm)),
  };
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
  const body = renderToStaticMarkup(<SwiftAntReport vm={vm} tocPages={opts.tocPages} />);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escape(vm.engagement.title)} · ${escape(vm.round.label)}</title>
<style>${opts.fontCss ?? ''}${SWIFTANT_CSS}</style>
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

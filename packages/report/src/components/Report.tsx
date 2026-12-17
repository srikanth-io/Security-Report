import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import type { RenderOptions } from '../render';
import { CoverPage } from './CoverPage';
import { DocumentControlPage } from './DocumentControlPage';
import { TableOfContents } from './TableOfContents';
import { FindingsSummaryPage } from './FindingsSummaryPage';
import { FindingPages } from './FindingPages';
import { AppendixDPage } from './AppendixDPage';

export function Report({
  vm,
  opts,
}: {
  vm: ReportViewModel;
  opts: RenderOptions;
}) {
  const totalPages = opts.pageCount ?? '—';
  const pageCtx = { classification: vm.classification, totalPages };

  return (
    <>
      <CoverPage vm={vm} ctx={pageCtx} />
      <DocumentControlPage vm={vm} ctx={pageCtx} />
      <TableOfContents vm={vm} ctx={pageCtx} tocPages={opts.tocPages} />
      <FindingsSummaryPage vm={vm} ctx={pageCtx} />
      {/* Phase 0 only renders one finding in full; the full engine loops here. */}
      {vm.findings[0] ? <FindingPages finding={vm.findings[0]} ctx={pageCtx} /> : null}
      <AppendixDPage vm={vm} ctx={pageCtx} />
    </>
  );
}

export interface PageCtx {
  classification: string;
  totalPages: number | string;
}

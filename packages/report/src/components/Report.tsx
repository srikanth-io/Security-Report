import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import type { RenderOptions } from '../render';
import { CoverPage } from './CoverPage';
import { DocumentControlPage } from './DocumentControlPage';
import { TableOfContents } from './TableOfContents';
import { ExecutiveSummaryPage } from './ExecutiveSummaryPage';
import { ScopePage } from './ScopePage';
import { RiskRatingPage } from './RiskRatingPage';
import { FindingsSummaryPage } from './FindingsSummaryPage';
import { FindingPages } from './FindingPages';
import { RoadmapPage } from './RoadmapPage';
import { AppendixAPage } from './AppendixAPage';
import { AppendixBPage } from './AppendixBPage';
import { AppendixCPage } from './AppendixCPage';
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
      <ExecutiveSummaryPage vm={vm} ctx={pageCtx} />
      <ScopePage vm={vm} ctx={pageCtx} />
      <RiskRatingPage vm={vm} ctx={pageCtx} />
      <FindingsSummaryPage vm={vm} ctx={pageCtx} />
      {/* Phase 0 only rendered one finding in full; now we fully render every
          live finding in report order. */}
      {vm.findings.map((f) => (
        <FindingPages key={f.code} finding={f} ctx={pageCtx} />
      ))}
      <RoadmapPage vm={vm} ctx={pageCtx} />
      <AppendixAPage vm={vm} ctx={pageCtx} />
      <AppendixBPage vm={vm} ctx={pageCtx} />
      <AppendixCPage vm={vm} ctx={pageCtx} />
      <AppendixDPage vm={vm} ctx={pageCtx} />
    </>
  );
}

export interface PageCtx {
  classification: string;
  totalPages: number | string;
}

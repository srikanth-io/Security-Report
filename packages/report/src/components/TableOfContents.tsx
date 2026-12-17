import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import { labels } from '@vapt/content';
import type { PageCtx } from './Report';
import { Footer } from './Footer';

/**
 * Entries are built from the labels package so every heading number and
 * section title remains the single source of truth in packages/content.
 */
function buildEntries(): { id: string; label: string; level: 1 | 2 | 3 }[] {
  const L = labels.report;
  const n = L.sectionNumbers;
  const s = L.sections;
  const bullet = ' · ';
  return [
    { id: 'document-control', label: `${n.documentControl}${bullet}${s.documentControl}`, level: 1 },
    { id: 'exec-summary', label: `${n.executiveSummary}${bullet}${s.executiveSummary}`, level: 1 },
    { id: 'scope', label: `${n.scope}${bullet}${s.scope}`, level: 1 },
    { id: 'risk-rating', label: `${n.riskRating}${bullet}${s.riskRating}`, level: 1 },
    { id: 'findings-summary', label: `${n.findingsSummary}${bullet}${s.findingsSummary}`, level: 1 },
    { id: 'detailed-findings', label: `${n.detailedFindings}${bullet}${s.detailedFindings}`, level: 1 },
    { id: 'roadmap', label: `${n.roadmap}${bullet}${s.roadmap}`, level: 1 },
    { id: 'appendix-a', label: `${n.appendixA}${bullet}${s.appendixA}`, level: 1 },
    { id: 'appendix-b', label: `${n.appendixB}${bullet}${s.appendixB}`, level: 1 },
    { id: 'appendix-c', label: `${n.appendixC}${bullet}${s.appendixC}`, level: 1 },
    { id: 'appendix-d', label: `${n.appendixD}${bullet}${s.appendixD}`, level: 1 },
  ];
}

export function TableOfContents({
  vm,
  ctx,
  tocPages,
}: {
  vm: ReportViewModel;
  ctx: PageCtx;
  tocPages?: Record<string, number>;
}) {
  const engagementLine = `${labels.common.orgName} · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const L = labels.report;
  const ENTRIES = buildEntries();

  // Each finding also gets a lvl-3 entry under Detailed findings.
  const findingEntries = vm.findings.map((f) => ({
    id: `finding-${f.code}`,
    label: `${f.code} — ${f.shortTitle ?? f.title}`,
    level: 3 as const,
  }));

  const all = [
    ...ENTRIES.slice(0, 6),
    ...findingEntries,
    ...ENTRIES.slice(6),
  ];

  return (
    <section className="page" data-page="toc" data-heading-id="toc">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>
              {L.sectionNumbers.contents}
            </span>
            {' · '}
            {L.banners.contents}
          </div>
          <h2 className="title">{L.sections.toc}</h2>
        </div>
        <div>
          <div className="big">{all.length}</div>
          <div>{L.stats.entries}</div>
        </div>
      </div>

      <div className="card stack" style={{ padding: '14px 20px', gap: 6 }}>
        <div className="toc">
          {all.map((e) => {
            const pg = tocPages?.[e.id];
            return (
              <div key={e.id} className={`row lvl-${e.level}`}>
                <span>{e.label}</span>
                <span className="dots" aria-hidden="true" />
                <span className="pg-num">{pg ?? '—'}</span>
              </div>
            );
          })}
        </div>
      </div>

      <Footer ctx={ctx} pageNumber={3} engagementLine={engagementLine} />
    </section>
  );
}

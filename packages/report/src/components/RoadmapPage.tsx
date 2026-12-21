import * as React from 'react';
import type { ReportViewModel, RoadmapBucketVM } from '@vapt/shared';
import { labels } from '@vapt/content';
import type { PageCtx } from './Report';
import { Footer } from './Footer';

export function RoadmapPage({ vm, ctx }: { vm: ReportViewModel; ctx: PageCtx }) {
  const engagementLine = `${labels.common.orgName} · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const L = labels.report;

  const buckets: [string, RoadmapBucketVM, string][] = [
    ['P0', vm.roadmap.P0, L.priorityLabels.P0],
    ['P1', vm.roadmap.P1, L.priorityLabels.P1],
    ['P2', vm.roadmap.P2, L.priorityLabels.P2],
    // Columns the tester added on the board (P3..P9), after the standard three.
    ...(vm.roadmap.extra ?? []).map((b): [string, RoadmapBucketVM, string] => [b.priority, b, b.label]),
  ];
  const totalItems = buckets.reduce((n, [, b]) => n + b.items.length, 0);
  if (totalItems === 0) return null; // whole page left out when no items

  return (
    <section className="page" data-page="roadmap" data-heading-id="roadmap">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>
              {L.sectionNumbers.roadmap}
            </span>
            {' · '}
            {L.banners.roadmap}
          </div>
          <h2 className="title">{L.roadmapHeading}</h2>
        </div>
        <div>
          <div className="big">{totalItems}</div>
          <div>{L.stats.roadmapItems}</div>
        </div>
      </div>

      <p className="note inset" style={{ color: 'var(--ink-2)' }}>
        {L.roadmapIntro}
      </p>

      {buckets.map(([key, b, label]) =>
        b.items.length > 0 ? (
          <div key={key} className="card stack" style={{ padding: '12px 20px', gap: 8 }}>
            <div className="row between" style={{ alignItems: 'baseline' }}>
              <h3>{label}</h3>
              <span className="label">{b.timeline.toUpperCase()}</span>
            </div>
            <table className="t">
              <thead>
                <tr>
                  <th scope="col" style={{ width: '12%' }}>{L.tables.roadmap.finding}</th>
                  <th scope="col" style={{ width: '88%' }}>{L.tables.roadmap.action}</th>
                </tr>
              </thead>
              <tbody>
                {b.items.map((it, i) => (
                  <tr key={i}>
                    <th scope="row">{it.findingCode}</th>
                    <td>{it.actionText}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null,
      )}

      <Footer ctx={ctx} pageNumber={100} engagementLine={engagementLine} />
    </section>
  );
}

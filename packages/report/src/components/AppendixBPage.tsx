import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import { content, labels } from '@vapt/content';
import type { PageCtx } from './Report';
import { Footer } from './Footer';
import { formatDate } from './util';

export function AppendixBPage({ vm, ctx }: { vm: ReportViewModel; ctx: PageCtx }) {
  const engagementLine = `${labels.common.orgName} · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const b = content.reportText.appendixB;
  const L = labels.report;

  // Per the template corrections (CLAUDE.md section 12), an empty incident
  // log drops the whole appendix. No "N/A".
  if (vm.incidents.length === 0) return null;

  return (
    <section className="page" data-page="appendix-b" data-heading-id="appendix-b">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>
              {L.sectionNumbers.appendixB}
            </span>
            {' · '}
            {L.banners.appendix}
          </div>
          <h2 className="title">{b.subtitle}</h2>
        </div>
        <div>
          <div className="big">{vm.incidents.length}</div>
          <div>{L.stats.incidentsRecorded}</div>
        </div>
      </div>

      <p className="note inset" style={{ color: 'var(--ink-2)' }}>
        {b.intro}
      </p>

      <div className="card" style={{ padding: '6px 20px' }}>
        <table className="t">
          <thead>
            <tr>
              <th scope="col" style={{ width: '16%' }}>{L.tables.incidents.date}</th>
              <th scope="col" style={{ width: '60%' }}>{L.tables.incidents.description}</th>
              <th scope="col" style={{ width: '24%' }}>{L.tables.incidents.cleanup}</th>
            </tr>
          </thead>
          <tbody>
            {vm.incidents.map((i, idx) => (
              <tr key={idx}>
                <th scope="row">{formatDate(i.date)}</th>
                <td>{i.description}</td>
                <td>{i.cleanupStatus}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Footer ctx={ctx} pageNumber={114} engagementLine={engagementLine} />
    </section>
  );
}

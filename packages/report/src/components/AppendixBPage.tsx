import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import { content } from '@vapt/content';
import type { PageCtx } from './Report';
import { Footer } from './Footer';
import { formatDate } from './util';

export function AppendixBPage({ vm, ctx }: { vm: ReportViewModel; ctx: PageCtx }) {
  const engagementLine = `SwiftAnt Security · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const b = content.reportText.appendixB;

  // Per the template corrections (CLAUDE.md section 12), an empty incident
  // log drops the whole appendix. No "N/A".
  if (vm.incidents.length === 0) return null;

  return (
    <section className="page" data-page="appendix-b" data-heading-id="appendix-b">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>B</span> · APPENDIX
          </div>
          <h2 className="title">{b.subtitle}</h2>
        </div>
        <div>
          <div className="big">{vm.incidents.length}</div>
          <div>incidents recorded</div>
        </div>
      </div>

      <p className="note inset" style={{ color: 'var(--ink-2)' }}>
        {b.intro}
      </p>

      <div className="card" style={{ padding: '6px 20px' }}>
        <table className="t">
          <thead>
            <tr>
              <th scope="col" style={{ width: '16%' }}>Date</th>
              <th scope="col" style={{ width: '60%' }}>Description</th>
              <th scope="col" style={{ width: '24%' }}>Cleanup</th>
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

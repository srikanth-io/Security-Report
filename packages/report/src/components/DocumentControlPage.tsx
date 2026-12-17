import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import type { PageCtx } from './Report';
import { Footer } from './Footer';
import { formatDate } from './util';

export function DocumentControlPage({
  vm,
  ctx,
}: {
  vm: ReportViewModel;
  ctx: PageCtx;
}) {
  const eng = vm.engagement;
  const round = vm.round;
  const engagementLine = `SwiftAnt Security · ${eng.targetName} (${eng.environment})`;

  // Each kv row left out when its value is empty
  const rows: Array<[string, string]> = [
    ['Report title', `${eng.title} VAPT report`],
    ['Client', eng.clientName],
    ['Prepared by', eng.preparedBy],
    ['Target environment', `${eng.environment} only. Production is out of scope`],
    ['Testing approach', eng.approach],
    ['Test cases executed', `${eng.testCasesExecuted} across ${eng.phaseCount} PTES phases`],
    ['Frameworks', eng.frameworks.join(' · ')],
    ['Classification', vm.classification],
  ];

  return (
    <section className="page" data-page="document-control" data-heading-id="document-control">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>01</span> · DOCUMENT
          </div>
          <h2 className="title">Document control</h2>
        </div>
        <div>
          <div className="big">{round.label}</div>
          <div>report version</div>
        </div>
      </div>

      <div className="card" style={{ padding: '6px 20px' }}>
        <table className="t kv">
          <tbody>
            {rows
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <tr key={k}>
                  <th scope="row">{k}</th>
                  <td>{v}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {vm.versionHistory.length > 0 ? (
        <div className="card stack" style={{ padding: '14px 20px 6px', gap: 4 }}>
          <h3>Version history</h3>
          <table className="t">
            <thead>
              <tr>
                <th scope="col" style={{ width: '12%' }}>Round</th>
                <th scope="col" style={{ width: '20%' }}>Date</th>
                <th scope="col" style={{ width: '18%' }}>Tested build</th>
                <th scope="col" style={{ width: '50%' }}>Summary</th>
              </tr>
            </thead>
            <tbody>
              {vm.versionHistory.map((r) => (
                <tr key={r.label}>
                  <th scope="row" className={r.isCurrent ? 'accent' : undefined}>{r.label}</th>
                  <td>{formatDate(r.date)}</td>
                  <td>{r.build}</td>
                  <td>{r.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="grid-2">
        <div className="soft note">
          <div className="label" style={{ marginBottom: 4 }}>DISTRIBUTION</div>
          For the named recipients only. Not to be forwarded, copied or disclosed without written consent from SwiftAnt Security.
        </div>
        <div className="soft note">
          <div className="label" style={{ marginBottom: 4 }}>RETENTION</div>
          Keep for the remediation and verification cycle. Destroy or archive securely once every finding is closed.
        </div>
      </div>

      <Footer ctx={ctx} pageNumber={2} engagementLine={engagementLine} />
    </section>
  );
}

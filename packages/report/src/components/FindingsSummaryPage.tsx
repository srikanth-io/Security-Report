import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import type { PageCtx } from './Report';
import { Footer } from './Footer';
import { severityBarColor, severityClass, statusPillClass } from './util';

export function FindingsSummaryPage({
  vm,
  ctx,
}: {
  vm: ReportViewModel;
  ctx: PageCtx;
}) {
  const engagementLine = `SwiftAnt Security · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const sev = vm.severityTotals;
  const liveCount =
    sev.Critical + sev.High + sev.Medium + sev.Low + sev.Informational;

  const segments: { count: number; color: string }[] = [
    { count: sev.Critical, color: 'var(--crit)' },
    { count: sev.High, color: 'var(--high)' },
    { count: sev.Medium, color: 'var(--med)' },
    { count: sev.Low, color: 'var(--low)' },
    { count: sev.Informational, color: 'var(--info)' },
  ].filter((s) => s.count > 0);

  return (
    <section className="page" data-page="findings-summary" data-heading-id="findings-summary">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>05</span> · SUMMARY
          </div>
          <h2 className="title">Findings summary</h2>
        </div>
        <div>
          <div className="big">{liveCount}</div>
          <div>live findings in {vm.round.label}</div>
        </div>
      </div>

      <div className="stack inset" style={{ gap: 10 }}>
        <div className="bar" role="img">
          {segments.map((s, i) => (
            <div key={i} style={{ flex: s.count, background: s.color }} />
          ))}
        </div>
        <div className="legend">
          <span><b>{sev.Critical}</b> Critical</span>
          <span><b>{sev.High}</b> High</span>
          <span><b>{sev.Medium}</b> Medium</span>
          <span><b>{sev.Low}</b> Low</span>
          <span><b>{sev.Informational}</b> Informational</span>
          {sev.closedSinceInitial != null ? (
            <span style={{ marginLeft: 'auto' }}>
              {sev.closedSinceInitial} closed since v1.0, see Appendix D
            </span>
          ) : null}
        </div>
      </div>

      <div className="card" style={{ padding: '6px 18px' }}>
        <table className="t">
          <thead>
            <tr>
              <th scope="col" style={{ width: '9%' }}>ID</th>
              <th scope="col" style={{ width: '13%' }}>Severity</th>
              <th scope="col" style={{ width: '14%' }}>CVSS</th>
              <th scope="col" style={{ width: '38%' }}>Title</th>
              <th scope="col" style={{ width: '8%' }}>OWASP</th>
              <th scope="col" style={{ width: '18%' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {vm.findings.map((f) => (
              <tr key={f.code}>
                <th scope="row">{f.code}</th>
                <td>
                  <span className={`pill ${severityClass(f.severity)}`}>{f.severity}</span>
                </td>
                <td>
                  <div className="cvss">
                    <span className="n">{f.cvssScore.toFixed(1)}</span>
                    <span className="track">
                      <span
                        className="fill"
                        style={{
                          width: `${Math.round(f.cvssScore * 10)}%`,
                          background: severityBarColor(f.severity),
                        }}
                      />
                    </span>
                  </div>
                </td>
                <td>{f.shortTitle ?? f.title}</td>
                <td className="mono">{(f.owaspTop10 ?? '').replace('A0', 'A').split(':')[0]}</td>
                <td>
                  <span className={`pill ${statusPillClass(f.status)}`}>{f.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Footer ctx={ctx} pageNumber={11} engagementLine={engagementLine} />
    </section>
  );
}

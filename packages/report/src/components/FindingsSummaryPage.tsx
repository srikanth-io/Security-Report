import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import { labels } from '@vapt/content';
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
  const engagementLine = `${labels.common.orgName} · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const sev = vm.severityTotals;
  const L = labels.report;
  const liveCount =
    sev.Critical + sev.High + sev.Medium + sev.Low + sev.Informational;

  const segments: { count: number; color: string }[] = [
    { count: sev.Critical, color: 'var(--crit)' },
    { count: sev.High, color: 'var(--high)' },
    { count: sev.Medium, color: 'var(--med)' },
    { count: sev.Low, color: 'var(--low)' },
    { count: sev.Informational, color: 'var(--info)' },
  ].filter((s) => s.count > 0);

  const liveLine = `${L.stats.liveFindingsIn} ${vm.round.label}`;
  const closedSinceLine =
    sev.closedSinceInitial != null
      ? `${sev.closedSinceInitial} ${L.stats.closedSinceInitialNote}`
      : null;

  return (
    <section className="page" data-page="findings-summary" data-heading-id="findings-summary">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>
              {L.sectionNumbers.findingsSummary}
            </span>
            {' · '}
            {L.banners.findingsSummary}
          </div>
          <h2 className="title">{L.sections.findingsSummary}</h2>
        </div>
        <div>
          <div className="big">{liveCount}</div>
          <div>{liveLine}</div>
        </div>
      </div>

      <div className="stack inset" style={{ gap: 10 }}>
        <div className="bar" role="img">
          {segments.map((s, i) => (
            <div key={i} style={{ flex: s.count, background: s.color }} />
          ))}
        </div>
        <div className="legend">
          <span>
            <b>{sev.Critical}</b>
            {' '}
            {L.severity.Critical}
          </span>
          <span>
            <b>{sev.High}</b>
            {' '}
            {L.severity.High}
          </span>
          <span>
            <b>{sev.Medium}</b>
            {' '}
            {L.severity.Medium}
          </span>
          <span>
            <b>{sev.Low}</b>
            {' '}
            {L.severity.Low}
          </span>
          <span>
            <b>{sev.Informational}</b>
            {' '}
            {L.severity.Informational}
          </span>
          {closedSinceLine ? (
            <span style={{ marginLeft: 'auto' }}>{closedSinceLine}</span>
          ) : null}
        </div>
      </div>

      <div className="card" style={{ padding: '6px 18px' }}>
        <table className="t">
          <thead>
            <tr>
              <th scope="col" style={{ width: '9%' }}>{L.tables.findingsSummary.id}</th>
              <th scope="col" style={{ width: '13%' }}>{L.tables.findingsSummary.severity}</th>
              <th scope="col" style={{ width: '14%' }}>{L.tables.findingsSummary.cvss}</th>
              <th scope="col" style={{ width: '38%' }}>{L.tables.findingsSummary.title}</th>
              <th scope="col" style={{ width: '8%' }}>{L.tables.findingsSummary.owasp}</th>
              <th scope="col" style={{ width: '18%' }}>{L.tables.findingsSummary.status}</th>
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

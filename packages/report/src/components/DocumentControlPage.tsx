import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import { content, labels } from '@vapt/content';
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
  const engagementLine = `${labels.common.orgName} · ${eng.targetName} (${eng.environment})`;
  const L = labels.report;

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
            <span className="accent" style={{ fontWeight: 500 }}>
              {L.sectionNumbers.documentControl}
            </span>
            {' · '}
            {L.banners.documentControl}
          </div>
          <h2 className="title">{L.sections.documentControl}</h2>
        </div>
        <div>
          <div className="big">{round.label}</div>
          <div>{L.stats.reportVersion}</div>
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
          <h3>{L.headings.versionHistory}</h3>
          <table className="t">
            <thead>
              <tr>
                <th scope="col" style={{ width: '12%' }}>{L.tables.versionHistory.round}</th>
                <th scope="col" style={{ width: '20%' }}>{L.tables.versionHistory.date}</th>
                <th scope="col" style={{ width: '18%' }}>{L.tables.versionHistory.testedBuild}</th>
                <th scope="col" style={{ width: '50%' }}>{L.tables.versionHistory.summary}</th>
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

      <CorrectionChanges vm={vm} />

      <div className="grid-2">
        <div className="soft note">
          <div className="label" style={{ marginBottom: 4 }}>{L.panels.distribution}</div>
          {content.reportText.distribution}
        </div>
        <div className="soft note">
          <div className="label" style={{ marginBottom: 4 }}>{L.panels.retention}</div>
          {content.reportText.retention}
        </div>
      </div>

      <Footer ctx={ctx} pageNumber={2} engagementLine={engagementLine} />
    </section>
  );
}

/**
 * Correction rounds only: the derived list of what this version changed
 * against the round it corrects. Left out entirely when there is nothing
 * to list (conditional rendering rule, §11).
 */
function CorrectionChanges({ vm }: { vm: ReportViewModel }) {
  const c = vm.correctionChanges;
  if (!c) return null;
  const L = labels.report;
  const F = L.correctionFields as Record<string, string>;
  const names = (keys: string[]) => keys.map((k) => F[k] ?? k).join(', ');
  const reportLevel = [...c.narrative, ...(c.roadmapChanged ? ['roadmap'] : [])];
  return (
    <div className="card stack" style={{ padding: '14px 20px 6px', gap: 4 }}>
      <h3>{L.headings.correctionChanges}</h3>
      <p className="note" style={{ margin: '0 0 6px' }}>{L.correctionIntro.replace('{source}', c.sourceLabel)}</p>
      <table className="t">
        <thead>
          <tr>
            <th scope="col" style={{ width: '34%' }}>{L.tables.correctionChanges.finding}</th>
            <th scope="col" style={{ width: '30%' }}>{L.tables.correctionChanges.changed}</th>
            <th scope="col" style={{ width: '36%' }}>{L.tables.correctionChanges.note}</th>
          </tr>
        </thead>
        <tbody>
          {reportLevel.length > 0 ? (
            <tr>
              <th scope="row">{L.correctionReportLevel}</th>
              <td>{names(reportLevel)}</td>
              <td />
            </tr>
          ) : null}
          {c.findings.map((f) => (
            <tr key={f.code}>
              <th scope="row">
                <span className="mono">{f.code}</span> {f.title}
              </th>
              <td>{names(f.fields)}</td>
              <td>{f.note ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

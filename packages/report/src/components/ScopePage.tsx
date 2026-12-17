import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import { content, labels } from '@vapt/content';
import type { PageCtx } from './Report';
import { Footer } from './Footer';

export function ScopePage({ vm, ctx }: { vm: ReportViewModel; ctx: PageCtx }) {
  const engagementLine = `${labels.common.orgName} · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const s = content.reportText.scope;
  const L = labels.report;

  // Conditional rendering per CLAUDE.md section 11: a table with no rows is
  // left out entirely (heading included).
  const showAssets = vm.scope.assets.length > 0;
  const showExclusions = vm.scope.exclusions.length > 0;
  const showConstraints = vm.scope.constraints.length > 0;
  const showTools = vm.methodology.tools.length > 0;
  const showPhases = vm.methodology.phases.length > 0;

  // The "test cases across N phases" stat line, built from content keys.
  const testCasesLine = `${L.stats.testCasesAcross} ${vm.engagement.phaseCount} ${L.stats.phasesWord}`;

  return (
    <section className="page" data-page="scope" data-heading-id="scope">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>
              {L.sectionNumbers.scope}
            </span>
            {' · '}
            {L.banners.scope}
          </div>
          <h2 className="title">{L.sections.scope}</h2>
        </div>
        <div>
          <div className="big">{vm.engagement.testCasesExecuted}</div>
          <div>{testCasesLine}</div>
        </div>
      </div>

      {showAssets ? (
        <div className="card stack" style={{ padding: '12px 20px 6px', gap: 6 }}>
          <h3>{s.assetsHeading}</h3>
          <table className="t">
            <thead>
              <tr>
                <th scope="col" style={{ width: '32%' }}>{L.tables.scopeAssets.asset}</th>
                <th scope="col" style={{ width: '32%' }}>{L.tables.scopeAssets.url}</th>
                <th scope="col" style={{ width: '36%' }}>{L.tables.scopeAssets.stack}</th>
              </tr>
            </thead>
            <tbody>
              {vm.scope.assets.map((a) => (
                <tr key={a.name}>
                  <th scope="row">{a.name}</th>
                  <td className="mono small">{a.url ?? ''}</td>
                  <td>{a.stackNotes ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="grid-2">
        {showExclusions ? (
          <div className="soft stack" style={{ gap: 6 }}>
            <div className="label">{s.exclusionsHeading.toUpperCase()}</div>
            <ul className="points">
              {vm.scope.exclusions.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {showConstraints ? (
          <div className="soft stack" style={{ gap: 6 }}>
            <div className="label">{s.constraintsHeading.toUpperCase()}</div>
            <ul className="points">
              {vm.scope.constraints.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {showPhases ? (
        <div className="card stack" style={{ padding: '12px 20px 6px', gap: 6 }}>
          <h3>{s.phasesHeading}</h3>
          <table className="t">
            <thead>
              <tr>
                <th scope="col" style={{ width: '70%' }}>{L.tables.methodology.phase}</th>
                <th scope="col" style={{ width: '30%' }}>{L.tables.methodology.status}</th>
              </tr>
            </thead>
            <tbody>
              {vm.methodology.phases.map((p, i) => (
                <tr key={i}>
                  <th scope="row">{p.name}</th>
                  <td>{p.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {showTools ? (
        <div className="card stack" style={{ padding: '12px 20px 6px', gap: 6 }}>
          <h3>{s.toolsHeading}</h3>
          <table className="t">
            <thead>
              <tr>
                <th scope="col" style={{ width: '30%' }}>{L.tables.tools.tool}</th>
                <th scope="col" style={{ width: '70%' }}>{L.tables.tools.use}</th>
              </tr>
            </thead>
            <tbody>
              {vm.methodology.tools.map((t, i) => (
                <tr key={i}>
                  <th scope="row">{t.name}</th>
                  <td>{t.use}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <Footer ctx={ctx} pageNumber={5} engagementLine={engagementLine} />
    </section>
  );
}

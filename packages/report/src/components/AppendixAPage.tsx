import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import { content, labels } from '@vapt/content';
import type { PageCtx } from './Report';
import { Footer } from './Footer';

export function AppendixAPage({ vm, ctx }: { vm: ReportViewModel; ctx: PageCtx }) {
  const engagementLine = `${labels.common.orgName} · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const a = content.reportText.appendixA;
  const L = labels.report;

  const showTestAccounts = vm.testAccounts.length > 0;
  const showGlossary = vm.glossary.length > 0;
  const showOwasp = vm.owaspCoverage.length > 0;
  const showReferences = vm.references.length > 0;

  if (!showTestAccounts && !showGlossary && !showOwasp && !showReferences) return null;

  const entriesCount =
    vm.testAccounts.length + vm.glossary.length + vm.references.length;

  const owaspStateLabel = (state: string): { pill: string; text: string } => {
    if (state === 'tested-with-findings') {
      return { pill: 'st-confirmed', text: 'Tested, findings' };
    }
    if (state === 'tested-no-findings') {
      return { pill: 'st-closed', text: 'Tested, no findings' };
    }
    return { pill: 'st-none', text: 'Not tested' };
  };

  return (
    <section className="page" data-page="appendix-a" data-heading-id="appendix-a">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>
              {L.sectionNumbers.appendixA}
            </span>
            {' · '}
            {L.banners.appendix}
          </div>
          <h2 className="title">{a.subtitle}</h2>
        </div>
        <div>
          <div className="big">{entriesCount}</div>
          <div>{L.stats.entries}</div>
        </div>
      </div>

      {showTestAccounts ? (
        <div className="card stack" style={{ padding: '12px 20px 6px', gap: 6 }}>
          <h3>{a.testAccountsHeading}</h3>
          <table className="t">
            <thead>
              <tr>
                <th scope="col" style={{ width: '24%' }}>{L.tables.testAccounts.role}</th>
                <th scope="col" style={{ width: '16%' }}>{L.tables.testAccounts.tenant}</th>
                <th scope="col" style={{ width: '28%' }}>{L.tables.testAccounts.identifier}</th>
                <th scope="col" style={{ width: '32%' }}>{L.tables.testAccounts.notes}</th>
              </tr>
            </thead>
            <tbody>
              {vm.testAccounts.map((t, i) => (
                <tr key={i}>
                  <th scope="row">{t.role}</th>
                  <td>{t.tenant ?? ''}</td>
                  <td className="mono small">{t.maskedIdentifier}</td>
                  <td>{t.notes ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {showGlossary ? (
        <div className="card stack" style={{ padding: '12px 20px 6px', gap: 6 }}>
          <h3>{a.glossaryHeading}</h3>
          <table className="t kv">
            <tbody>
              {vm.glossary.map((g) => (
                <tr key={g.term}>
                  <th scope="row">{g.term}</th>
                  <td>{g.definition}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {showOwasp ? (
        <div className="card stack" style={{ padding: '12px 20px 6px', gap: 6 }}>
          <h3>{a.owaspCoverageHeading}</h3>
          <p className="small">{a.owaspCoverageIntro}</p>
          <table className="t">
            <thead>
              <tr>
                <th scope="col" style={{ width: '58%' }}>{L.tables.owaspCoverage.category}</th>
                <th scope="col" style={{ width: '22%' }}>{L.tables.owaspCoverage.state}</th>
                <th scope="col" style={{ width: '20%' }}>{L.tables.owaspCoverage.findings}</th>
              </tr>
            </thead>
            <tbody>
              {vm.owaspCoverage.map((row) => {
                const s = owaspStateLabel(row.state);
                return (
                  <tr key={row.code}>
                    <th scope="row" className="mono small">{row.code}</th>
                    <td><span className={`pill ${s.pill}`}>{s.text}</span></td>
                    <td>{row.findingCount}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {showReferences ? (
        <div className="card stack" style={{ padding: '12px 20px 6px', gap: 6 }}>
          <h3>{a.referencesHeading}</h3>
          <table className="t">
            <thead>
              <tr>
                <th scope="col" style={{ width: '36%' }}>{L.tables.references.reference}</th>
                <th scope="col" style={{ width: '64%' }}>{L.tables.references.url}</th>
              </tr>
            </thead>
            <tbody>
              {vm.references.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  <td className="mono small">{r.url}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <Footer ctx={ctx} pageNumber={112} engagementLine={engagementLine} />
    </section>
  );
}

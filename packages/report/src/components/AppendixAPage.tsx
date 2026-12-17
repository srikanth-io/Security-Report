import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import { content } from '@vapt/content';
import type { PageCtx } from './Report';
import { Footer } from './Footer';

export function AppendixAPage({ vm, ctx }: { vm: ReportViewModel; ctx: PageCtx }) {
  const engagementLine = `SwiftAnt Security · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const a = content.reportText.appendixA;

  const showTestAccounts = vm.testAccounts.length > 0;
  const showGlossary = vm.glossary.length > 0;
  const showOwasp = vm.owaspCoverage.length > 0;
  const showReferences = vm.references.length > 0;

  if (!showTestAccounts && !showGlossary && !showOwasp && !showReferences) return null;

  return (
    <section className="page" data-page="appendix-a" data-heading-id="appendix-a">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>A</span> · APPENDIX
          </div>
          <h2 className="title">{a.subtitle}</h2>
        </div>
        <div>
          <div className="big">{vm.testAccounts.length + vm.glossary.length + vm.references.length}</div>
          <div>entries</div>
        </div>
      </div>

      {showTestAccounts ? (
        <div className="card stack" style={{ padding: '12px 20px 6px', gap: 6 }}>
          <h3>{a.testAccountsHeading}</h3>
          <table className="t">
            <thead>
              <tr>
                <th scope="col" style={{ width: '24%' }}>Role</th>
                <th scope="col" style={{ width: '16%' }}>Tenant</th>
                <th scope="col" style={{ width: '28%' }}>Identifier</th>
                <th scope="col" style={{ width: '32%' }}>Notes</th>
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
                <th scope="col" style={{ width: '58%' }}>Category</th>
                <th scope="col" style={{ width: '22%' }}>State</th>
                <th scope="col" style={{ width: '20%' }}>Findings</th>
              </tr>
            </thead>
            <tbody>
              {vm.owaspCoverage.map((row) => {
                const pill =
                  row.state === 'tested-with-findings'
                    ? 'st-confirmed'
                    : row.state === 'tested-no-findings'
                      ? 'st-closed'
                      : 'st-none';
                const label =
                  row.state === 'tested-with-findings'
                    ? 'Tested, findings'
                    : row.state === 'tested-no-findings'
                      ? 'Tested, no findings'
                      : 'Not tested';
                return (
                  <tr key={row.code}>
                    <th scope="row" className="mono small">{row.code}</th>
                    <td><span className={`pill ${pill}`}>{label}</span></td>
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
                <th scope="col" style={{ width: '36%' }}>Reference</th>
                <th scope="col" style={{ width: '64%' }}>URL</th>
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

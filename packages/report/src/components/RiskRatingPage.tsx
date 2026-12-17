import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import { content } from '@vapt/content';
import type { PageCtx } from './Report';
import { Footer } from './Footer';

export function RiskRatingPage({
  vm,
  ctx,
}: {
  vm: ReportViewModel;
  ctx: PageCtx;
}) {
  const engagementLine = `SwiftAnt Security · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const r = content.reportText.riskRating;
  const bands = content.reportText.severityBands;
  const statuses = content.reportText.statusDefinitions;
  const fwk = content.reportText.frameworks;

  return (
    <section className="page" data-page="risk-rating" data-heading-id="risk-rating">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>04</span> · FRAMEWORK
          </div>
          <h2 className="title">{r.heading}</h2>
        </div>
        <div>
          <div className="big">CVSS</div>
          <div>v3.1</div>
        </div>
      </div>

      <div className="card stack" style={{ gap: 8 }}>
        <p>{r.intro}</p>
        <p className="small">{r.cvssDescription}</p>
      </div>

      <div className="card stack" style={{ padding: '12px 20px 6px', gap: 6 }}>
        <h3>{bands.heading}</h3>
        <p className="small">{bands.intro}</p>
        <table className="t">
          <thead>
            <tr>
              <th scope="col" style={{ width: '18%' }}>Severity</th>
              <th scope="col" style={{ width: '18%' }}>Score range</th>
              <th scope="col" style={{ width: '64%' }}>Meaning</th>
            </tr>
          </thead>
          <tbody>
            {bands.rows.map((row) => (
              <tr key={row.name}>
                <th scope="row">
                  <span className={`pill sev-${row.name.toLowerCase().slice(0, 4)}`}>
                    {row.name}
                  </span>
                </th>
                <td className="mono small">{row.range}</td>
                <td>{row.meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid-2">
        <div className="soft stack" style={{ gap: 6 }}>
          <div className="label">{fwk.heading.toUpperCase()}</div>
          <p className="small">{fwk.intro}</p>
          <ul className="points">
            {fwk.list.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
        <div className="soft stack" style={{ gap: 6 }}>
          <div className="label">OVERRIDE POLICY</div>
          <p className="small">{r.overridePolicy}</p>
        </div>
      </div>

      <Footer ctx={ctx} pageNumber={9} engagementLine={engagementLine} />
    </section>
  );
}

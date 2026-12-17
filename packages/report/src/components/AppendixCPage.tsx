import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import { content } from '@vapt/content';
import type { PageCtx } from './Report';
import { Footer } from './Footer';

export function AppendixCPage({ vm, ctx }: { vm: ReportViewModel; ctx: PageCtx }) {
  const engagementLine = `SwiftAnt Security · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const c = content.reportText.appendixC;

  if (vm.evidenceRegister.length === 0) return null;

  return (
    <section className="page" data-page="appendix-c" data-heading-id="appendix-c">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>C</span> · APPENDIX
          </div>
          <h2 className="title">{c.subtitle}</h2>
        </div>
        <div>
          <div className="big">{vm.evidenceRegister.length}</div>
          <div>figures in {vm.round.label}</div>
        </div>
      </div>

      <p className="note inset" style={{ color: 'var(--ink-2)' }}>
        {c.intro}
      </p>

      <div className="card" style={{ padding: '6px 20px' }}>
        <table className="t">
          <thead>
            <tr>
              <th scope="col" style={{ width: '10%' }}>Fig.</th>
              <th scope="col" style={{ width: '12%' }}>Finding</th>
              <th scope="col" style={{ width: '58%' }}>Caption</th>
              <th scope="col" style={{ width: '10%' }}>Phase</th>
              <th scope="col" style={{ width: '10%' }}>Round</th>
            </tr>
          </thead>
          <tbody>
            {vm.evidenceRegister.map((r) => (
              <tr key={r.figureNumber}>
                <th scope="row">{r.figureNumber}</th>
                <td className="mono">{r.findingCode}</td>
                <td>{r.caption}</td>
                <td>
                  <span className={`pill ${r.phase === 'after' ? 'st-closed' : 'st-confirmed'}`}>
                    {r.phase === 'after' ? 'After' : 'Before'}
                  </span>
                </td>
                <td className="mono">{r.roundLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Footer ctx={ctx} pageNumber={115} engagementLine={engagementLine} />
    </section>
  );
}

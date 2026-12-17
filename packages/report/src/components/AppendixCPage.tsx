import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import { content, labels } from '@vapt/content';
import type { PageCtx } from './Report';
import { Footer } from './Footer';

export function AppendixCPage({ vm, ctx }: { vm: ReportViewModel; ctx: PageCtx }) {
  const engagementLine = `${labels.common.orgName} · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const c = content.reportText.appendixC;
  const L = labels.report;

  if (vm.evidenceRegister.length === 0) return null;

  const figuresLine = `${L.stats.figuresIn} ${vm.round.label}`;

  return (
    <section className="page" data-page="appendix-c" data-heading-id="appendix-c">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>
              {L.sectionNumbers.appendixC}
            </span>
            {' · '}
            {L.banners.appendix}
          </div>
          <h2 className="title">{c.subtitle}</h2>
        </div>
        <div>
          <div className="big">{vm.evidenceRegister.length}</div>
          <div>{figuresLine}</div>
        </div>
      </div>

      <p className="note inset" style={{ color: 'var(--ink-2)' }}>
        {c.intro}
      </p>

      <div className="card" style={{ padding: '6px 20px' }}>
        <table className="t">
          <thead>
            <tr>
              <th scope="col" style={{ width: '10%' }}>{L.tables.evidenceRegister.figure}</th>
              <th scope="col" style={{ width: '12%' }}>{L.tables.evidenceRegister.finding}</th>
              <th scope="col" style={{ width: '58%' }}>{L.tables.evidenceRegister.caption}</th>
              <th scope="col" style={{ width: '10%' }}>{L.tables.evidenceRegister.phase}</th>
              <th scope="col" style={{ width: '10%' }}>{L.tables.evidenceRegister.round}</th>
            </tr>
          </thead>
          <tbody>
            {vm.evidenceRegister.map((r) => {
              const phaseLabel = r.phase === 'after' ? 'After' : 'Before';
              return (
                <tr key={r.figureNumber}>
                  <th scope="row">{r.figureNumber}</th>
                  <td className="mono">{r.findingCode}</td>
                  <td>{r.caption}</td>
                  <td>
                    <span className={`pill ${r.phase === 'after' ? 'st-closed' : 'st-confirmed'}`}>
                      {phaseLabel}
                    </span>
                  </td>
                  <td className="mono">{r.roundLabel}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Footer ctx={ctx} pageNumber={115} engagementLine={engagementLine} />
    </section>
  );
}

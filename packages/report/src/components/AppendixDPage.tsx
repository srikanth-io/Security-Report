import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import { content, labels } from '@vapt/content';
import type { PageCtx } from './Report';
import { Footer } from './Footer';
import { statusPillClass } from './util';

export function AppendixDPage({
  vm,
  ctx,
}: {
  vm: ReportViewModel;
  ctx: PageCtx;
}) {
  const engagementLine = `${labels.common.orgName} · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const d = vm.appendixD;
  const L = labels.report;

  if (d.rounds.length === 0) return null; // IF: whole page left out when no retest has happened

  const roundLabels = d.rounds.map((r) => r.label).reverse(); // oldest first for the table header
  const headerRounds = [...roundLabels];

  // Closed since the initial round: findings Closed as of the current round.
  const closedSinceV1 = (d.rounds.find((r) => r.isCurrent) ?? d.rounds[0])?.closed ?? 0;

  // Closure-criterion blurb reused from the content package to avoid duplication.
  const closureCriterion = content.reportText.closureCriterion;

  return (
    <section className="page" data-page="appendix-d" data-heading-id="appendix-d">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>
              {L.sectionNumbers.appendixD}
            </span>
            {' · '}
            {L.banners.appendix}
          </div>
          <h2 className="title">{L.stats.retestResults}</h2>
        </div>
        <div>
          <div className="big">{closedSinceV1}</div>
          <div>{L.stats.closedSinceInitial}</div>
        </div>
      </div>

      <p className="note inset" style={{ color: 'var(--ink-2)' }}>
        {closureCriterion}
      </p>

      <div className="card stack" style={{ gap: 16 }}>
        {d.rounds.map((r) => {
          const segs = [
            { count: r.closed, color: 'var(--ok)', label: 'Closed', color2: '#11603A' },
            { count: r.failed, color: 'var(--high)', label: 'Retest failed', color2: '#8A3A00' },
            { count: r.reopened, color: 'var(--reopen)', label: 'Reopened', color2: '#5A27A6' },
            { count: r.newCount, color: 'var(--crit)', label: 'New', color2: '#9B1238' },
            { count: r.notRetested, color: '#D5DAE3', label: L.statusLabels.notRetested, color2: 'inherit' },
          ];
          const roundHeadline = r.isCurrent
            ? `This round · ${r.retested} ${L.stats.retestedAgainstBuild} ${r.testedBuild}`
            : `Previous round · ${r.retested} ${L.stats.retestedAgainstBuild} ${r.testedBuild}`;
          return (
            <div key={r.label} className="round stack">
              <div className="row" style={{ alignItems: 'baseline' }}>
                <span className={`name ${r.isCurrent ? 'accent' : ''}`}>{r.label}</span>
                <span className="note" style={{ color: 'var(--ink-2)' }}>
                  {roundHeadline}
                </span>
              </div>
              <div className="bar" aria-hidden="true">
                {segs.map((s, i) => (
                  <div key={i} style={{ flex: s.count, background: s.color }} />
                ))}
              </div>
              <div className="legend" style={{ gap: 16 }}>
                {segs.map((s) => (
                  <span key={s.label}>
                    <b style={{ color: s.color2 }}>{s.count}</b>
                    {' '}
                    {s.label}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {d.statusByRound.length > 0 ? (
        <div className="card stack" style={{ padding: '14px 18px 6px', gap: 4 }}>
          <h3>{L.headings.statusByRound}</h3>
          <table className="t">
            <thead>
              <tr>
                <th scope="col" style={{ width: '10%' }}>{L.tables.retestResults.id}</th>
                <th scope="col" style={{ width: '36%' }}>{L.tables.retestResults.finding}</th>
                {headerRounds.map((rl) => (
                  <th
                    key={rl}
                    scope="col"
                    style={{ width: `${54 / headerRounds.length}%` }}
                  >
                    {rl}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.statusByRound.map((row) => (
                <tr key={row.code}>
                  <th scope="row">{row.code}</th>
                  <td>{row.title}</td>
                  {headerRounds.map((rl) => {
                    const cell = row.statuses.find((c) => c.roundLabel === rl);
                    if (!cell || cell.status === 'Not yet found') {
                      return (
                        <td key={rl}>
                          <span className="small">{L.statusLabels.notYetFound}</span>
                        </td>
                      );
                    }
                    if (cell.status === 'Not retested') {
                      return (
                        <td key={rl}>
                          <span className="pill st-none">{L.statusLabels.notRetested}</span>
                        </td>
                      );
                    }
                    return (
                      <td key={rl}>
                        <span className={`pill ${statusPillClass(cell.status)}`}>
                          {cell.status}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {d.roundNote ? (
        <div className="round-note reopen">
          <span className="label">
            {L.panels.roundNote}
            {' · '}
            {d.roundNote.roundLabel}
            {' · '}
          </span>
          {d.roundNote.text}
        </div>
      ) : null}

      <Footer ctx={ctx} pageNumber={116} engagementLine={engagementLine} />
    </section>
  );
}

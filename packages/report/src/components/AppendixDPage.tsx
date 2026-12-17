import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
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
  const engagementLine = `SwiftAnt Security · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const d = vm.appendixD;
  if (d.rounds.length === 0) return null; // IF: whole page left out when no retest has happened

  const roundLabels = d.rounds.map((r) => r.label).reverse(); // oldest first for the table header
  const headerRounds = [...roundLabels];

  // Count closed since v1.0 across the current round
  const closedSinceV1 = d.rounds.reduce((n, r) => n + r.closed, 0);

  return (
    <section className="page" data-page="appendix-d" data-heading-id="appendix-d">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>D</span> · APPENDIX
          </div>
          <h2 className="title">Retest results</h2>
        </div>
        <div>
          <div className="big">{closedSinceV1}</div>
          <div>closed since v1.0</div>
        </div>
      </div>

      <p className="note inset" style={{ color: 'var(--ink-2)' }}>
        A finding is closed only when the fix is deployed, the original proof of concept no longer
        reproduces, and the retest evidence is recorded against the finding.
      </p>

      <div className="card stack" style={{ gap: 16 }}>
        {d.rounds.map((r) => {
          const segs = [
            { count: r.closed, color: 'var(--ok)', label: 'Closed', color2: '#11603A' },
            { count: r.failed, color: 'var(--high)', label: 'Retest failed', color2: '#8A3A00' },
            { count: r.reopened, color: 'var(--reopen)', label: 'Reopened', color2: '#5A27A6' },
            { count: r.newCount, color: 'var(--crit)', label: 'New', color2: '#9B1238' },
            { count: r.notRetested, color: '#D5DAE3', label: 'Not retested', color2: 'inherit' },
          ];
          return (
            <div key={r.label} className="round stack">
              <div className="row" style={{ alignItems: 'baseline' }}>
                <span className={`name ${r.isCurrent ? 'accent' : ''}`}>{r.label}</span>
                <span className="note" style={{ color: 'var(--ink-2)' }}>
                  {r.isCurrent ? 'This round · ' : 'Previous round · '}
                  {r.retested} retested against build {r.testedBuild}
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
                    <b style={{ color: s.color2 }}>{s.count}</b> {s.label}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {d.statusByRound.length > 0 ? (
        <div className="card stack" style={{ padding: '14px 18px 6px', gap: 4 }}>
          <h3>Status by round</h3>
          <table className="t">
            <thead>
              <tr>
                <th scope="col" style={{ width: '10%' }}>ID</th>
                <th scope="col" style={{ width: '36%' }}>Finding</th>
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
                          <span className="small">Not yet found</span>
                        </td>
                      );
                    }
                    if (cell.status === 'Not retested') {
                      return (
                        <td key={rl}>
                          <span className="pill st-none">Not retested</span>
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
            ROUND NOTE · {d.roundNote.roundLabel} ·{' '}
          </span>
          {d.roundNote.text}
        </div>
      ) : null}

      <Footer ctx={ctx} pageNumber={116} engagementLine={engagementLine} />
    </section>
  );
}

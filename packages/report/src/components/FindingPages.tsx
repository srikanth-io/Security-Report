import * as React from 'react';
import type { FindingVM } from '@vapt/shared';
import { labels } from '@vapt/content';
import type { PageCtx } from './Report';
import { Footer } from './Footer';
import {
  severityBarColor,
  severityClass,
  severityTintBg,
  statusPillClass,
} from './util';
import { formatDate } from './util';

export function FindingPages({
  finding: f,
  ctx,
}: {
  finding: FindingVM;
  ctx: PageCtx;
}) {
  const engagementLine = `${labels.common.orgName} · finding ${f.code}`;
  const headBg = severityTintBg(f.severity);
  const scoreBg = severityBarColor(f.severity);
  const L = labels.report;

  // Rail items. IF: each left out when empty — see CLAUDE.md §11 conditional rendering.
  const rail: { label: string; value: string }[] = [];
  if (f.owaspTop10) rail.push({ label: 'OWASP TOP 10', value: f.owaspTop10 });
  if (f.owaspApi) rail.push({ label: 'OWASP API', value: f.owaspApi });
  if (f.cweIds?.length) rail.push({ label: 'CWE', value: f.cweIds.join(', ') });
  if (f.affectedAsset) rail.push({ label: 'AFFECTED ASSET', value: f.affectedAsset });
  rail.push({ label: 'FIRST SEEN', value: f.firstSeenRoundLabel });
  rail.push({ label: 'LAST TESTED', value: f.lastTestedRoundLabel });

  const showHistory = (f.statusHistory?.length ?? 0) > 1;
  const showEvidence = f.evidence.length > 0;
  const showRemediation = f.remediation.length > 0;
  const showBusinessImpact = (f.businessImpact?.length ?? 0) > 0;

  // The continued-strip caption is built in JS so the connector stays out
  // of JSXText.
  const continuedCaption = `${f.shortTitle ?? f.title} · ${L.panels.continued}`;

  // "NOTE FOR <round> · " built as a single JS string.
  const currentRoundLabel = f.statusHistory?.find((n) => n.isCurrent)?.roundLabel ?? '';
  const noteForLine = `${L.panels.noteFor} ${currentRoundLabel} · `;

  return (
    <>
      <section
        className="page"
        data-page="finding"
        data-heading-id={`finding-${f.code}`}
      >
        <div className="finding-head" style={{ background: headBg }}>
          <div className="stack" style={{ gap: 10, alignItems: 'flex-start' }}>
            <span className="pill code">{f.code}</span>
            <h2>{f.title}</h2>
            <span className="vector">{f.cvssVector}</span>
          </div>
          <div className="score">
            <div className="label">{L.panels.cvss31}</div>
            <div className="row" style={{ alignItems: 'baseline', gap: 6 }}>
              <span className="num">{f.cvssScore.toFixed(1)}</span>
              <span className="note" style={{ color: 'var(--muted)' }}>/ 10</span>
            </div>
            <div className="track" aria-hidden="true">
              <div
                className="fill"
                style={{
                  width: `${Math.round(f.cvssScore * 10)}%`,
                  background: scoreBg,
                }}
              />
            </div>
            <div>
              <span className={`pill ${severityClass(f.severity)}`}>{f.severity}</span>
            </div>
          </div>
        </div>

        {showHistory ? (
          <div className="card stack" style={{ gap: 12 }}>
            <div className="label spaced">{L.panels.statusHistory}</div>
            <div className="timeline">
              {f.statusHistory!.map((n) => {
                const nodeLine = n.isCurrent
                  ? `${n.roundLabel} · ${formatDate(n.date)} · this report`
                  : `${n.roundLabel} · ${formatDate(n.date)}`;
                return (
                  <div key={n.roundLabel} className="node">
                    <div className="rail">
                      <span
                        className="dot"
                        style={{
                          background: severityBarColor(
                            n.status === 'Closed'
                              ? 'Informational'
                              : n.status === 'Retest Failed'
                                ? 'High'
                                : 'Critical',
                          ),
                        }}
                      />
                      <span className="line" />
                    </div>
                    <div className="label">{nodeLine}</div>
                    <div>
                      <span className={`pill ${statusPillClass(n.status)}`}>{n.status}</span>
                    </div>
                    {n.reason ? <div className="why">{n.reason}</div> : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="two-col">
          <div className="main">
            <div className="stack">
              <h3>{L.headings.description}</h3>
              {f.description.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
            {showBusinessImpact ? (
              <div className="stack">
                <h3>{L.headings.businessImpact}</h3>
                <ul className="points">
                  {f.businessImpact!.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          <div className="soft rail-card">
            {rail.map((r) => (
              <div key={r.label}>
                <div className="label">{r.label}</div>
                <div className="v">{r.value}</div>
              </div>
            ))}
          </div>
        </div>

        {f.roundNote ? (
          <div className="round-note">
            <span className="label" style={{ color: 'var(--ink-2)' }}>
              {noteForLine}
            </span>
            {f.roundNote}
          </div>
        ) : null}

        <Footer ctx={ctx} pageNumber={14} engagementLine={engagementLine} />
      </section>

      <section className="page" data-page="finding-continued">
        <div className="panel row" style={{ padding: '10px 18px', gap: 12 }}>
          <span className="pill code">{f.code}</span>
          <span className="note" style={{ color: 'var(--ink-2)' }}>
            {continuedCaption}
          </span>
        </div>

        <div className="stack" style={{ gap: 10 }}>
          <h3 className="inset">{L.headings.stepsToReproduce}</h3>
          {f.steps.map((s) => (
            <div key={s.n} className="step">
              <div className="n">{s.n}</div>
              <div className="body">
                <div className="text">{s.text}</div>
                {s.command ? (
                  <div
                    className="cmd"
                    dangerouslySetInnerHTML={{
                      __html: escapeHtml(s.command).replace(/\n/g, '<br>'),
                    }}
                  />
                ) : null}
              </div>
            </div>
          ))}

          {(f.expectedResult || f.actualResult) ? (
            <div className="grid-2">
              {f.expectedResult ? (
                <div className="result">
                  <div className="label">{L.panels.expectedResult}</div>
                  {f.expectedResult}
                </div>
              ) : null}
              {f.actualResult ? (
                <div className="result actual">
                  <div className="label">{L.panels.actualResult}</div>
                  {f.actualResult}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {showEvidence ? (
          <div className="stack">
            <h3 className="inset">{L.headings.evidence}</h3>
            <div className={f.evidence.length === 1 ? 'stack' : 'grid-2'}>
              {f.evidence.map((e, i) => {
                const phaseLabel = e.phase === 'after' ? 'After' : 'Before';
                const figPrefix = e.figureNumber ? `Fig. ${e.figureNumber} ` : '';
                const captionLine = `${figPrefix}${e.caption}`;
                return (
                  <div key={i} className="figure">
                    <div className="shot">
                      {e.filePath ? (
                        <img src={`file://${e.filePath}`} alt={e.caption} />
                      ) : null}
                    </div>
                    <div className="cap">
                      <span
                        className={`pill ${e.phase === 'after' ? 'st-closed' : 'st-confirmed'}`}
                      >
                        {`${phaseLabel} · ${e.roundLabel}`}
                      </span>
                      {captionLine}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {showRemediation ? (
          <div className="stack inset" style={{ gap: 10 }}>
            <h3>{L.headings.remediation}</h3>
            {f.remediation.map((r, i) => (
              <div key={i} className="rem">
                <div className="when">
                  <span className={`pill ${priorityPillClass(r.priority)}`}>
                    {priorityLabel(r.priority)}
                  </span>
                </div>
                <div>{r.text}</div>
              </div>
            ))}
          </div>
        ) : null}

        <Footer ctx={ctx} pageNumber={15} engagementLine={engagementLine} />
      </section>
    </>
  );
}

function priorityPillClass(p: string): string {
  switch (p) {
    case 'immediate': return 'st-confirmed';
    case 'short-term': return 'sev-medium';
    case 'long-term': return 'sev-low';
    case 'closure': return 'st-closed';
    default: return 'st-none';
  }
}

function priorityLabel(p: string): string {
  switch (p) {
    case 'immediate': return 'Immediate';
    case 'short-term': return 'Short-term';
    case 'long-term': return 'Long-term';
    case 'closure': return 'Closure test';
    default: return p;
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

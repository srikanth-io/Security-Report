import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import type { PageCtx } from './Report';
import { Footer } from './Footer';
import { formatDate } from './util';

export function CoverPage({ vm, ctx }: { vm: ReportViewModel; ctx: PageCtx }) {
  const eng = vm.engagement;
  const round = vm.round;
  const sev = vm.severityTotals;

  const engagementLine = `SwiftAnt Security · ${eng.targetName} (${eng.environment})`;

  // IF: each meta card is left out when its value is empty
  const meta = [
    { k: 'CLIENT', v: eng.clientName },
    { k: 'REPORT DATE', v: formatDate(round.reportDate) },
    { k: 'CLIENT REFERENCE', v: eng.clientReference },
    { k: 'ASSESSMENT WINDOW', v: `${formatDate(eng.windowStart)} to ${formatDate(eng.windowEnd)}` },
    { k: 'TESTED BUILD', v: round.testedAppVersion },
    { k: 'PREPARED BY', v: eng.preparedBy },
  ].filter((m) => m.v);

  const titleLines = eng.title.split(/\s+/);

  return (
    <section className="page" data-page="cover">
      <div className="cover-panel">
        <div className="ring r1" aria-hidden="true" />
        <div className="ring r2" aria-hidden="true" />
        <div className="ring r3" aria-hidden="true" />
        <div className="row between">
          <div className="logo-slot">Logo</div>
          <span className="pill dark mono">{vm.classification.toUpperCase()}</span>
        </div>
        <div className="stack" style={{ gap: 18 }}>
          <div className="label spaced" style={{ color: 'var(--ink-2)', letterSpacing: '.1em' }}>
            VULNERABILITY ASSESSMENT AND PENETRATION TEST
          </div>
          <h1 className="cover-title">
            {titleLines.map((line, i) => (
              <span key={i}>
                {line}
                {i < titleLines.length - 1 ? <br /> : null}
              </span>
            ))}
          </h1>
          <div style={{ fontSize: 16, color: 'var(--ink-2)' }}>
            {eng.environment} environment · {eng.approach}
          </div>
        </div>
        <div className="row" style={{ gap: 14 }}>
          <div className="round-badge">{round.label}</div>
          <div style={{ color: 'var(--ink-2)' }}>
            {round.kind === 'initial'
              ? 'Initial test report'
              : round.kind === 'correction'
                ? 'Correction report'
                : `Retest round ${round.seq}`}
          </div>
        </div>
      </div>

      {/* Live findings by severity — a severity with 0 keeps its count card (shows 0). */}
      <div className="grid-5">
        <div className="count sev-critical"><b>{sev.Critical}</b><span>Critical</span></div>
        <div className="count sev-high"><b>{sev.High}</b><span>High</span></div>
        <div className="count sev-medium"><b>{sev.Medium}</b><span>Medium</span></div>
        <div className="count sev-low"><b>{sev.Low}</b><span>Low</span></div>
        <div className="count sev-info"><b>{sev.Informational}</b><span>Informational</span></div>
      </div>

      <div className="grid-3">
        {meta.map((m) => (
          <div key={m.k} className="meta">
            <div className="label">{m.k}</div>
            <div>{m.v}</div>
          </div>
        ))}
      </div>

      <Footer ctx={ctx} pageNumber={1} engagementLine={engagementLine} />
    </section>
  );
}

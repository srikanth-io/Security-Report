import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import { content } from '@vapt/content';
import type { PageCtx } from './Report';
import { Footer } from './Footer';

export function ExecutiveSummaryPage({
  vm,
  ctx,
}: {
  vm: ReportViewModel;
  ctx: PageCtx;
}) {
  const engagementLine = `SwiftAnt Security · ${vm.engagement.targetName} (${vm.engagement.environment})`;
  const sev = vm.severityTotals;
  const liveCount = sev.Critical + sev.High + sev.Medium + sev.Low + sev.Informational;

  // Nothing is typed by hand here. If a tester wrote nothing, we leave the
  // block out — the preflight validation catches an empty exec summary
  // (CLAUDE.md section 13) before issue, so missing text here means draft.
  const showNarrative = !!vm.narrative.executiveSummary.trim();
  const showPosture = !!vm.narrative.riskPostureText.trim();
  const showConclusion = !!vm.narrative.conclusion.trim();

  return (
    <section className="page" data-page="exec-summary" data-heading-id="exec-summary">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>02</span> · EXECUTIVE
          </div>
          <h2 className="title">Executive summary</h2>
        </div>
        <div>
          <div className="big">{liveCount}</div>
          <div>live findings in {vm.round.label}</div>
        </div>
      </div>

      {showNarrative ? (
        <div className="card stack" style={{ gap: 10 }}>
          <h3>Summary</h3>
          <p>{vm.narrative.executiveSummary}</p>
        </div>
      ) : null}

      {showPosture ? (
        <div className="card stack" style={{ gap: 10 }}>
          <h3>Risk posture</h3>
          <p>{vm.narrative.riskPostureText}</p>
        </div>
      ) : null}

      {/* Severity breakdown — always shown so the reader sees the shape */}
      <div className="soft stack" style={{ gap: 8 }}>
        <div className="label">LIVE FINDINGS BY SEVERITY</div>
        <div className="grid-5">
          <div className="count sev-critical"><b>{sev.Critical}</b><span>Critical</span></div>
          <div className="count sev-high"><b>{sev.High}</b><span>High</span></div>
          <div className="count sev-medium"><b>{sev.Medium}</b><span>Medium</span></div>
          <div className="count sev-low"><b>{sev.Low}</b><span>Low</span></div>
          <div className="count sev-info"><b>{sev.Informational}</b><span>Informational</span></div>
        </div>
      </div>

      {showConclusion ? (
        <div className="card stack" style={{ gap: 10 }}>
          <h3>Conclusion</h3>
          <p>{vm.narrative.conclusion}</p>
        </div>
      ) : null}

      <div className="soft note">
        <div className="label" style={{ marginBottom: 4 }}>DISCLAIMER</div>
        {content.reportText.disclaimer}
      </div>

      <Footer ctx={ctx} pageNumber={4} engagementLine={engagementLine} />
    </section>
  );
}

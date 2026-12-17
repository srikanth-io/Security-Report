import * as React from 'react';
import type { ReportViewModel } from '@vapt/shared';
import type { PageCtx } from './Report';
import { Footer } from './Footer';

const ENTRIES: { id: string; label: string; level: 1 | 2 | 3 }[] = [
  { id: 'document-control', label: '01 · Document control', level: 1 },
  { id: 'exec-summary', label: '02 · Executive summary', level: 1 },
  { id: 'scope', label: '03 · Scope and methodology', level: 1 },
  { id: 'risk-rating', label: '04 · Risk rating framework', level: 1 },
  { id: 'findings-summary', label: '05 · Findings summary', level: 1 },
  { id: 'detailed-findings', label: '06 · Detailed findings', level: 1 },
  { id: 'roadmap', label: '07 · Remediation roadmap', level: 1 },
  { id: 'appendix-a', label: 'A · Appendix: test accounts, glossary, OWASP coverage', level: 1 },
  { id: 'appendix-b', label: 'B · Appendix: incident log', level: 1 },
  { id: 'appendix-c', label: 'C · Appendix: evidence register', level: 1 },
  { id: 'appendix-d', label: 'D · Appendix: retest results', level: 1 },
];

export function TableOfContents({
  vm,
  ctx,
  tocPages,
}: {
  vm: ReportViewModel;
  ctx: PageCtx;
  tocPages?: Record<string, number>;
}) {
  const engagementLine = `SwiftAnt Security · ${vm.engagement.targetName} (${vm.engagement.environment})`;

  // Each finding also gets a lvl-3 entry under Detailed findings.
  const findingEntries = vm.findings.map((f) => ({
    id: `finding-${f.code}`,
    label: `${f.code} — ${f.shortTitle ?? f.title}`,
    level: 3 as const,
  }));

  const all = [
    ...ENTRIES.slice(0, 6),
    ...findingEntries,
    ...ENTRIES.slice(6),
  ];

  return (
    <section className="page" data-page="toc" data-heading-id="toc">
      <div className="panel head">
        <div>
          <div className="label spaced" style={{ color: 'var(--ink-2)' }}>
            <span className="accent" style={{ fontWeight: 500 }}>00</span> · CONTENTS
          </div>
          <h2 className="title">Table of contents</h2>
        </div>
        <div>
          <div className="big">{all.length}</div>
          <div>entries</div>
        </div>
      </div>

      <div className="card stack" style={{ padding: '14px 20px', gap: 6 }}>
        <div className="toc">
          {all.map((e) => {
            const pg = tocPages?.[e.id];
            return (
              <div key={e.id} className={`row lvl-${e.level}`}>
                <span>{e.label}</span>
                <span className="dots" aria-hidden="true" />
                <span className="pg-num">{pg ?? '—'}</span>
              </div>
            );
          })}
        </div>
      </div>

      <Footer ctx={ctx} pageNumber={3} engagementLine={engagementLine} />
    </section>
  );
}

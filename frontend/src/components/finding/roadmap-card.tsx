import * as React from 'react';
import { SeverityBadge } from '../severity-badge';

// Roadmap card (LC36): one finding inside a roadmap bucket — code, severity
// and title, with optional controls (move, remove) on a second row.
export function RoadmapCard({
  code,
  title,
  severity,
  controls,
}: {
  code: string;
  title?: string;
  /** Left out when the finding has no snapshot in this round. */
  severity?: string;
  controls?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-border bg-background px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-[13px]">{code}</span>
        {severity && <SeverityBadge severity={severity} />}
      </div>
      {title && <div className="text-[13px]">{title}</div>}
      {controls && <div className="flex items-center justify-between gap-2">{controls}</div>}
    </div>
  );
}

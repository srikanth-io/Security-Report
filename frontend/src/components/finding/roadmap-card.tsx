import * as React from 'react';
import { SeverityBadge } from '../severity-badge';

// Roadmap card (LC36): one finding inside a roadmap action: code, severity
// and controls (move, remove) on one row, the title under it.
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
    <div className="m-fade-in flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-card px-2.5 py-2 transition-colors hover:border-input">
      <div className="flex min-w-0 items-center gap-2">
        <span className="font-mono text-[12.5px] font-medium">{code}</span>
        {severity && <SeverityBadge severity={severity} />}
        {controls && <div className="ml-auto flex shrink-0 items-center gap-1">{controls}</div>}
      </div>
      {title && <div className="truncate text-[13px] text-muted-foreground" title={title}>{title}</div>}
    </div>
  );
}

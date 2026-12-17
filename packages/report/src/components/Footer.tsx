import * as React from 'react';
import type { PageCtx } from './Report';

export function Footer({
  ctx,
  pageNumber,
  engagementLine,
}: {
  ctx: PageCtx;
  pageNumber: number | string;
  engagementLine: string;
}) {
  return (
    <div className="foot">
      <span>
        {engagementLine.toUpperCase()} · {ctx.classification.toUpperCase()}
      </span>
      <span className="pg">
        {String(pageNumber).padStart(2, '0')} / {ctx.totalPages}
      </span>
    </div>
  );
}

import { FileText, Trash2 } from 'lucide-react';
import { ui } from '@vapt/content';
import type { EvidenceRow } from '../lib/types';
import { cn } from '../lib/utils';
import { Button } from './ui/button';
import { Tooltip } from './ui/tooltip';
import { Input } from './ui/input';
import { Select } from './ui/select';
import { PhaseBadge } from './status-badge';
import { baseName, isImagePath, shortHash } from './finding/format';

/** URL of the stored file. Served only through the authenticated endpoint. */
export function evidenceFileUrl(id: string): string {
  return `/api/evidence/getEvidenceFile/${id}`;
}

/**
 * Picture of an evidence file: the image itself for image types, a file
 * marker for anything else. The caption is rendered as text by React, so a
 * payload in it stays inert.
 */
export function EvidenceThumb({
  evidence,
  className,
  fit = 'cover',
}: {
  evidence: Pick<EvidenceRow, 'id' | 'filePath' | 'caption'>;
  className?: string;
  fit?: 'cover' | 'contain';
}) {
  const name = baseName(evidence.filePath);
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toUpperCase() : '';
  return (
    <div
      className={cn(
        'flex items-center justify-center overflow-hidden rounded-xl bg-muted text-xs text-muted-foreground',
        className,
      )}
    >
      {isImagePath(evidence.filePath) ? (
        <img
          src={evidenceFileUrl(evidence.id)}
          alt={evidence.caption}
          loading="lazy"
          className={cn('h-full w-full', fit === 'cover' ? 'object-cover' : 'object-contain')}
        />
      ) : (
        <span className="flex flex-col items-center gap-1">
          <FileText aria-hidden="true" className="h-5 w-5" />
          {ext || ui.finding.evidence.noPreview}
        </span>
      )}
    </div>
  );
}

/**
 * Evidence tile (LC33): thumbnail, phase tag with its round, figure order,
 * caption, hash and actions. `editable` is false for issued rounds and for
 * evidence carried from an earlier round. `compact` is the small variant
 * used under the steps: thumbnail and tag only.
 */
export function EvidenceTile({
  evidence,
  roundLabel,
  phase = evidence.phase,
  editable = false,
  compact = false,
  onView,
  onCaption,
  onPhase,
  onDelete,
}: {
  evidence: EvidenceRow;
  roundLabel: string;
  /** Overrides the stored phase, e.g. earlier-round evidence prints as Before. */
  phase?: 'before' | 'after';
  editable?: boolean;
  compact?: boolean;
  onView?: () => void;
  onCaption?: (next: string) => void;
  onPhase?: (next: 'before' | 'after') => void;
  onDelete?: () => void;
}) {
  const t = ui.finding.evidence;
  const p = ui.common.evidencePhase;

  const thumb = onView ? (
    <Tooltip label={`${ui.common.actions.view}: ${evidence.caption}`}>
    <button
      type="button"
      onClick={onView}
      aria-label={`${ui.common.actions.view}: ${evidence.caption}`}
      className="block w-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <EvidenceThumb evidence={evidence} className={compact ? 'h-24' : 'h-[130px]'} />
    </button>
    </Tooltip>
  ) : (
    <EvidenceThumb evidence={evidence} className={compact ? 'h-24' : 'h-[130px]'} />
  );

  if (compact) {
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        {thumb}
        <div>
          <PhaseBadge phase={phase} round={roundLabel} />
        </div>
      </div>
    );
  }

  return (
    <div className="surface flex min-w-0 flex-col gap-2 rounded-2xl p-3.5">
      {thumb}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PhaseBadge phase={phase} round={roundLabel} />
        <span className="text-xs text-muted-foreground">{t.figOrder(evidence.order)}</span>
      </div>
      <Input
        // Uncontrolled: the caption is written on blur. Re-keyed so a server
        // change replaces what is shown.
        key={evidence.caption}
        aria-label={t.caption}
        defaultValue={evidence.caption}
        disabled={!editable}
        maxLength={400}
        onBlur={(e) => {
          const next = e.target.value.trim();
          if (!next) {
            e.target.value = evidence.caption;
            return;
          }
          if (next !== evidence.caption) onCaption?.(next);
        }}
      />
      {evidence.sha256 && (
        <Tooltip label={evidence.sha256}>
          <div className="font-mono text-xs text-muted-foreground">{t.sha(shortHash(evidence.sha256))}</div>
        </Tooltip>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {onView && (
          <Button variant="outline" size="sm" onClick={onView}>
            {t.view}
          </Button>
        )}
        {editable && onPhase && (
          <Select
            aria-label={t.phase}
            className="h-[34px] w-28 text-[13px]"
            value={evidence.phase}
            onChange={(e) => onPhase(e.target.value as 'before' | 'after')}
          >
            <option value="before">{p.beforePlain}</option>
            <option value="after">{p.afterPlain}</option>
          </Select>
        )}
        {onDelete && (
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={!editable}
            aria-label={t.deleteLabel(evidence.caption)}
            onClick={onDelete}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}

import { EyeOff, FileText, Trash2, Eye } from './icons';
import { ui } from '@vapt/content';
import type { EvidenceRow } from '../lib/types';
import { cn } from '../lib/utils';
import { Button } from './ui/button';
import { REVEAL_GROUP, RevealText } from './ui/reveal-text';
import { Badge } from './ui/badge';
import { Input } from './ui/input';
import { Select } from './ui/select';
import { PhaseBadge } from './status-badge';
import { baseName, isImagePath, shortHash } from './finding/format';

/**
 * URL of the stored file. Served only through the authenticated endpoint.
 * The hash is a cache key: a redacted copy has a new hash, so the browser
 * never shows the cached unredacted image.
 */
export function evidenceFileUrl(id: string, sha256?: string | null): string {
  return `/api/evidence/getEvidenceFile/${id}${sha256 ? `?v=${sha256.slice(0, 16)}` : ''}`;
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
  evidence: Pick<EvidenceRow, 'id' | 'filePath' | 'caption'> & { sha256?: string | null };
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
          src={evidenceFileUrl(evidence.id, evidence.sha256)}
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
  onRedact,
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
  /** Opens the redaction editor; offered on editable image evidence only. */
  onRedact?: () => void;
}) {
  const t = ui.finding.evidence;
  const p = ui.common.evidencePhase;

  const thumb = onView ? (
    <button
      type="button"
      onClick={onView}
      aria-label={`${ui.common.actions.view}: ${evidence.caption}`}
      data-reveal=""
      className={`${REVEAL_GROUP} block w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring`}
    >
      <EvidenceThumb evidence={evidence} className={compact ? 'h-24' : 'h-[130px]'} />
      <RevealText direction="below">{`${ui.common.actions.view}: ${evidence.caption}`}</RevealText>
    </button>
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
    <div data-selectable className="surface flex min-w-0 flex-col gap-2 rounded-2xl p-card">
      {thumb}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PhaseBadge phase={phase} round={roundLabel} />
        <span className="flex items-center gap-2">
          {evidence.redactedAt && <Badge tone="ok">{t.redacted}</Badge>}
          <span className="text-xs text-muted-foreground">{t.figOrder(evidence.order)}</span>
        </span>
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
          <div className="font-mono text-xs text-muted-foreground">{t.sha(shortHash(evidence.sha256))}</div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {onView && (
          <Button aria-label={t.view} variant="outline" size="icon-sm" onClick={onView}>
            <Eye aria-hidden="true" />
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
        {editable && onRedact && isImagePath(evidence.filePath) && (
          <Button variant="outline" size="sm" onClick={onRedact} aria-label={t.redactLabel(evidence.caption)}>
            <EyeOff aria-hidden="true" />
            {t.redactAction}
          </Button>
        )}
        {onDelete && (
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={!editable}
            aria-label={t.deleteLabel(evidence.caption)}
            label={t.deleteShort}
            onClick={onDelete}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}

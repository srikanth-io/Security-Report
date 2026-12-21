import { ExternalLink, Trash2, X, ArrowLeft, ArrowRight } from '../icons';
import { ui } from '@vapt/content';
import type { EvidenceRow } from '../../lib/types';
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { Tooltip } from '../ui/tooltip';
import { Input } from '../ui/input';
import { Field, KeyValueList, Mono } from '../page';
import { PhaseBadge } from '../status-badge';
import { EvidenceThumb, evidenceFileUrl } from '../evidence-tile';
import { baseName, formatDate, isImagePath, shortHash } from './format';

export type ViewerItem = {
  evidence: EvidenceRow;
  roundLabel: string;
  phase: 'before' | 'after';
  editable: boolean;
};

/**
 * Evidence viewer (L13e): the figure on the left with previous / next, its
 * details on the right. Only image types are drawn inline; other files open
 * through the authenticated file endpoint in a new tab.
 */
export function EvidenceViewer({
  items,
  index,
  findingCode,
  onIndex,
  onClose,
  onCaption,
  onDelete,
}: {
  items: ViewerItem[];
  /** null closes the dialog. */
  index: number | null;
  findingCode: string;
  onIndex: (next: number) => void;
  onClose: () => void;
  onCaption: (id: string, next: string) => void;
  onDelete: (evidence: EvidenceRow) => void;
}) {
  const t = ui.finding.evidence;
  const item = index === null ? undefined : items[index];
  const inputId = 'evidence-viewer-caption';

  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      {item && index !== null && (
        <DialogContent aria-describedby={undefined} className="max-w-[1100px] flex-row flex-wrap gap-5 p-5">
          <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-2.5">
            {isImagePath(item.evidence.filePath) ? (
              <EvidenceThumb evidence={item.evidence} fit="contain" className="h-[520px] max-h-[60vh]" />
            ) : (
              <div className="flex h-[520px] max-h-[60vh] flex-col items-center justify-center gap-3 rounded-xl bg-muted text-muted-foreground">
                <span className="text-[13px]">{t.viewer.noInline}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <Button aria-label={ui.common.actions.previous} variant="outline" size="icon-sm" disabled={index <= 0} onClick={() => onIndex(index - 1)}>
                  <ArrowLeft aria-hidden="true" />
                </Button>
                <Button aria-label={ui.common.actions.next}
                  variant="outline"
                  size="icon-sm"
                  disabled={index >= items.length - 1}
                  onClick={() => onIndex(index + 1)}
                >
                  <ArrowRight aria-hidden="true" />
                </Button>
              </div>
              <span className="text-[13px] text-muted-foreground">{t.viewer.position(index + 1, items.length)}</span>
            </div>
          </div>

          <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <DialogTitle className="text-base">{t.viewer.title(findingCode)}</DialogTitle>
              <Button variant="ghost" size="icon-sm" aria-label={ui.common.actions.close} onClick={onClose}>
                <X aria-hidden="true" />
              </Button>
            </div>
            <div>
              <PhaseBadge phase={item.phase} round={item.roundLabel} />
            </div>
            <Field label={t.caption} htmlFor={inputId}>
              <Input
                id={inputId}
                key={`${item.evidence.id}:${item.evidence.caption}`}
                defaultValue={item.evidence.caption}
                disabled={!item.editable}
                maxLength={400}
                onBlur={(e) => {
                  const next = e.target.value.trim();
                  if (!next) {
                    e.target.value = item.evidence.caption;
                    return;
                  }
                  if (next !== item.evidence.caption) onCaption(item.evidence.id, next);
                }}
              />
            </Field>
            <KeyValueList
              rows={[
                { label: t.viewer.file, value: baseName(item.evidence.filePath), mono: true },
                { label: t.viewer.captured, value: formatDate(item.evidence.capturedAt) },
                {
                  label: t.viewer.hash,
                  value: item.evidence.sha256 ? (
                    <Tooltip label={item.evidence.sha256}><Mono>{shortHash(item.evidence.sha256)}</Mono></Tooltip>
                  ) : (
                    ''
                  ),
                },
              ]}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button aria-label={t.viewer.openFile} asChild variant="outline" size="icon-sm">
                <a href={evidenceFileUrl(item.evidence.id, item.evidence.sha256)} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden="true" />
                  
                </a>
              </Button>
              {item.editable && (
                <Button aria-label={t.delete} variant="ghost" size="icon-sm" onClick={() => onDelete(item.evidence)}>
                  <Trash2 aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}

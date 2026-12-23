import { useRef } from 'react';
import { ui } from '@vapt/content';
import { useToast } from '../../providers/toast.provider';
import { formatDateTime } from '../../pages/settings/util';
import { Copy } from '../icons';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';

export type NewInvite = { token: string; expiresAt: string };

const t = ui.settings.inviteLink;

/** Shows a new invitation link. The server keeps only a hash, so this is the one time it can be read. */
export function InviteLinkDialog({ invite, onClose }: { invite: NewInvite | null; onClose: () => void }) {
  const toast = useToast();
  const field = useRef<HTMLInputElement>(null);
  const link = invite ? `${window.location.origin}/join#${invite.token}` : '';

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success(t.copied);
    } catch {
      // Clipboard blocked: select it, so Ctrl+C works.
      field.current?.select();
    }
  }

  return (
    <Dialog open={!!invite} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{invite && t.body(formatDateTime(invite.expiresAt))}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <Input ref={field} mono readOnly aria-label={t.label} value={link} onFocus={(e) => e.target.select()} />
          <Button size="icon" aria-label={t.copy} onClick={() => void copy()}>
            <Copy aria-hidden="true" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

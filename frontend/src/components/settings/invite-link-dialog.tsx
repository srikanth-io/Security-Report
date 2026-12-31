import { ui } from '@security-report/content';
import { formatDateTime } from '../../pages/settings/util';
import { CopyField } from '../copy-field';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';

export type NewInvite = { token: string; expiresAt: string };

const t = ui.settings.inviteLink;

/** Shows a new invitation link. The server keeps only a hash, so this is the one time it can be read. */
export function InviteLinkDialog({ invite, onClose }: { invite: NewInvite | null; onClose: () => void }) {
  const link = invite ? `${window.location.origin}/join#${invite.token}` : '';

  return (
    <Dialog open={!!invite} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{invite && t.body(formatDateTime(invite.expiresAt))}</DialogDescription>
        </DialogHeader>
        <CopyField value={link} label={t.label} copyLabel={t.copy} copied={t.copied} />
      </DialogContent>
    </Dialog>
  );
}

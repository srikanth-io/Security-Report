// "Backup due" reminder under the navbar. Shown when the schedule says a
// backup is due and automatic backups are off (or the last automatic run
// failed). Dismissed for this session only; it returns at the next slot.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { DatabaseBackup, X } from 'lucide-react';
import { ui } from '@vapt/content';
import { api } from '../lib/api';
import { Button } from './ui/button';
import { backupScheduleKey, type BackupSchedule } from '../pages/settings/backup';

const t = ui.settings.backup.due;
const DISMISS_KEY = 'vapt.backupDueDismissed';

export function BackupDueBanner() {
  const location = useLocation();
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(DISMISS_KEY));
  const q = useQuery({
    queryKey: backupScheduleKey,
    queryFn: () => api.get<BackupSchedule>('/backup/getBackupSchedule', { quiet: true }),
    refetchInterval: 10 * 60 * 1000,
    staleTime: 60 * 1000,
  });
  const s = q.data;
  const slot = s?.nextAt ?? '';
  const failedAuto = s?.autoEnabled && s.lastStatus === 'failed';
  if (!s?.due || (s.autoEnabled && !failedAuto) || dismissed === slot) return null;
  if (location.pathname.startsWith('/settings/backup')) return null;

  return (
    <div className="m-rise mx-auto w-full max-w-page px-8 pt-3" role="status">
      <div className="surface flex flex-wrap items-center gap-3 rounded-[14px] px-4 py-2.5 text-sm">
        <DatabaseBackup aria-hidden="true" className="h-4 w-4 text-sev-medium" />
        <span className="font-medium">{t.title}</span>
        <span className="text-muted-foreground">{t.body}</span>
        <div className="flex-1" />
        <Button asChild size="sm">
          <Link to="/settings/backup" className="no-underline">
            {t.action}
          </Link>
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={ui.common.actions.close}
          onClick={() => {
            sessionStorage.setItem(DISMISS_KEY, slot);
            setDismissed(slot);
          }}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

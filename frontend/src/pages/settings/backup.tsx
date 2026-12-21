import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, DatabaseBackup, FolderOpen, FolderSearch } from '../../components/icons';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Skeleton } from '../../components/ui/misc';
import { Tooltip } from '../../components/ui/tooltip';
import { Field, Muted } from '../../components/page';
import { relativeTime } from '../../components/home/format';
import { useToast } from '../../providers/toast.provider';
import { errorText } from './util';

// Backup (L06e): one action. The tester picks a folder on this machine and a
// passphrase, and an encrypted archive of the database, evidence, avatars and
// issued PDFs is written there. The history lists the archives in that folder.
const t = ui.settings.backup;

const MIN_PASSPHRASE = 12;

type BackupResult = { filename: string; path: string; bytes: number; sha256: string };
// Both may be missing when the API predates the folder option.
type BackupInfo = { directory?: string | null; defaultDirectory?: string | null; pickerSupported?: boolean };
type BackupFile = { filename: string; path: string; bytes: number; createdAt: string };

const infoKey = ['backup-info'];
const filesKey = ['backup-files'];

export function BackupSection() {
  const toast = useToast();
  const qc = useQueryClient();
  const [directory, setDirectory] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [tooShort, setTooShort] = useState(false);
  const [dirMissing, setDirMissing] = useState(false);

  const infoQ = useQuery({ queryKey: infoKey, queryFn: () => api.get<BackupInfo>('/backup/getBackupSchedule') });
  const filesQ = useQuery({ queryKey: filesKey, queryFn: () => api.get<BackupFile[]>('/backup/listBackups') });

  // Prefill the folder with the one used last time (or the default).
  useEffect(() => {
    if (infoQ.data && !directory) setDirectory(infoQ.data.directory ?? infoQ.data.defaultDirectory ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [infoQ.data]);

  const pick = useMutation({
    // quiet: the dialog can stay open for minutes; the button shows the wait.
    mutationFn: () =>
      api.post<{ path: string | null }>('/backup/pickBackupFolder', { start: directory.trim() || undefined }, { quiet: true }),
    onSuccess: (data) => {
      if (data.path) {
        setDirectory(data.path);
        setDirMissing(false);
      }
    },
    onError: (e) => toast.error(t.failed, errorText(e)),
  });

  const run = useMutation({
    mutationFn: () => api.post<BackupResult>('/backup/createBackup', { passphrase, directory: directory.trim() }),
    onSuccess: (data) => {
      setPassphrase('');
      toast.success(t.done, `${t.savedTo(data.path)} · ${t.size(data.bytes)}`);
      qc.invalidateQueries({ queryKey: infoKey });
      qc.invalidateQueries({ queryKey: filesKey });
    },
    onError: (e) => toast.error(t.failed, errorText(e)),
  });

  function submit() {
    const noDir = !directory.trim();
    const short = passphrase.length < MIN_PASSPHRASE;
    setDirMissing(noDir);
    setTooShort(short);
    if (noDir || short) return;
    run.mutate();
  }

  async function copyPath(p: string) {
    try {
      await navigator.clipboard.writeText(p);
      toast.success(t.history.copied);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  }

  const info = infoQ.data;

  return (
    <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,380px),1fr))] items-start gap-5">
      <SectionCard title={t.title} description={t.description}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Field
            label={t.directory}
            htmlFor="backup-dir"
            hint={t.directoryHint}
            error={dirMissing ? t.directoryRequired : undefined}
            action={
              info?.defaultDirectory && directory.trim() !== info.defaultDirectory ? (
                <button
                  type="button"
                  className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                  onClick={() => setDirectory(info.defaultDirectory ?? '')}
                >
                  {t.useDefault}
                </button>
              ) : undefined
            }
          >
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <FolderOpen
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="backup-dir"
                  mono
                  className="pl-9"
                  value={directory}
                  spellCheck={false}
                  aria-invalid={dirMissing || undefined}
                  onChange={(e) => {
                    setDirectory(e.target.value);
                    if (e.target.value.trim()) setDirMissing(false);
                  }}
                />
              </div>
              {info?.pickerSupported !== false && (
                <Tooltip label={t.browseHint}>
                  <Button type="button" variant="outline" loading={pick.isPending} onClick={() => pick.mutate()}>
                    {!pick.isPending && <FolderSearch aria-hidden="true" />}
                    {t.browse}
                  </Button>
                </Tooltip>
              )}
            </div>
          </Field>
          <Field
            label={t.passphrase}
            htmlFor="backup-passphrase"
            hint={t.passphraseHint}
            error={tooShort ? t.passphraseTooShort : undefined}
          >
            <Input
              id="backup-passphrase"
              type="password"
              autoComplete="new-password"
              value={passphrase}
              aria-invalid={tooShort || undefined}
              onChange={(e) => {
                setPassphrase(e.target.value);
                if (e.target.value.length >= MIN_PASSPHRASE) setTooShort(false);
              }}
            />
          </Field>
          <div>
            <Button type="submit" loading={run.isPending}>
              {!run.isPending && <DatabaseBackup aria-hidden="true" />}
              {t.run}
            </Button>
          </div>
        </form>
      </SectionCard>

      <SectionCard title={t.history.title} description={info?.directory ? t.history.description(info.directory) : undefined}>
        {filesQ.isLoading ? (
          <Skeleton className="h-16 rounded-xl" />
        ) : !filesQ.data?.length ? (
          <Muted>{t.history.empty}</Muted>
        ) : (
          <ul className="m-stagger m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
            {filesQ.data.map((f) => (
              <li key={f.path} className="flex items-center gap-3 border-b border-border py-2 last:border-0">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate font-mono" title={f.path}>
                    {f.filename}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t.size(f.bytes)} · {relativeTime(f.createdAt)}
                  </span>
                </div>
                <Tooltip label={t.history.copyPath}>
                  <Button variant="ghost" size="icon" aria-label={t.history.copyPath} onClick={() => copyPath(f.path)}>
                    <Copy aria-hidden="true" />
                  </Button>
                </Tooltip>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}

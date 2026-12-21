import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DatabaseBackup, ShieldCheck, ShieldOff } from 'lucide-react';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { Alert } from '../../components/ui/alert';
import { Skeleton } from '../../components/ui/misc';
import { Field, KeyValueList, Muted } from '../../components/page';
import { relativeTime } from '../../components/home/format';
import { useToast } from '../../providers/toast.provider';
import { errorText } from './util';

// Backup (L06e): encrypted archive of the database, evidence and issued PDFs.
// Manual "back up now", a schedule that reminds by default, and opt-in
// automatic backups with the passphrase protected by Windows DPAPI.
const t = ui.settings.backup;

const MIN_PASSPHRASE = 12;
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const RETAIN = [0, 3, 5, 10, 20, 30];

type BackupResult = { filename: string; bytes: number; sha256: string };
export type BackupSchedule = {
  frequency: 'off' | 'daily' | 'weekly';
  hour: number;
  retain: number;
  autoEnabled: boolean;
  autoSupported: boolean;
  lastRunAt: string | null;
  lastStatus: 'ok' | 'failed' | null;
  lastError: string | null;
  lastFile: string | null;
  lastAuto: boolean;
  due: boolean;
  nextAt: string | null;
};
type BackupFile = { filename: string; bytes: number; createdAt: string };

export const backupScheduleKey = ['backup-schedule'];

function PassphraseField({
  id,
  value,
  onChange,
  tooShort,
  hint,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  tooShort: boolean;
  hint: string;
}) {
  return (
    <Field label={t.passphrase} htmlFor={id} hint={hint} error={tooShort ? t.passphraseTooShort : undefined}>
      <Input
        id={id}
        type="password"
        autoComplete="new-password"
        value={value}
        aria-invalid={tooShort || undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

export function BackupSection() {
  const toast = useToast();
  const qc = useQueryClient();
  const [passphrase, setPassphrase] = useState('');
  const [tooShort, setTooShort] = useState(false);
  const [result, setResult] = useState<BackupResult | null>(null);

  const scheduleQ = useQuery({ queryKey: backupScheduleKey, queryFn: () => api.get<BackupSchedule>('/backup/getBackupSchedule') });
  const filesQ = useQuery({ queryKey: ['backup-files'], queryFn: () => api.get<BackupFile[]>('/backup/listBackups') });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: backupScheduleKey });
    qc.invalidateQueries({ queryKey: ['backup-files'] });
  };

  const run = useMutation({
    mutationFn: () => api.post<BackupResult>('/backup/createBackup', { passphrase }),
    onSuccess: (data) => {
      setResult(data);
      setPassphrase('');
      toast.success(t.done, t.size(data.bytes));
      refresh();
    },
    onError: (e) => {
      toast.error(t.failed, errorText(e));
      refresh();
    },
  });

  function submit() {
    if (passphrase.length < MIN_PASSPHRASE) {
      setTooShort(true);
      return;
    }
    run.mutate();
  }

  return (
    // Own Settings section: run and history on the left, schedule and
    // automatic backups on the right; one column on narrow screens.
    <div className="grid min-w-0 items-start gap-5 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-5">
        <SectionCard title={t.title} description={t.description}>
          {scheduleQ.data?.due && <Alert variant="warning" title={t.schedule.dueNow} className="mb-4" />}
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <PassphraseField
              id="backup-passphrase"
              value={passphrase}
              tooShort={tooShort}
              hint={t.passphraseHint}
              onChange={(v) => {
                setPassphrase(v);
                if (v.length >= MIN_PASSPHRASE) setTooShort(false);
              }}
            />
            <div>
              <Button type="submit" loading={run.isPending}>
                {!run.isPending && <DatabaseBackup aria-hidden="true" />}
                {t.run}
              </Button>
            </div>
          </form>
        </SectionCard>

        {result && (
          <SectionCard title={t.last.title} description={t.last.description}>
            <KeyValueList
              rows={[
                { label: t.last.file, value: result.filename, mono: true },
                { label: t.last.size, value: t.size(result.bytes) },
                { label: t.last.sha256, value: <span className="break-all">{result.sha256}</span>, mono: true },
              ]}
            />
          </SectionCard>
        )}

        <SectionCard title={t.history.title} description={t.history.description}>
          {filesQ.isLoading ? (
            <Skeleton className="h-16 rounded-xl" />
          ) : !filesQ.data?.length ? (
            <Muted>{t.history.empty}</Muted>
          ) : (
            <ul className="m-stagger m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
              {filesQ.data.map((f) => (
                <li key={f.filename} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 border-b border-border py-1.5 last:border-0">
                  <span className="min-w-0 truncate font-mono">{f.filename}</span>
                  <span className="text-muted-foreground">
                    {t.size(f.bytes)} · {relativeTime(f.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        {scheduleQ.isLoading ? (
          <Skeleton className="h-[220px] rounded-[18px]" />
        ) : (
          scheduleQ.data && (
            <>
              <ScheduleCard s={scheduleQ.data} onSaved={refresh} />
              <AutoCard s={scheduleQ.data} onChanged={refresh} />
            </>
          )
        )}

      </div>
    </div>
  );
}

function ScheduleCard({ s, onSaved }: { s: BackupSchedule; onSaved: () => void }) {
  const toast = useToast();
  const st = t.schedule;
  const [frequency, setFrequency] = useState(s.frequency);
  const [hour, setHour] = useState(s.hour);
  const [retain, setRetain] = useState(s.retain);
  const dirty = frequency !== s.frequency || hour !== s.hour || retain !== s.retain;

  const save = useMutation({
    mutationFn: () => api.put<BackupSchedule>('/backup/updateBackupSchedule', { frequency, hour, retain }),
    onSuccess: () => {
      toast.success(st.saved);
      onSaved();
    },
    onError: (e) => toast.error(errorText(e)),
  });

  const fmt = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const status = s.lastStatus === 'failed' && s.lastAuto
    ? st.lastFailed(relativeTime(s.lastRunAt) ?? '')
    : s.lastRunAt
      ? st.lastOk(relativeTime(s.lastRunAt) ?? '', s.lastAuto)
      : st.never;

  return (
    <SectionCard title={st.title} description={st.description}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={st.frequency} htmlFor="bk-freq">
            <Select id="bk-freq" value={frequency} onChange={(e) => setFrequency(e.target.value as BackupSchedule['frequency'])}>
              {(['off', 'daily', 'weekly'] as const).map((f) => (
                <option key={f} value={f}>
                  {st.frequencies[f]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={st.hour} htmlFor="bk-hour">
            <Select id="bk-hour" value={hour} disabled={frequency === 'off'} onChange={(e) => setHour(Number(e.target.value))}>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {st.hourOption(h)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={st.retain} htmlFor="bk-retain">
            <Select id="bk-retain" value={retain} onChange={(e) => setRetain(Number(e.target.value))}>
              {[...new Set([...RETAIN, s.retain])].sort((a, b) => a - b).map((n) => (
                <option key={n} value={n}>
                  {st.retainOption(n)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="flex flex-col gap-0.5 text-[13px]">
          <span className={s.lastStatus === 'failed' && s.lastAuto ? 'text-sev-critical' : 'text-muted-foreground'}>
            {status}
            {s.lastStatus === 'failed' && s.lastError && ` · ${codeToText(s.lastError)}`}
          </span>
          {s.nextAt && !s.due && <span className="text-muted-foreground">{st.next(fmt(s.nextAt))}</span>}
        </div>
        <div>
          <Button variant="outline" onClick={() => save.mutate()} disabled={!dirty || save.isPending}>
            {st.save}
          </Button>
        </div>
      </div>
    </SectionCard>
  );
}

function AutoCard({ s, onChanged }: { s: BackupSchedule; onChanged: () => void }) {
  const toast = useToast();
  const at = t.auto;
  const [passphrase, setPassphrase] = useState('');
  const [tooShort, setTooShort] = useState(false);

  const enable = useMutation({
    mutationFn: () => api.post<BackupSchedule>('/backup/enableAutoBackup', { passphrase }),
    onSuccess: () => {
      setPassphrase('');
      toast.success(at.enabled);
      onChanged();
    },
    onError: (e) => toast.error(errorText(e)),
  });
  const disable = useMutation({
    mutationFn: () => api.post<BackupSchedule>('/backup/disableAutoBackup'),
    onSuccess: () => {
      toast.success(at.disabled);
      onChanged();
    },
    onError: (e) => toast.error(errorText(e)),
  });

  return (
    <SectionCard title={at.title}>
      {!s.autoSupported ? (
        <Muted>{at.unsupported}</Muted>
      ) : s.autoEnabled ? (
        <div className="flex flex-col gap-4">
          <p className="m-0 flex gap-2 text-sm">
            <ShieldCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-state-ok" />
            {at.onBody}
          </p>
          <div>
            <Button variant="outline" onClick={() => disable.mutate()} loading={disable.isPending}>
              {!disable.isPending && <ShieldOff aria-hidden="true" />}
              {at.disable}
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (passphrase.length < MIN_PASSPHRASE) {
              setTooShort(true);
              return;
            }
            enable.mutate();
          }}
        >
          <Muted className="text-sm">{at.offBody}</Muted>
          <PassphraseField
            id="auto-passphrase"
            value={passphrase}
            tooShort={tooShort}
            hint={at.enableHint}
            onChange={(v) => {
              setPassphrase(v);
              if (v.length >= MIN_PASSPHRASE) setTooShort(false);
            }}
          />
          <div>
            <Button type="submit" variant="outline" loading={enable.isPending}>
              {!enable.isPending && <ShieldCheck aria-hidden="true" />}
              {at.enable}
            </Button>
          </div>
        </form>
      )}
    </SectionCard>
  );
}

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { DatabaseBackup } from 'lucide-react';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Field, KeyValueList } from '../../components/page';
import { useToast } from '../../providers/toast.provider';
import { errorText } from './util';

// Backup (L06e): encrypted archive of the database, evidence and issued
// PDFs. The API only offers "back up now" with a passphrase.
const t = ui.settings.backup;

const MIN_PASSPHRASE = 12;

type BackupResult = { filename: string; bytes: number; sha256: string };

export function BackupSection() {
  const toast = useToast();
  const [passphrase, setPassphrase] = useState('');
  const [tooShort, setTooShort] = useState(false);
  const [result, setResult] = useState<BackupResult | null>(null);

  const run = useMutation({
    mutationFn: () => api.post<BackupResult>('/backup', { passphrase }),
    onSuccess: (data) => {
      setResult(data);
      setPassphrase('');
      toast.success(t.done, t.size(data.bytes));
    },
    onError: (e) => toast.error(t.failed, errorText(e)),
  });

  function submit() {
    if (passphrase.length < MIN_PASSPHRASE) {
      setTooShort(true);
      return;
    }
    run.mutate();
  }

  return (
    <>
      <SectionCard title={t.title} description={t.description} className="max-w-[560px]">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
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

      {result && (
        <SectionCard title={t.last.title} description={t.last.description} className="max-w-[560px]">
          <KeyValueList
            rows={[
              { label: t.last.file, value: result.filename, mono: true },
              { label: t.last.size, value: t.size(result.bytes) },
              {
                label: t.last.sha256,
                value: <span className="break-all">{result.sha256}</span>,
                mono: true,
              },
            ]}
          />
        </SectionCard>
      )}
    </>
  );
}

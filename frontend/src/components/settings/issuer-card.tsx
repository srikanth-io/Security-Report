import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';
import { DEFAULT_ISSUER_ID, ISSUERS, NO_ISSUER_ID, type Issuer } from '../../lib/issuers';
import { useToast } from '../../providers/toast.provider';
import { errorText } from '../../pages/settings/util';
import { codeToText } from '../../lib/utils';
import { Building2, Download, Pencil, Trash2, Undo2, Upload } from '../icons';
import { ErrorState } from '../page';
import { slug } from '../../lib/transfer';
import { ConfirmDialog } from '../ui/alert-dialog';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { SectionCard } from '../ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Label } from '../ui/label';
import { Skeleton } from '../ui/misc';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import { RevealText } from '../ui/reveal-text';

const t = ui.settings.people.issuer;
const KEY = ['organization'];

type LogoState = 'builtin' | 'custom' | 'none';
type Org = { id: string; name: string; reportIssuer: string; logo: LogoState };

const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const LOGO_EXTS = ['png', 'jpg', 'jpeg', 'webp'];
const LOGO_MAX_BYTES = 5 * 1024 * 1024;

/**
 * Report issuer (Settings → People): the company whose name and logo print on
 * the report. The choices are fixed in code (lib/issuers.ts) plus "No company";
 * the pick is saved for the whole organisation. Clicking an issuer's logo
 * opens it large to replace, restore or delete it; with no logo the report
 * prints the company name.
 */
export function IssuerCard() {
  const qc = useQueryClient();
  const toast = useToast();
  const org = useQuery({ queryKey: KEY, queryFn: () => api.get<Org>('/organization/getOrganization') });
  const pick = useMutation({
    mutationFn: (issuer: string) => api.patch<Org>('/organization/setReportIssuer', { issuer }),
    onMutate: (issuer) => qc.setQueryData<Org>(KEY, (o) => (o ? { ...o, reportIssuer: issuer } : o)),
    onSuccess: (o) => {
      qc.setQueryData(KEY, o);
      toast.success(t.saved);
    },
    onError: (e) => {
      qc.invalidateQueries({ queryKey: KEY });
      toast.error(ui.settings.people.failed, errorText(e));
    },
  });

  const value = org.data?.reportIssuer ?? DEFAULT_ISSUER_ID;
  const tile =
    'group/tile relative flex cursor-pointer flex-col gap-3 rounded-2xl border border-border bg-background p-4 text-sm font-normal transition-colors hover:border-foreground/25 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:ring-1 has-[[data-state=checked]]:ring-primary';

  return (
    <SectionCard title={t.title} description={t.description}>
      {org.isError ? (
        <ErrorState message={errorText(org.error)} onRetry={() => org.refetch()} />
      ) : org.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-[212px] rounded-2xl" />
          <Skeleton className="h-[212px] rounded-2xl" />
        </div>
      ) : (
        <RadioGroup value={value} onValueChange={(v) => pick.mutate(v)} aria-label={t.label} className="grid gap-3 sm:grid-cols-2">
          {ISSUERS.map((x) => (
            <Label key={x.id} htmlFor={`issuer-${x.id}`} className={tile}>
              <TileHead id={x.id} name={x.name} isDefault={x.id === DEFAULT_ISSUER_ID} />
              <IssuerLogo issuer={x} logo={org.data?.logo ?? 'builtin'} />
            </Label>
          ))}
          <Label htmlFor={`issuer-${NO_ISSUER_ID}`} className={tile}>
            <TileHead id={NO_ISSUER_ID} name={t.noneName} />
            <span className="flex h-36 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border px-4 text-center text-xs text-muted-foreground">
              <Building2 aria-hidden="true" className="h-6 w-6" />
              {t.noneHint}
            </span>
          </Label>
        </RadioGroup>
      )}
    </SectionCard>
  );
}

function TileHead({ id, name, isDefault }: { id: string; name: string; isDefault?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <RadioGroupItem id={`issuer-${id}`} value={id} />
      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{name}</span>
      {isDefault && <Badge>{t.default}</Badge>}
    </span>
  );
}

/**
 * The issuer's logo, large. It is a control of its own (inside the tile's
 * label, so a click on it does not change the pick): it opens the logo to
 * replace, restore or delete it.
 */
function IssuerLogo({ issuer, logo }: { issuer: Issuer; logo: LogoState }) {
  const qc = useQueryClient();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const after = (message: string) => ({
    onSuccess: (o: Org) => {
      qc.setQueryData(KEY, o);
      setVersion((v) => v + 1);
      toast.success(message);
    },
    onError: (e: unknown) => toast.error(ui.settings.people.failed, errorText(e)),
  });
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file, file.name);
      const up = toast.upload(file.name, file.size);
      try {
        const o = await api.upload<Org>('/organization/uploadOrganizationLogo', fd, up.progress);
        up.done(t.logoSaved);
        return o;
      } catch (e) {
        up.fail(ui.settings.people.failed, errorText(e));
        throw e;
      }
    },
    onSuccess: (o: Org) => {
      qc.setQueryData(KEY, o);
      setVersion((v) => v + 1);
    },
  });
  const restore = useMutation({ mutationFn: () => api.post<Org>('/organization/restoreOrganizationLogo', {}), ...after(t.logoRestored) });
  const remove = useMutation({
    mutationFn: () => api.del<Org>('/organization/deleteOrganizationLogo'),
    ...after(t.logoDeleted),
    onSettled: () => setConfirm(false),
  });

  const src = logo === 'custom' ? `/api/organization/getOrganizationLogo?v=${version}` : logo === 'builtin' ? issuer.logo : null;

  /** Saves the logo the report prints, named after the company. */
  const download = useMutation({
    mutationFn: async () => {
      if (!src) return;
      const res = await fetch(src, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(`HTTP_${res.status}`);
      const blob = await res.blob();
      const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[blob.type] ?? 'png';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug(issuer.name)}-logo.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onError: (e) => toast.error(ui.settings.people.failed, codeToText(e instanceof Error ? e.message : null)),
  });

  const pickFile = (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.toLowerCase().split('.').pop() ?? '';
    if (!LOGO_TYPES.includes(file.type) || !LOGO_EXTS.includes(ext)) return toast.error(ui.settings.people.failed, ui.home.clients.form.logoType);
    if (file.size > LOGO_MAX_BYTES) return toast.error(ui.settings.people.failed, ui.home.clients.form.logoTooLarge);
    upload.mutate(file);
  };

  const preview = (big: boolean) =>
    src ? (
      <img src={src} alt={t.logoAlt(issuer.name)} className={cn('max-w-full object-contain', big ? 'max-h-40' : 'max-h-24')} />
    ) : (
      <span className="flex flex-col items-center gap-1.5 text-center">
        <span className={cn('font-extrabold tracking-tight text-neutral-800', big ? 'text-3xl' : 'text-2xl')}>{issuer.name}</span>
        <span className="text-xs text-neutral-500">{t.noLogo}</span>
      </span>
    );

  return (
    <>
      <button
        type="button"
        aria-label={t.editLogo}
        data-reveal=""
        onClick={(e) => {
          e.preventDefault();
          setOpen(true);
        }}
        className="group/photo group/rv relative flex h-36 w-full cursor-pointer items-center justify-center rounded-xl border border-border bg-white p-5"
      >
        {preview(false)}
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-0 grid place-items-center rounded-xl bg-foreground/45 text-background opacity-0 backdrop-blur-[1px] transition-opacity duration-200 group-hover/photo:opacity-100 group-focus-visible/photo:opacity-100',
            upload.isPending && 'opacity-100',
          )}
        >
          <Pencil className="h-5 w-5" />
        </span>
        <RevealText direction="below">{t.editLogo}</RevealText>
      </button>
      <input
        ref={input}
        type="file"
        accept={[...LOGO_EXTS.map((x) => '.' + x), ...LOGO_TYPES].join(',')}
        className="hidden"
        aria-label={t.uploadLogo}
        tabIndex={-1}
        onChange={(e) => {
          pickFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{t.logoAlt(issuer.name)}</DialogTitle>
            <DialogDescription>{t.logoHint}</DialogDescription>
          </DialogHeader>
          <span className="flex aspect-[2/1] w-full items-center justify-center rounded-2xl border border-border bg-white p-6">{preview(true)}</span>
          <DialogFooter>
            <Button variant="outline" size="icon" aria-label={src ? t.replaceLogo : t.uploadLogo} loading={upload.isPending} onClick={() => input.current?.click()}>
              <Upload aria-hidden="true" />
            </Button>
            {src && (
              <Button variant="outline" size="icon" aria-label={t.downloadLogo} loading={download.isPending} onClick={() => download.mutate()}>
                <Download aria-hidden="true" />
              </Button>
            )}
            {logo !== 'builtin' && (
              <Button variant="outline" size="icon" aria-label={t.restoreLogo} loading={restore.isPending} onClick={() => restore.mutate()}>
                <Undo2 aria-hidden="true" />
              </Button>
            )}
            {logo !== 'none' && (
              <Button
                variant="destructive"
                size="icon"
                aria-label={t.deleteLogo}
                onClick={() => {
                  // One modal at a time: the confirmation replaces the logo dialog.
                  setOpen(false);
                  setConfirm(true);
                }}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t.deleteTitle}
        description={t.deleteBody}
        confirmLabel={t.deleteConfirm}
        cancelLabel={ui.common.actions.cancel}
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </>
  );
}

import { useKeptDraft } from '../../lib/kept-draft';
import { Check } from '../../components/icons';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ui } from '@security-report/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import type { FindingListItem } from '../../lib/types';
import { OWASP_TOP_10_2025 } from '../../lib/types';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog';
import { Input } from '../../components/ui/input';
import { SearchInput } from '../../components/ui/search-input';
import { Select } from '../../components/ui/select';
import { Skeleton } from '../../components/ui/misc';
import { EmptyState, ErrorState, Field, KeyValueList, Mono, Muted } from '../../components/page';
import { useToast } from '../../providers/toast.provider';
import { owaspShort } from './format';
import { RadioGroup, RadioGroupItem } from '../../components/ui/radio-group';
import { Label } from '../../components/ui/label';

const errorText = (e: unknown, fallback: string) =>
  codeToText(e instanceof ApiError ? e.code : 'HTTP_0', fallback);

/** New finding: the code is assigned by the API, the rest is filled in the editor. */
export function AddFindingDialog({
  open,
  engagementId,
  roundId,
  parent,
  onClose,
}: {
  open: boolean;
  engagementId: string;
  roundId: string;
  /** Set when adding a sub-finding from its parent; otherwise the parent can be chosen. */
  parent?: { id: string; code: string };
  onClose: () => void;
}) {
  const t = ui.engagement.addFinding;
  const qc = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [shortTitle, setShortTitle] = useState('');
  const [owaspTop10, setOwaspTop10] = useState<string>(OWASP_TOP_10_2025[0]);
  const [affectedAsset, setAffectedAsset] = useState('');
  const [parentId, setParentId] = useState('');
  const [titleError, setTitleError] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle('');
      setShortTitle('');
      setAffectedAsset('');
      setOwaspTop10(OWASP_TOP_10_2025[0]);
      setParentId(parent?.id ?? '');
      setTitleError(false);
      setErr(null);
    }
  }, [open, parent?.id]);

  useKeptDraft({
    key: `new-finding:${engagementId}:${parent?.id ?? ''}`,
    open,
    value: { title, shortTitle, owaspTop10, affectedAsset, parentId },
    restore: (v) => {
      setTitle(v.title);
      setShortTitle(v.shortTitle);
      setOwaspTop10(v.owaspTop10);
      setAffectedAsset(v.affectedAsset);
      setParentId(v.parentId);
    },
  });

  const findings = useQuery({
    queryKey: ['findings', engagementId],
    queryFn: () => api.get<FindingListItem[]>(`/engagements/${engagementId}/listFindings`),
    enabled: open && !parent,
  });
  const parents = (findings.data ?? []).filter((f) => !f.parentId);

  const create = useMutation({
    mutationFn: () =>
      api.post<{ id: string }>(`/engagements/${engagementId}/createFinding`, {
        title: title.trim(),
        shortTitle: shortTitle || undefined,
        owaspTop10,
        affectedAsset: affectedAsset || undefined,
        parentId: parentId || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['findings', engagementId] });
      qc.invalidateQueries({ queryKey: ['snapshots', roundId] });
      qc.invalidateQueries({ queryKey: ['engagement', engagementId] });
      qc.invalidateQueries({ queryKey: ['matrix', engagementId] });
      if (parentId) qc.invalidateQueries({ queryKey: ['finding', parentId] });
      toast.success(t.created);
      onClose();
    },
    onError: (e) => setErr(errorText(e, t.failed)),
  });

  function submit() {
    if (title.trim().length < 3) {
      setTitleError(true);
      return;
    }
    create.mutate();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{parent ? t.subTitle(parent.code) : t.title}</DialogTitle>
          <DialogDescription>{t.body}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex flex-col gap-4"
          noValidate
        >
          <Field label={t.name} htmlFor="nf-title" error={titleError ? t.nameError : undefined}>
            <Input
              id="nf-title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setTitleError(false);
              }}
              aria-invalid={titleError}
              placeholder={t.namePlaceholder}
            />
          </Field>
          <Field label={t.shortTitle} htmlFor="nf-short">
            <Input
              id="nf-short"
              value={shortTitle}
              onChange={(e) => setShortTitle(e.target.value)}
              placeholder={t.shortTitlePlaceholder}
            />
          </Field>
          <Field label={t.owasp} htmlFor="nf-owasp">
            <Select id="nf-owasp" value={owaspTop10} onChange={(e) => setOwaspTop10(e.target.value)}>
              {OWASP_TOP_10_2025.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t.asset} htmlFor="nf-asset">
            <Input
              id="nf-asset"
              mono
              value={affectedAsset}
              onChange={(e) => setAffectedAsset(e.target.value)}
              placeholder={t.assetPlaceholder}
            />
          </Field>
          {!parent && parents.length > 0 && (
            <Field label={t.parent} htmlFor="nf-parent" hint={t.parentHint}>
              <Select id="nf-parent" value={parentId} onChange={(e) => setParentId(e.target.value)}>
                <option value="">{t.parentNone}</option>
                {parents.map((f) => (
                  <option key={f.id} value={f.id}>
                    {`${f.code} · ${f.shortTitle || f.title}`}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {err && <Alert variant="error" title={err} />}
          <DialogFooter>
            <Button size="icon" aria-label={t.submit} type="submit" loading={create.isPending}>
              <Check aria-hidden="true" />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type LibraryTemplate = { id: string; title: string; owaspTop10?: string | null };

/**
 * Add finding from library (L12a): pick a template, the API copies its text
 * into a new finding in the draft round.
 */
export function FromLibraryDialog({
  open,
  engagementId,
  roundId,
  nextCode,
  onClose,
}: {
  open: boolean;
  engagementId: string;
  roundId: string;
  /** Code the API assigns to the next finding, e.g. F-034. */
  nextCode: string;
  onClose: () => void;
}) {
  const t = ui.engagement.fromLibrary;
  const qc = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSearch('');
      setSelected(null);
      setErr(null);
    }
  }, [open]);

  const list = useQuery({
    queryKey: ['library'],
    queryFn: () => api.get<LibraryTemplate[]>('/library/listLibraryFindings'),
    enabled: open,
  });

  const add = useMutation({
    mutationFn: (libraryId: string) =>
      api.post<{ id: string; code: string }>(`/engagements/${engagementId}/createFindingFromLibrary/${libraryId}`),
    onSuccess: (finding) => {
      qc.invalidateQueries({ queryKey: ['findings', engagementId] });
      qc.invalidateQueries({ queryKey: ['snapshots', roundId] });
      qc.invalidateQueries({ queryKey: ['engagement', engagementId] });
      qc.invalidateQueries({ queryKey: ['matrix', engagementId] });
      toast.success(t.added(finding.code ?? nextCode));
      onClose();
    },
    onError: (e) => setErr(errorText(e, t.failed)),
  });

  const needle = search.trim().toLowerCase();
  const templates = (list.data ?? []).filter((x) => !needle || x.title.toLowerCase().includes(needle));

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.body}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2.5">
          {list.isLoading && (
            <div role="status" aria-label={t.loading} className="flex flex-col gap-2.5">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-11 w-full rounded-xl" />
              <Skeleton className="h-11 w-full rounded-xl" />
            </div>
          )}
          {list.isError && <ErrorState onRetry={() => list.refetch()} />}
          {list.data && list.data.length === 0 && <EmptyState title={t.emptyTitle} body={t.emptyBody} />}
          {list.data && list.data.length > 0 && (
            <>
              <SearchInput
                aria-label={t.search}
                placeholder={t.search}
                value={search}
                onSearch={setSearch}
              />
              {templates.length === 0 && <Muted>{t.noMatch}</Muted>}
              <RadioGroup
                value={selected ?? ''}
                onValueChange={(v) => setSelected(v)}
                aria-label={t.templates}
                className="max-h-[280px] overflow-y-auto"
              >
                {templates.map((x) => {
                  const id = `tpl-${x.id}`;
                  return (
                    <Label
                      key={x.id}
                      htmlFor={id}
                      className="flex w-full cursor-pointer items-center gap-2.5 tile rounded-xl px-3 py-2.5 text-sm font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-raised"
                    >
                      <RadioGroupItem id={id} value={x.id} />
                      <span className="min-w-0 flex-1">{x.title}</span>
                      {x.owaspTop10 && <Mono className="text-muted-foreground">{owaspShort(x.owaspTop10)}</Mono>}
                    </Label>
                  );
                })}
              </RadioGroup>
                            <KeyValueList rows={[{ label: t.newCode, value: nextCode, mono: true }]} />
            </>
          )}
          {err && <Alert variant="error" title={err} />}
        </div>
        <DialogFooter>
          <Button size="icon" aria-label={t.submit(nextCode)} disabled={!selected} loading={add.isPending} onClick={() => selected && add.mutate(selected)}>
            <Check aria-hidden="true" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

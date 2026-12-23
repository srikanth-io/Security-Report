import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Download, Eye } from '../../components/icons';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import { Skeleton } from '../../components/ui/misc';
import { Sheet, SheetActions, SheetContent } from '../../components/ui/sheet';
import { ErrorState, Muted } from '../../components/page';
import { useToast } from '../../providers/toast.provider';
import { errorText } from './util';

// Settings → Report templates (user decision 2026-12-22): pick the look of the
// PDF report. Each card shows the template drawn on the latest round; the one
// in use drives Preview & issue and every new PDF.
const t = ui.settings.templates;

type TemplateInfo = { template: string; templates: string[]; defaultTemplate: string };

const PAGE_W = 842; // the report page (794px) plus its 24px side margins
const previewUrl = (id: string, v: number) => `/api/reportTemplates/getTemplatePreview/${id}?v=${v}`;
const nameOf = (id: string) => t.names[id] ?? id;

/** Saves a PDF the API returned through a temporary object URL. */
function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TemplatesSection() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['report-template'], queryFn: () => api.get<TemplateInfo>('/reportTemplates/getReportTemplate') });
  const [viewing, setViewing] = useState<string | null>(null);
  // One stamp per visit, so thumbnails redraw from current data.
  const [stamp] = useState(() => Date.now());
  // Whether a round exists to draw on (the first thumbnail tells us).
  const roundQ = useQuery({
    queryKey: ['report-template-has-round', stamp],
    queryFn: async () => (await fetch(previewUrl('swiftant', stamp), { method: 'GET', credentials: 'same-origin' })).ok,
  });

  const choose = useMutation({
    mutationFn: (template: string) => api.put<{ template: string }>('/reportTemplates/setReportTemplate', { template }),
    onSuccess: (r) => {
      qc.setQueryData<TemplateInfo>(['report-template'], (old) => (old ? { ...old, template: r.template } : old));
      toast.success(t.saved(nameOf(r.template)));
      setViewing(null);
    },
    onError: (e) => toast.error(t.failed, errorText(e)),
  });

  // The template printed on the latest round, the same PDF the report renderer makes.
  const download = useMutation({
    mutationFn: (template: string) =>
      api.get<Blob>(`/reportTemplates/downloadTemplatePdf/${encodeURIComponent(template)}`, { responseType: 'blob' }),
    onSuccess: (blob, template) => saveFile(blob, `${template}-template.pdf`),
    onError: (e) => toast.error(t.downloadFailed, errorText(e)),
  });
  const downloadButton = (id: string) => (
    <Button
      aria-label={t.download(nameOf(id))}
      title={t.download(nameOf(id))}
      variant="outline"
      size="icon"
      disabled={roundQ.data === false}
      loading={download.isPending && download.variables === id}
      onClick={() => download.mutate(id)}
    >
      <Download aria-hidden="true" />
    </Button>
  );

  const current = q.data?.template;

  return (
    <SectionCard title={t.title} description={t.description}>
      {q.isLoading && <Skeleton className="h-[320px] rounded-xl" aria-label={t.loading} />}
      {q.isError && <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />}
      {q.data && (
        <>
          <ul className="m-stagger m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))] gap-4 p-0">
            {q.data.templates.map((id) => {
              const inUse = id === current;
              return (
                <li
                  key={id}
                  className={cn(
                    'group/tpl flex flex-col overflow-hidden rounded-xl border transition-[border-color,box-shadow]',
                    inUse ? 'border-foreground/40 shadow-[0_0_0_1px_rgb(var(--fg)/0.25)]' : 'border-border hover:border-foreground/25',
                  )}
                >
                  <div className="relative bg-[rgb(var(--bg))]">
                    {roundQ.data === false ? <Swatch id={id} /> : <Thumbnail src={previewUrl(id, stamp)} title={t.frame(nameOf(id))} />}
                    {/* Name across the top and "In use" at the bottom right, each on a frosted
                        strip whose blur and veil fade out into the page. */}
                    <div className="pointer-events-none absolute inset-x-0 top-0 z-[1] bg-card/70 px-3 pb-7 pt-2 backdrop-blur-[6px] [mask-image:linear-gradient(to_bottom,#000_45%,transparent)]">
                      <span className="text-sm font-semibold">{nameOf(id)}</span>
                    </div>
                    {inUse && (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] flex justify-end [@media(hover:none)]:z-[3] [@media(hover:none)]:bg-transparent [@media(hover:none)]:pb-5 [@media(hover:none)]:[mask-image:none] [@media(hover:none)]:backdrop-blur-0 bg-card/70 px-3 pb-2 pt-7 backdrop-blur-[6px] [mask-image:linear-gradient(to_top,#000_45%,transparent)]">
                        <Badge tone="ok" icon={<Check aria-hidden="true" className="size-3" />}>{t.selected}</Badge>
                      </div>
                    )}
                    {/* Options and the description appear over the page on hover or
                        keyboard focus (on touch screens: a bar along the bottom, so the page stays visible); the pale veil and its
                        light blur fade in together. */}
                    <div className="absolute inset-0 z-[2] flex flex-col items-center justify-center gap-3 bg-black/0 p-4 opacity-0 backdrop-blur-0 transition-[opacity,backdrop-filter,background-color] duration-300 ease-out group-focus-within/tpl:bg-black/55 group-focus-within/tpl:opacity-100 group-focus-within/tpl:backdrop-blur-[1px] group-hover/tpl:bg-black/55 group-hover/tpl:opacity-100 group-hover/tpl:backdrop-blur-[1px] [@media(hover:none)]:top-auto [@media(hover:none)]:items-start [@media(hover:none)]:!bg-card/90 [@media(hover:none)]:p-3 [@media(hover:none)]:opacity-100">
                      <div className="flex items-center gap-2">
                      <Button aria-label={t.view(nameOf(id))} variant="outline" size="icon" onClick={() => setViewing(id)}>
                        <Eye aria-hidden="true" />
                      </Button>
                      {downloadButton(id)}
                      {!inUse && (
                        <Button
                          aria-label={t.use(nameOf(id))}
                          variant="outline"
                          size="icon"
                          loading={choose.isPending && choose.variables === id}
                          onClick={() => choose.mutate(id)}
                        >
                          <Check aria-hidden="true" />
                        </Button>
                      )}
                      </div>
                      <p className="m-0 max-w-[30ch] text-center text-[13px] font-medium leading-snug text-white [@media(hover:none)]:hidden">{t.descriptions[id]}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {roundQ.data === false ? <Muted className="mt-3 text-[13px]">{t.noRound}</Muted> : null}
        </>
      )}

      <Sheet open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        {viewing && (
          <SheetContent title={t.previewTitle(nameOf(viewing))} description={t.previewDescription} className="max-w-[1000px]">
            <SheetActions>
              {downloadButton(viewing)}
              {viewing !== current && (
                <Button aria-label={t.use(nameOf(viewing))} size="icon" loading={choose.isPending} onClick={() => choose.mutate(viewing)}>
                  <Check aria-hidden="true" />
                </Button>
              )}
            </SheetActions>
            {roundQ.data === false ? (
              <Muted>{t.noRound}</Muted>
            ) : (
              <iframe
                title={t.frame(nameOf(viewing))}
                src={previewUrl(viewing, stamp)}

                className="h-[70dvh] w-full rounded-xl border border-border bg-muted"
              />
            )}
          </SheetContent>
        )}
      </Sheet>
    </SectionCard>
  );
}

/** The report's cover page, scaled to the card width (no script, no pointer). */
function Thumbnail({ src, title }: { src: string; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / PAGE_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="relative aspect-[842/1170] w-full overflow-hidden">
      <iframe
        title={title}
        src={src}

        loading="lazy"
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
        style={{ width: PAGE_W, height: 1170, transform: `scale(${scale})` }}
      />
    </div>
  );
}

/** Colour sample when there is no round to draw on yet. */
const SWATCH: Record<string, { accent: string; panel: string; radius: number; serif?: boolean }> = {
  swiftant: { accent: '#8EB8E1', panel: '#F3F7FC', radius: 9 },
};

function Swatch({ id }: { id: string }) {
  const s = SWATCH[id] ?? SWATCH.swiftant!;
  return (
    <div className="flex aspect-[842/1170] w-full items-center justify-center p-4">
      <div
        aria-hidden="true"
        className="flex h-full w-full flex-col justify-between border border-black/10 p-4"
        style={{ background: s.panel, borderRadius: s.radius }}
      >
        <div className="h-2 w-10 rounded-sm bg-white" />
        <div className="flex flex-col gap-2">
          <div className="h-3 w-3/4 rounded-sm" style={{ background: s.panel === '#111418' ? '#F5F3EE' : '#0E1116', fontFamily: s.serif ? 'Georgia' : undefined }} />
          <div className="h-3 w-1/2 rounded-sm" style={{ background: s.panel === '#111418' ? '#F5F3EE' : '#0E1116' }} />
          <div className="mt-2 h-5 w-10" style={{ background: s.accent, borderRadius: Math.min(s.radius, 8) }} />
        </div>
      </div>
    </div>
  );
}

// Search results (screen 02b) for the `q` query parameter. The API searches
// findings; engagements, clients and library templates are filtered here from
// the lists the app already loads. Matches are marked.
import { Fragment } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from '../components/icons';
import { ui } from '@security-report/content';
import { api } from '../lib/api';
import type { Client } from '../lib/types';
import { SectionCard } from '../components/ui/card';
import { Alert } from '../components/ui/alert';
import { TableSkeleton } from '../components/ui/misc';
import { EmptyState, ErrorState, Muted, Page, PageHeader, Stack } from '../components/page';
import { StatusBadge } from '../components/status-badge';
import { useEngagementRows } from '../components/home/use-engagement-rows';
import { findingHref, useFindingSearch } from '../components/home/use-finding-search';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../components/ui/table';
import { PagedRows } from '../components/ui/table-pager';
import { Masonry } from '../components/ui/masonry';

const t = ui.home.search;

type Template = { id: string; title: string };

/** Splits text on the search term and wraps each match in <mark>. Text stays escaped. */
function Highlight({ text, term }: { text: string; term: string }) {
  const lower = text.toLowerCase();
  const needle = term.toLowerCase();
  const parts: React.ReactNode[] = [];
  let from = 0;
  for (let at = lower.indexOf(needle); needle && at !== -1; at = lower.indexOf(needle, from)) {
    if (at > from) parts.push(<Fragment key={from}>{text.slice(from, at)}</Fragment>);
    parts.push(<mark key={`m${at}`}>{text.slice(at, at + needle.length)}</mark>);
    from = at + needle.length;
  }
  if (from < text.length) parts.push(<Fragment key={from}>{text.slice(from)}</Fragment>);
  return <>{parts}</>;
}

export function SearchPage() {
  const [params] = useSearchParams();
  const term = (params.get('q') ?? '').trim();
  const needle = term.toLowerCase();
  const has = (s: string | null | undefined) => !!s && s.toLowerCase().includes(needle);

  const engagements = useEngagementRows();
  const clients = useQuery({ queryKey: ['clients'], queryFn: () => api.get<Client[]>('/clients/listClients') });
  const library = useQuery({ queryKey: ['library'], queryFn: () => api.get<Template[]>('/library/listLibraryFindings') });
  const findings = useFindingSearch(term);

  const back = { to: '/', label: ui.common.back.dashboard };
  const crumbs = [ui.common.crumbs.home, ui.common.nav.search];

  if (!term) {
    return (
      <Page back={back} crumbs={crumbs}>
        <Stack>
          <PageHeader title={t.titleEmpty} />
          <EmptyState size="lg" icon={<Search aria-hidden="true" />} title={t.promptTitle} body={t.promptBody} />
        </Stack>
      </Page>
    );
  }

  const loading =
    engagements.isLoading ||
    clients.isLoading ||
    library.isLoading ||
    findings.isLoading;
  const allFailed = engagements.isError && clients.isError && library.isError;
  const partial =
    engagements.isError || clients.isError || library.isError || findings.isError;

  const findingHits = (findings.data?.rows ?? []).map((f) => ({ ...f, engagement: f.engagement.title, to: findingHref(f) }));
  const engagementHits = engagements.rows
    .map((r) => r.engagement)
    .filter((e) => has(e.title) || has(e.targetName) || has(e.client.name));
  const clientHits = (clients.data ?? []).filter((c) => has(c.name) || has(c.shortCode));
  const libraryHits = (library.data ?? []).filter((x) => has(x.title));
  const total = (findings.data?.total ?? 0) + engagementHits.length + clientHits.length + libraryHits.length;

  const linkGroups = [
    {
      key: 'engagements',
      title: t.engagements.title,
      items: engagementHits.map((e) => ({
        id: e.id,
        to: `/engagements/${e.id}`,
        text: e.title,
        detail: t.engagements.detail(e.client.name, e.targetName),
      })),
    },
    {
      key: 'clients',
      title: t.clients.title,
      items: clientHits.map((c) => ({ id: c.id, to: `/clients/${c.id}`, text: c.name, detail: c.shortCode })),
    },
    {
      key: 'library',
      title: t.library.title,
      items: libraryHits.map((x) => ({
        id: x.id,
        to: `/library?template=${x.id}`,
        text: x.title,
        detail: undefined as string | undefined,
      })),
    },
  ].filter((g) => g.items.length > 0);

  return (
    <Page back={back} crumbs={crumbs}>
      <Stack>
        <PageHeader title={t.titleFor(term)} subtitle={loading || allFailed ? undefined : t.summary(total)} />

        {loading ? (
          <SectionCard title={t.findings.title}>
            <TableSkeleton label={t.loading} />
          </SectionCard>
        ) : allFailed ? (
          <ErrorState
            onRetry={() => {
              engagements.refetch();
              clients.refetch();
              library.refetch();
              findings.refetch();
            }}
          />
        ) : (
          <>
            {partial && (
              <Alert variant="warning" title={t.partial.title}>
                {t.partial.body}
              </Alert>
            )}
            {total === 0 && !findings.isError && (
              <EmptyState size="lg" icon={<Search aria-hidden="true" />} title={t.noneTitle} body={t.noneBody(term)} />
            )}

            {findingHits.length > 0 && (
              <SectionCard title={t.findings.title} description={t.matches(findings.data?.total ?? 0)}>
                <PagedRows rows={findingHits}>
                  {(pageRows) => (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead scope="col" className="w-[10%]">{t.findings.id}</TableHead>
                          <TableHead scope="col" className="w-[46%]">{t.findings.name}</TableHead>
                          <TableHead scope="col" className="w-[24%]">{t.findings.engagement}</TableHead>
                          <TableHead scope="col" className="w-[20%]">{t.findings.status}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pageRows.map((f) => (
                          <TableRow key={f.id}>
                            <TableHead scope="row" className="font-medium">
                              <Link to={f.to} className="font-mono text-[13px]">
                                <Highlight text={f.code} term={term} />
                              </Link>
                            </TableHead>
                            <TableCell>
                              <div>
                                <Highlight text={f.title} term={term} />
                                {f.caption && (
                                  <div className="text-xs text-muted-foreground">
                                    {t.findings.caption}: <Highlight text={f.caption} term={term} />
                                  </div>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Muted>{f.engagement}</Muted>
                            </TableCell>
                            <TableCell>{f.status && <StatusBadge status={f.status} />}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </PagedRows>
              </SectionCard>
            )}

            {linkGroups.length > 0 && (
              <Masonry minColumnWidth={420}>
                {linkGroups.map((g) => (
                  <SectionCard key={g.key} title={g.title} description={t.matches(g.items.length)}>
                    <PagedRows rows={g.items} resetKey={term}>
                      {(pageItems) => (
                    <ul className="m-0 flex list-none flex-col gap-2 p-0">
                      {pageItems.map((item) => (
                        <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <Link to={item.to}>
                            <Highlight text={item.text} term={term} />
                          </Link>
                          {item.detail && (
                            <Muted>
                              <Highlight text={item.detail} term={term} />
                            </Muted>
                          )}
                        </li>
                      ))}
                    </ul>
                      )}
                    </PagedRows>
                  </SectionCard>
                ))}
              </Masonry>
            )}
          </>
        )}
      </Stack>
    </Page>
  );
}

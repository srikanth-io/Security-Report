// All engagements. No reference screen of its own: the same table as the
// dashboard's Engagements card, with a search field.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderOpen, Plus } from 'lucide-react';
import { ui } from '@vapt/content';
import { Button } from '../components/ui/button';
import { SectionCard } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { TableSkeleton } from '../components/ui/misc';
import { EmptyState, ErrorState, Muted, Page, PageHeader, Stack } from '../components/page';
import { EngagementsTable, sortByStamp } from '../components/home/engagements-table';
import { useEngagementRows } from '../components/home/use-engagement-rows';

const t = ui.home.engagements;

export function EngagementsPage() {
  const [search, setSearch] = useState('');
  const { rows, isLoading, detailsLoading, isError, refetch } = useEngagementRows();

  const term = search.trim().toLowerCase();
  const filtered = rows.filter(
    ({ engagement: e }) =>
      !term ||
      e.title.toLowerCase().includes(term) ||
      e.targetName.toLowerCase().includes(term) ||
      e.client.name.toLowerCase().includes(term),
  );
  const newEngagement = (
    <Button asChild>
      <Link to="/engagements/new" className="no-underline">
        <Plus aria-hidden="true" />
        {ui.home.newEngagementAction}
      </Link>
    </Button>
  );

  return (
    <Page crumbs={[ui.common.crumbs.home, ui.common.crumbs.engagements]}>
      <Stack>
        <PageHeader title={t.title} subtitle={t.subtitle} actions={newEngagement} />

        {isError ? (
          <ErrorState onRetry={() => refetch()} />
        ) : isLoading ? (
          <SectionCard title={t.cardTitle}>
            <TableSkeleton label={ui.home.engagementTable.loading} />
          </SectionCard>
        ) : rows.length === 0 ? (
          <EmptyState
            size="lg"
            icon={<FolderOpen aria-hidden="true" />}
            title={t.emptyTitle}
            body={t.emptyBody}
            actions={newEngagement}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-[280px] max-w-full">
                <Input
                  type="search"
                  aria-label={t.searchLabel}
                  placeholder={t.searchPlaceholder}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Muted>{t.count(filtered.length)}</Muted>
            </div>
            {filtered.length === 0 ? (
              <EmptyState title={t.noMatchTitle} body={t.noMatchBody} />
            ) : (
              <SectionCard title={t.cardTitle}>
                <EngagementsTable
                  rows={sortByStamp(filtered)}
                  columns={['client', 'environment', 'liveFindings']}
                  detailsLoading={detailsLoading}
                />
              </SectionCard>
            )}
          </>
        )}
      </Stack>
    </Page>
  );
}

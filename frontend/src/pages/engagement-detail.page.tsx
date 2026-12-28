import { Eye } from '../components/icons';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { ui } from '@vapt/content';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import type { Engagement, Round } from '../lib/types';
import { Button } from '../components/ui/button';
import {
  ENGAGEMENT_TABS,
  EngagementHeader,
  engagementTabHref,
  type EngagementTab,
} from '../components/engagement-header';
import { DeleteEngagementButton } from './engagement/delete-engagement';
import { PageLoader } from '../components/math-loader';
import { EmptyState, ErrorState, Page } from '../components/page';
import { NarrativeTab } from './round-narrative.tab';
import { RoadmapTab } from './round-roadmap.tab';
import { IssueTab } from './round-issue.tab';
import { MatrixTab } from './engagement-matrix.tab';
import { CompareTab } from './engagement-compare.tab';
import { ScopeTab, SCOPE_SECTIONS, isScopeSection } from './engagement-scope.tab';
import { Select } from '../components/ui/select';
import { CoverageTab } from './engagement-coverage.tab';
import { BuildChecklistButton, EnumerationTab } from './engagement-enumeration.tab';
import { OverviewTab } from './engagement/overview.tab';
import { FindingsTab } from './engagement/findings.tab';
import { StartCorrectionDialog, StartRetestDialog } from './engagement/round-dialogs';
import { defaultRound, findingCode } from './engagement/format';

export function EngagementDetailPage() {
  const { id } = useParams<{ id: string }>();
  if (!id) return <Navigate to="/" replace />;
  return <EngagementDetail engagementId={id} />;
}

const isTab = (v: string | null): v is EngagementTab => !!v && (ENGAGEMENT_TABS as readonly string[]).includes(v);

/**
 * Frame for every engagement screen: trail, the shared header card with the
 * round selector and tab row, then the active tab. Tab and round live in the
 * URL (`?tab=&round=`); with no round in the URL the draft round is used, or
 * the latest one when nothing is in draft.
 */
function EngagementDetail({ engagementId }: { engagementId: string }) {
  const t = ui.engagement.page;
  const [params, setParams] = useSearchParams();
  const [retestOpen, setRetestOpen] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);

  const engagement = useQuery({
    queryKey: ['engagement', engagementId],
    queryFn: () => api.get<Engagement>(`/engagements/getEngagement/${engagementId}`),
  });
  const roundsQ = useQuery({
    queryKey: ['rounds', engagementId],
    queryFn: () => api.get<Round[]>(`/engagements/${engagementId}/listRounds`),
  });

  const tabParam = params.get('tab');
  const tab: EngagementTab = isTab(tabParam) ? tabParam : 'overview';
  const rounds = useMemo(() => roundsQ.data ?? [], [roundsQ.data]);
  const activeRound = useMemo(
    () => rounds.find((r) => r.id === params.get('round')) ?? defaultRound(rounds),
    [rounds, params],
  );

  const sectionParam = params.get('section');
  const scopeSection = isScopeSection(sectionParam) ? sectionParam : 'assets';
  function selectScopeSection(section: string) {
    const next = new URLSearchParams(params);
    next.set('section', section);
    setParams(next, { replace: true });
  }

  function selectRound(roundId: string) {
    const next = new URLSearchParams(params);
    next.set('round', roundId);
    setParams(next);
  }

  const back = { to: '/', label: ui.common.back.engagements };
  const crumbs = [
    ui.common.crumbs.engagements,
    { label: engagement.data?.title ?? '', to: `/engagements/${engagementId}` },
    t.tabTitle[tab],
  ];

  if (engagement.isLoading || roundsQ.isLoading) {
    return (
      <Page back={back} crumbs={crumbs}>
        <PageLoader label={ui.common.loaders.engagement} />
      </Page>
    );
  }

  const failed = engagement.error ?? roundsQ.error;
  if (failed || !engagement.data) {
    return (
      <Page back={back} crumbs={crumbs}>
        <ErrorState
          message={failed instanceof ApiError ? codeToText(failed.code, ui.common.state.loadFailedBody) : undefined}
          onRetry={() => {
            engagement.refetch();
            roundsQ.refetch();
          }}
        />
      </Page>
    );
  }

  const eng = engagement.data;
  const locked = activeRound?.status === 'issued';

  // Round screens need a round; the engagement screens do not.
  const needsRound = (
    <EmptyState
      title={t.noRoundTitle}
      body={t.noRoundBody}
      actions={
        <Button size="icon" aria-label={t.openOverview} asChild variant="outline">
          <Link to={engagementTabHref(engagementId, 'overview')}><Eye aria-hidden="true" /></Link>
        </Button>
      }
    />
  );

  let content: React.ReactNode;
  switch (tab) {
    case 'overview':
      content = (
        <OverviewTab
          engagement={eng}
          rounds={rounds}
          activeRound={activeRound}
          onStartRetest={() => setRetestOpen(true)}
          onStartCorrection={() => setCorrectionOpen(true)}
          onRoundCreated={selectRound}
        />
      );
      break;
    case 'scope':
      content = <ScopeTab engagementId={engagementId} section={scopeSection} />;
      break;
    case 'enumeration':
      content = <EnumerationTab engagementId={engagementId} />;
      break;
    case 'coverage':
      content = <CoverageTab engagementId={engagementId} roundId={activeRound?.id} />;
      break;
    case 'matrix':
      content = <MatrixTab engagementId={engagementId} />;
      break;
    case 'compare':
      content = <CompareTab engagementId={engagementId} />;
      break;
    case 'findings':
      content = activeRound ? (
        <FindingsTab
          key={activeRound.id}
          engagementId={engagementId}
          round={activeRound}
          nextCode={findingCode(eng.nextFindingSeq)}
          onStartCorrection={() => setCorrectionOpen(true)}
        />
      ) : (
        needsRound
      );
      break;
    case 'narrative':
      content = activeRound ? <NarrativeTab key={activeRound.id} roundId={activeRound.id} locked={!!locked} /> : needsRound;
      break;
    case 'roadmap':
      content = activeRound ? (
        <RoadmapTab key={activeRound.id} engagementId={engagementId} roundId={activeRound.id} locked={!!locked} />
      ) : (
        needsRound
      );
      break;
    case 'preview':
      content = activeRound ? (
        <IssueTab
          key={activeRound.id}
          roundId={activeRound.id}
          roundLabel={activeRound.label}
          roundStatus={activeRound.status}
          pdfSha256={activeRound.pdfSha256 ?? null}
        />
      ) : (
        needsRound
      );
      break;
  }

  return (
    <Page
      back={back}
      crumbs={crumbs}
      header={
        <EngagementHeader
          engagementId={engagementId}
          title={eng.title}
          meta={[eng.client?.name, eng.clientReference, eng.environment]}
          client={eng.client}
          rounds={rounds}
          roundId={activeRound?.id ?? ''}
          onRoundChange={selectRound}
          activeTab={tab}
          actions={
            tab === 'overview' ? (
              <DeleteEngagementButton engagement={eng} hasIssuedRound={rounds.some((r) => r.status === 'issued')} />
            ) : tab === 'scope' ? (
              // Scope sections: a dropdown before the round selector (Scope tab only).
              <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
                <Select
                  aria-label={ui.engagement.scope.sections}
                  value={scopeSection}
                  onChange={(e) => selectScopeSection(e.target.value)}
                >
                  {SCOPE_SECTIONS.map((s) => (
                    <option key={s} value={s}>
                      {ui.engagement.scope.tabs[s]}
                    </option>
                  ))}
                </Select>
              </div>
            ) : tab === 'enumeration' ? (
              <BuildChecklistButton engagementId={engagementId} />
            ) : null
          }
        />
      }
    >
      {content}

      <StartRetestDialog
        open={retestOpen}
        engagementId={engagementId}
        rounds={rounds}
        onClose={() => setRetestOpen(false)}
        onCreated={selectRound}
      />
      <StartCorrectionDialog
        open={correctionOpen}
        engagementId={engagementId}
        rounds={rounds}
        onClose={() => setCorrectionOpen(false)}
        onCreated={selectRound}
      />
    </Page>
  );
}

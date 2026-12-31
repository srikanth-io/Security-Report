import type { ComponentType } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { BookOpen, BookText, DatabaseBackup, FileText, History, KeyRound, Link2, ShieldCheck, UserPlus, UserRound } from '../components/icons';
import { ui } from '@security-report/content';
import { Page, PageHeader } from '../components/page';
import { GlossarySection } from './settings/glossary';
import { ReferencesSection } from './settings/references';
import { AccountSection } from './settings/account';
import { AuditSection } from './settings/audit';
import { SecuritySection } from './settings/security';
import { ApiTokensSection } from './settings/api-tokens';
import { TemplatesSection } from './settings/templates';
import { ReportTextSection } from './settings/report-text';
import { PeopleSection } from './settings/people';
import { useSession, type Me } from '../providers/session.provider';
import { BackupSection } from './settings/backup';
import { Select } from '../components/ui/select';
import { Tabs, TabsList, TabsTrigger, tabsVerticalTriggerClass } from '../components/ui/tabs';

// Settings frame (L06, LC47): page title, section navigation on the left,
// the active section on the right. The section lives in the URL
// (/settings/:section); account is the default. Order: you, your company, the reports, the system.
const t = ui.settings;

type SectionId = keyof typeof t.nav;

const isOwner = (me: Me) => me.role === 'owner';
const isHostOwner = (me: Me) => isOwner(me) && me.organization.isHost;

const SECTIONS: Array<{
  id: SectionId;
  icon: ComponentType<{ className?: string }>;
  view: ComponentType;
  /** Hidden from people the API would refuse anyway. */
  allowed?: (me: Me) => boolean;
}> = [
  { id: 'account', icon: UserRound, view: AccountSection },
  { id: 'security', icon: ShieldCheck, view: SecuritySection },
  { id: 'apiTokens', icon: KeyRound, view: ApiTokensSection },
  { id: 'people', icon: UserPlus, view: PeopleSection, allowed: isOwner },
  { id: 'templates', icon: FileText, view: TemplatesSection },
  { id: 'reportText', icon: BookText, view: ReportTextSection },
  { id: 'glossary', icon: BookOpen, view: GlossarySection },
  { id: 'references', icon: Link2, view: ReferencesSection },
  { id: 'backup', icon: DatabaseBackup, view: BackupSection, allowed: isHostOwner },
  { id: 'audit', icon: History, view: AuditSection, allowed: isOwner },
];

const DEFAULT_SECTION: SectionId = 'account';

const sectionHref = (id: SectionId) => (id === DEFAULT_SECTION ? '/settings' : `/settings/${id}`);

export function SettingsPage() {
  const { section } = useParams<{ section?: string }>();
  const { state } = useSession();
  const navigate = useNavigate();
  const sections = SECTIONS.filter((s) => !s.allowed || (state.status === 'authed' && s.allowed(state.me)));
  const active = sections.find((s) => s.id === (section ?? DEFAULT_SECTION));

  // Unknown section in the URL, or one this person may not open: fall back to the default one.
  if (!active) return <Navigate to="/settings" replace />;

  const View = active.view;

  return (
    <Page
      back={{ to: '/', label: ui.common.back.dashboard }}
      crumbs={[ui.common.crumbs.home, ui.common.crumbs.settings, t.nav[active.id]]}
    >
      <div className="flex flex-col gap-3 sm:gap-[22px]">
        <PageHeader size="lg" title={t.title} />
        <div className="flex flex-wrap items-start gap-[var(--section-gap)]">
          {/* The section list stays put below the navbar; only the section scrolls. */}
          {/* The negative margin and padding leave room for the card shadow (30px blur, 10px drop), which a scrolling box would clip to a square; the card itself stays put. Its scrollbar is hidden: that box reaches 32px over the section, so the bar would be drawn on top of it. */}
          <div className="scrollbar-hide w-full shrink-0 sm:sticky sm:top-14 sm:z-10 sm:-mx-8 sm:-mb-12 sm:-mt-6 sm:max-h-[calc(100dvh-3.5rem)] sm:w-[calc(210px+4rem)] sm:pointer-events-none sm:overflow-y-auto sm:px-8 sm:pb-12 sm:pt-6 [&>*]:pointer-events-auto">
            {/* Phones: one list, so the section itself is on the first screen. */}
            <div className="sm:hidden">
              <Select aria-label={t.navLabel} value={active.id} onChange={(e) => navigate(sectionHref(e.target.value as SectionId))}>
                {sections.map(({ id }) => (
                  <option key={id} value={id}>
                    {t.nav[id]}
                  </option>
                ))}
              </Select>
            </div>
            <Tabs value={active.id} orientation="vertical" aria-label={t.navLabel} className="max-sm:hidden">
              <TabsList variant="vertical">
                {sections.map(({ id, icon: Icon }) => (
                  <TabsTrigger
                    key={id}
                    value={id}
                    asChild
                    className={tabsVerticalTriggerClass}
                  >
                    <Link to={sectionHref(id)} className="no-underline">
                      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                      {t.nav[id]}
                    </Link>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
          <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-[var(--section-gap)]">
            <View />
          </div>
        </div>
      </div>
    </Page>
  );
}

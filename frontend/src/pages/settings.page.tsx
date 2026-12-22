import type { ComponentType } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { BookOpen, DatabaseBackup, FileText, History, Link2, ShieldCheck, UserRound } from '../components/icons';
import { ui } from '@vapt/content';
import { Page, PageHeader } from '../components/page';
import { GlossarySection } from './settings/glossary';
import { ReferencesSection } from './settings/references';
import { AccountSection } from './settings/account';
import { AuditSection } from './settings/audit';
import { SecuritySection } from './settings/security';
import { TemplatesSection } from './settings/templates';
import { BackupSection } from './settings/backup';
import { Tabs, TabsList, TabsTrigger, tabsVerticalTriggerClass } from '../components/ui/tabs';

// Settings frame (L06, LC47): page title, section navigation on the left,
// the active section on the right. The section lives in the URL
// (/settings/:section); glossary is the default.
const t = ui.settings;

type SectionId = keyof typeof t.nav;

const SECTIONS: Array<{
  id: SectionId;
  icon: ComponentType<{ className?: string }>;
  view: ComponentType;
}> = [
  { id: 'glossary', icon: BookOpen, view: GlossarySection },
  { id: 'references', icon: Link2, view: ReferencesSection },
  { id: 'account', icon: UserRound, view: AccountSection },
  { id: 'security', icon: ShieldCheck, view: SecuritySection },
  { id: 'templates', icon: FileText, view: TemplatesSection },
  { id: 'backup', icon: DatabaseBackup, view: BackupSection },
  { id: 'audit', icon: History, view: AuditSection },
];

const DEFAULT_SECTION: SectionId = 'glossary';

const sectionHref = (id: SectionId) => (id === DEFAULT_SECTION ? '/settings' : `/settings/${id}`);

export function SettingsPage() {
  const { section } = useParams<{ section?: string }>();
  const active = SECTIONS.find((s) => s.id === (section ?? DEFAULT_SECTION));

  // Unknown section in the URL: fall back to the default one.
  if (!active) return <Navigate to="/settings" replace />;

  const View = active.view;

  return (
    <Page
      back={{ to: '/', label: ui.common.back.dashboard }}
      crumbs={[ui.common.crumbs.home, ui.common.crumbs.settings, t.nav[active.id]]}
    >
      <div className="flex flex-col gap-[22px]">
        <PageHeader size="lg" title={t.title} />
        <div className="flex flex-wrap items-start gap-4">
          {/* The section list stays put below the navbar; only the section scrolls. */}
          <div className="w-full shrink-0 sm:sticky sm:top-20 sm:z-10 sm:max-h-[calc(100dvh-6rem)] sm:w-[210px] sm:overflow-y-auto">
            <Tabs value={active.id} orientation="vertical" aria-label={t.navLabel}>
              <TabsList variant="vertical">
                {SECTIONS.map(({ id, icon: Icon }) => (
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
          <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-5">
            <View />
          </div>
        </div>
      </div>
    </Page>
  );
}

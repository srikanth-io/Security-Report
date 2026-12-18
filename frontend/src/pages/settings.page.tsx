import type { ComponentType } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { BookOpen, DatabaseBackup, History, Link2, Palette, UserRound } from 'lucide-react';
import { ui } from '@vapt/content';
import { cn } from '../lib/utils';
import { Page, PageHeader } from '../components/page';
import { AppearanceSection } from './settings/appearance';
import { GlossarySection } from './settings/glossary';
import { ReferencesSection } from './settings/references';
import { BackupSection } from './settings/backup';
import { AccountSection } from './settings/account';
import { AuditSection } from './settings/audit';

// Settings frame (L06, LC47): page title, section navigation on the left,
// the active section on the right. The section lives in the URL
// (/settings/:section); appearance is the default.
const t = ui.settings;

type SectionId = keyof typeof t.nav;

const SECTIONS: Array<{
  id: SectionId;
  icon: ComponentType<{ className?: string }>;
  view: ComponentType;
}> = [
  { id: 'appearance', icon: Palette, view: AppearanceSection },
  { id: 'glossary', icon: BookOpen, view: GlossarySection },
  { id: 'references', icon: Link2, view: ReferencesSection },
  { id: 'backup', icon: DatabaseBackup, view: BackupSection },
  { id: 'account', icon: UserRound, view: AccountSection },
  { id: 'audit', icon: History, view: AuditSection },
];

const DEFAULT_SECTION: SectionId = 'appearance';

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
        <div className="flex flex-wrap items-start gap-7">
          <div className="w-[210px] shrink-0">
            <nav aria-label={t.navLabel} className="flex flex-col gap-1">
              {SECTIONS.map(({ id, icon: Icon }) => {
                const current = id === active.id;
                return (
                  <Link
                    key={id}
                    to={sectionHref(id)}
                    aria-current={current ? 'page' : undefined}
                    className={cn(
                      'flex h-10 items-center gap-2.5 rounded-md px-3.5 text-sm no-underline transition-colors',
                      current
                        ? 'bg-primary font-semibold text-primary-foreground'
                        : 'font-medium text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                    {t.nav[id]}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-5">
            <View />
          </div>
        </div>
      </div>
    </Page>
  );
}
